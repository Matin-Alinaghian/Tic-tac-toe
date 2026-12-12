"""Single-elimination cups over the arena socket.

A cup is a bracket of 2, 4 or 8 players. Each match is a normal arena room, so
the server still owns the board, the turn order and the result; the cup only
pairs players, waits for both to be ready and advances winners.

The bracket lives in process memory, like the rooms. A finished cup is dropped
after 30 minutes.
"""

from __future__ import annotations

import asyncio
import logging
import random
import secrets
import time
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from app.core.config import settings
from app.core.db import SessionLocal
from app.games import rules
from app.models import User
from app.services import unlock_achievements

if TYPE_CHECKING:  # pragma: no cover - typing only
    from app.realtime.arena import Arena, Conn, Room

log = logging.getLogger(__name__)

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CUP_SIZES = (2, 4, 8)
CHAMPION_XP = 150
MAX_CUPS = 100
KEEP_FINISHED_SECONDS = 30 * 60


@dataclass
class Member:
    user_id: int
    username: str
    display_name: str
    rating: int


@dataclass
class Match:
    round_no: int
    index: int
    a: int | None
    b: int | None
    winner: int | None = None
    room: str | None = None
    ready: set[int] = field(default_factory=set)

    def has(self, user_id: int) -> bool:
        return user_id in (self.a, self.b)

    def other(self, user_id: int) -> int | None:
        if self.a == user_id:
            return self.b
        if self.b == user_id:
            return self.a
        return None


@dataclass
class Cup:
    code: str
    board: str
    size: int
    host_id: int
    status: str = "open"  # open | playing | finished
    members: list[Member] = field(default_factory=list)
    rounds: list[list[Match]] = field(default_factory=list)
    champion: int | None = None
    created_at: float = field(default_factory=time.time)

    def member(self, user_id: int) -> Member | None:
        for person in self.members:
            if person.user_id == user_id:
                return person
        return None


def _member(conn: "Conn") -> Member:
    return Member(
        user_id=conn.user_id,
        username=conn.username,
        display_name=conn.display_name,
        rating=conn.rating,
    )


class TournamentHall:
    """Cups, their brackets and the readiness of each match."""

    def __init__(self, arena: "Arena") -> None:
        self.arena = arena
        self.cups: dict[str, Cup] = {}
        self.user_cup: dict[int, str] = {}
        self.tasks: set[asyncio.Task] = set()

    # ---------------------------------------------------------------- helpers

    def _spawn(self, coro) -> None:
        task = asyncio.create_task(coro)
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    def _online(self, user_id: int | None) -> bool:
        if user_id is None:
            return False
        conn = self.arena.conns.get(user_id)
        return conn is not None and conn.connected

    def _new_code(self) -> str:
        for _ in range(40):
            code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
            if code not in self.cups:
                return code
        raise RuntimeError("cup code space exhausted")

    def cup_of(self, user_id: int) -> Cup | None:
        code = self.user_cup.get(user_id)
        return self.cups.get(code) if code else None

    def _current_match(self, cup: Cup, user_id: int) -> Match | None:
        for rnd in cup.rounds:
            for match in rnd:
                if match.has(user_id) and match.winner is None:
                    return match
        return None

    def _match_at(self, cup: Cup, round_no: int, match_no: int) -> Match | None:
        if round_no < 0 or round_no >= len(cup.rounds):
            return None
        rnd = cup.rounds[round_no]
        if match_no < 0 or match_no >= len(rnd):
            return None
        return rnd[match_no]

    def _snapshot(self, cup: Cup, user_id: int) -> dict[str, Any]:
        names = {person.user_id: person.display_name for person in cup.members}
        rounds = [
            [
                {
                    "round": match.round_no,
                    "index": match.index,
                    "a": None if match.a is None else {"id": match.a, "name": names.get(match.a, "?")},
                    "b": None if match.b is None else {"id": match.b, "name": names.get(match.b, "?")},
                    "winner": None
                    if match.winner is None
                    else {"id": match.winner, "name": names.get(match.winner, "?")},
                    "room": match.room,
                    "ready": sorted(match.ready & {match.a, match.b}),
                }
                for match in rnd
            ]
            for rnd in cup.rounds
        ]

        your_match = None
        active = self._current_match(cup, user_id) if cup.status == "playing" else None
        if active is not None:
            rival_id = active.other(user_id)
            rival = cup.member(rival_id) if rival_id is not None else None
            your_match = {
                "round": active.round_no,
                "index": active.index,
                "room": active.room,
                "ready": sorted(active.ready & {active.a, active.b}),
                "opponent": None
                if rival is None
                else {
                    "id": rival.user_id,
                    "display_name": rival.display_name,
                    "online": self._online(rival.user_id),
                },
            }

        return {
            "type": "TOURNAMENT",
            "code": cup.code,
            "board": cup.board,
            "size": cup.size,
            "status": cup.status,
            "host": names.get(cup.host_id, ""),
            "host_id": cup.host_id,
            "you": user_id,
            "members": [
                {
                    "id": person.user_id,
                    "username": person.username,
                    "display_name": person.display_name,
                    "rating": person.rating,
                    "online": self._online(person.user_id),
                }
                for person in cup.members
            ],
            "rounds": rounds,
            "champion": None
            if cup.champion is None
            else {"id": cup.champion, "name": names.get(cup.champion, "?")},
            "your_match": your_match,
        }

    async def _broadcast(self, cup: Cup) -> None:
        for person in list(cup.members):
            conn = self.arena.conns.get(person.user_id)
            if conn is None:
                continue
            await self.arena.send_to(conn, self._snapshot(cup, person.user_id))

    async def _close(self, cup: Cup, reason: str) -> None:
        for person in list(cup.members):
            conn = self.arena.conns.get(person.user_id)
            if conn is not None:
                await self.arena.send_to(
                    conn, {"type": "TOURNAMENT_CLOSED", "code": cup.code, "reason": reason}
                )
            if self.user_cup.get(person.user_id) == cup.code:
                self.user_cup.pop(person.user_id, None)
        self.cups.pop(cup.code, None)

    # ------------------------------------------------------------------ entry

    async def handle(self, conn: "Conn", message: dict[str, Any]) -> None:
        kind = message.get("type")
        if kind == "CREATE_TOURNAMENT":
            await self.create(conn, message)
        elif kind == "JOIN_TOURNAMENT":
            await self.join(conn, message)
        elif kind == "LEAVE_TOURNAMENT":
            await self.leave(conn)
        elif kind == "TOURNAMENT_READY":
            await self.ready(conn)

    async def restore(self, conn: "Conn") -> None:
        """Send the bracket again after a reconnect."""
        cup = self.cup_of(conn.user_id)
        if cup is not None:
            await self.arena.send_to(conn, self._snapshot(cup, conn.user_id))

    async def create(self, conn: "Conn", message: dict[str, Any]) -> None:
        current = self.cup_of(conn.user_id)
        if current is not None:
            if current.status == "finished":
                self._forget(current, conn.user_id)
            else:
                await self.arena.error(conn, "already_in_cup", "Leave your cup first.")
                return

        board = message.get("board", "classic3")
        if board not in rules.SUPPORTED_BOARDS:
            await self.arena.error(conn, "bad_board", "Pick a valid board.")
            return
        size = message.get("size", 4)
        if size not in CUP_SIZES:
            await self.arena.error(conn, "bad_size", "A cup holds 2, 4 or 8 players.")
            return
        if len(self.cups) >= MAX_CUPS:
            await self.arena.error(conn, "cup_limit", "The arena holds enough cups. Try later.")
            return

        cup = Cup(code=self._new_code(), board=board, size=size, host_id=conn.user_id)
        cup.members.append(_member(conn))
        self.cups[cup.code] = cup
        self.user_cup[conn.user_id] = cup.code
        await self.arena.send_to(conn, self._snapshot(cup, conn.user_id))

    async def join(self, conn: "Conn", message: dict[str, Any]) -> None:
        code = str(message.get("code", "")).strip().upper()
        cup = self.cups.get(code)
        if cup is None:
            await self.arena.error(conn, "cup_not_found", "No cup uses that code.")
            return
        if self.user_cup.get(conn.user_id) == cup.code:
            await self.arena.send_to(conn, self._snapshot(cup, conn.user_id))
            return
        if self.user_cup.get(conn.user_id):
            await self.arena.error(conn, "already_in_cup", "Leave your cup first.")
            return
        if cup.status != "open":
            await self.arena.error(conn, "cup_started", "That cup has already started.")
            return
        if len(cup.members) >= cup.size:
            await self.arena.error(conn, "cup_full", "That cup is full.")
            return

        cup.members.append(_member(conn))
        self.user_cup[conn.user_id] = cup.code
        if len(cup.members) == cup.size:
            self._begin(cup)
        await self._broadcast(cup)

    async def leave(self, conn: "Conn") -> None:
        cup = self.cup_of(conn.user_id)
        if cup is None:
            await self.arena.send_to(conn, {"type": "TOURNAMENT_CLOSED", "code": "", "reason": "left"})
            return
        if cup.status == "playing":
            await self.arena.error(
                conn, "cup_locked", "Finish your cup match, or let the clock award it."
            )
            return
        if cup.status == "finished":
            self._forget(cup, conn.user_id)
            await self.arena.send_to(conn, {"type": "TOURNAMENT_CLOSED", "code": cup.code, "reason": "left"})
            if not cup.members:
                self.cups.pop(cup.code, None)
            return

        if cup.host_id == conn.user_id:
            await self._close(cup, "The host closed the lobby.")
            return
        self._forget(cup, conn.user_id)
        await self.arena.send_to(conn, {"type": "TOURNAMENT_CLOSED", "code": cup.code, "reason": "left"})
        await self._broadcast(cup)

    def _forget(self, cup: Cup, user_id: int) -> None:
        cup.members = [person for person in cup.members if person.user_id != user_id]
        if self.user_cup.get(user_id) == cup.code:
            self.user_cup.pop(user_id, None)

    def _begin(self, cup: Cup) -> None:
        players = [person.user_id for person in cup.members]
        random.shuffle(players)
        pairs = [(players[i], players[i + 1]) for i in range(0, len(players), 2)]
        cup.rounds = [[Match(0, index, a, b) for index, (a, b) in enumerate(pairs)]]
        cup.status = "playing"

    # ----------------------------------------------------------------- ready

    async def ready(self, conn: "Conn") -> None:
        cup = self.cup_of(conn.user_id)
        if cup is None or cup.status != "playing":
            await self.arena.error(conn, "no_cup", "You are not in a running cup.")
            return
        match = self._current_match(cup, conn.user_id)
        if match is None:
            await self.arena.error(conn, "no_match", "Your next match is not ready yet.")
            return
        if match.room is not None:
            await self.arena.error(conn, "match_started", "Your match is already live.")
            return

        match.ready.add(conn.user_id)
        rival_id = match.other(conn.user_id)
        both_ready = match.a in match.ready and match.b in match.ready
        if both_ready:
            a_conn = self.arena.conns.get(match.a) if match.a is not None else None
            b_conn = self.arena.conns.get(match.b) if match.b is not None else None
            if not self._online(match.a) or not self._online(match.b) or a_conn is None or b_conn is None:
                match.ready = {uid for uid in match.ready if self._online(uid)}
                await self.arena.error(
                    conn, "rival_offline", "Your rival is offline. The match starts when they return."
                )
                await self._broadcast(cup)
                return
            room = await self.arena.open_cup_match(
                cup.code, cup.board, match.round_no, match.index, a_conn, b_conn
            )
            if room is None:
                match.ready.discard(conn.user_id)
                await self.arena.error(conn, "busy", "A player is still in another match.")
                await self._broadcast(cup)
                return
            match.room = room
            match.ready = {match.a, match.b}
            _ = rival_id
        await self._broadcast(cup)

    # ---------------------------------------------------------------- results

    async def on_match_finished(self, room: "Room") -> None:
        cup = self.cups.get(room.tournament or "")
        if cup is None or room.state is None:
            return
        match = self._match_at(cup, room.round_no, room.match_no)
        if match is None or match.winner is not None:
            return

        result = room.state.get("result", {})
        mark = result.get("winner")
        if result.get("status") != "won" or mark is None or room.guest is None:
            # A draw replays the same pairing.
            match.ready.clear()
            match.room = None
            await self._broadcast(cup)
            return

        winner = room.host if room.host.mark == mark else room.guest
        loser = room.guest if winner is room.host else room.host
        if not match.has(winner.user_id):
            log.warning("cup %s got a winner outside its match", cup.code)
            return
        match.winner = winner.user_id
        match.room = None
        match.ready.clear()

        round_done = all(entry.winner is not None for entry in cup.rounds[match.round_no])
        if round_done and len(cup.rounds[match.round_no]) == 1:
            cup.status = "finished"
            cup.champion = winner.user_id
            await self._award(winner.user_id)
            await self._broadcast(cup)
            self._spawn(self._retire(cup))
            return

        if round_done:
            winners = [entry.winner for entry in cup.rounds[match.round_no] if entry.winner]
            cup.rounds.append(
                [
                    Match(match.round_no + 1, index // 2, winners[index], winners[index + 1])
                    for index in range(0, len(winners), 2)
                ]
            )
        await self._broadcast(cup)
        _ = loser

    async def _award(self, user_id: int) -> None:
        async with SessionLocal() as session:
            user = await session.get(User, user_id)
            if user is None:
                return
            user.xp += CHAMPION_XP
            await unlock_achievements(session, user)
            await session.commit()

    async def _retire(self, cup: Cup) -> None:
        await asyncio.sleep(KEEP_FINISHED_SECONDS)
        if self.cups.get(cup.code) is cup:
            for person in list(cup.members):
                if self.user_cup.get(person.user_id) == cup.code:
                    self.user_cup.pop(person.user_id, None)
            self.cups.pop(cup.code, None)

    # ------------------------------------------------------------------ exits

    async def on_disconnect(self, conn: "Conn") -> None:
        cup = self.cup_of(conn.user_id)
        if cup is None:
            return
        if cup.status == "playing":
            for rnd in cup.rounds:
                for match in rnd:
                    match.ready.discard(conn.user_id)
            await self._broadcast(cup)
            return
        if cup.status == "finished":
            return
        self._spawn(self._lobby_grace(cup, conn.user_id))

    async def _lobby_grace(self, cup: Cup, user_id: int) -> None:
        await asyncio.sleep(settings.room_grace_seconds)
        if self.cups.get(cup.code) is not cup or cup.status != "open":
            return
        if self._online(user_id):
            return
        if cup.host_id == user_id:
            await self._close(cup, "The host left the lobby.")
            return
        if cup.member(user_id) is None:
            return
        self._forget(cup, user_id)
        await self._broadcast(cup)

    async def shutdown(self) -> None:
        for task in list(self.tasks):
            task.cancel()
        self.cups.clear()
        self.user_cup.clear()
