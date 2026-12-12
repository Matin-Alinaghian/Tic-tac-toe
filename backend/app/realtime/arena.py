"""Realtime arena over WebSocket.

The server owns every game state. Clients send intents; the server validates
turn order, cell ownership, the active sub-board and the end of the game before
it broadcasts a new snapshot.
"""

from __future__ import annotations

import asyncio
import json
import logging
import secrets
import time
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app import presence
from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import decode_token
from app.games import rules
from app.games.engine import IllegalMove
from app.models import Game, GameMove, User
from app.realtime.tournaments import TournamentHall
from app.services import apply_outcome, elo_delta, unlock_achievements

log = logging.getLogger(__name__)

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
EMOJIS = {"😂", "😮", "👏", "😢", "🎉", "🔥", "🤝", "😎"}
MAX_WATCHERS = 25


@dataclass
class Conn:
    ws: WebSocket
    user_id: int
    username: str
    display_name: str
    rating: int
    is_guest: bool
    mark: str | None = None
    connected: bool = True
    send_lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    bucket: list[float] = field(default_factory=list)


@dataclass
class Room:
    code: str
    board_type: str
    host: Conn
    guest: Conn | None = None
    spectators: dict[int, Conn] = field(default_factory=dict)
    state: dict[str, Any] | None = None
    status: str = "waiting"
    rematch: set[int] = field(default_factory=set)
    moves: list[dict[str, Any]] = field(default_factory=list)
    recorded: bool = False
    tournament: str | None = None
    round_no: int = 0
    match_no: int = 0
    created_at: float = field(default_factory=time.time)

    def players(self) -> list[Conn]:
        return [p for p in (self.host, self.guest) if p is not None]

    def conn_of(self, user_id: int) -> Conn | None:
        for player in self.players():
            if player.user_id == user_id:
                return player
        return None

    def has(self, user_id: int) -> bool:
        return self.conn_of(user_id) is not None

    def slot_of(self, conn: Conn) -> str:
        if conn is self.host:
            return "host"
        if conn is self.guest:
            return "guest"
        return "spectator"

    def watchers(self) -> list[Conn]:
        return list(self.spectators.values())

    def snapshot(self, conn: Conn) -> dict[str, Any]:
        return {
            "type": "ROOM",
            "code": self.code,
            "board_type": self.board_type,
            "status": self.status,
            "state": self.state,
            "you": {
                "mark": conn.mark if self.slot_of(conn) != "spectator" else None,
                "slot": self.slot_of(conn),
            },
            "tournament": self.tournament,
            "players": [
                {
                    "slot": "host" if p is self.host else "guest",
                    "username": p.username,
                    "display_name": p.display_name,
                    "rating": p.rating,
                    "mark": p.mark,
                    "connected": p.connected,
                    "rematch": p.user_id in self.rematch,
                }
                for p in self.players()
            ],
        }


class Arena:
    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}
        self.user_room: dict[int, str] = {}
        self.user_watch: dict[int, str] = {}
        self.queue: list[tuple[Conn, str]] = []
        self.conns: dict[int, Conn] = {}
        self.lock = asyncio.Lock()
        self.tasks: set[asyncio.Task] = set()
        self.cups = TournamentHall(self)

    # ---------------------------------------------------------------- plumbing

    async def _send(self, conn: Conn, payload: dict[str, Any]) -> None:
        if not conn.connected:
            return
        try:
            async with conn.send_lock:
                await conn.ws.send_text(json.dumps(payload))
        except Exception:
            conn.connected = False

    async def _broadcast(self, room: Room) -> None:
        """Send the authoritative snapshot to every seat and watcher."""
        for player in room.players():
            await self._send(player, room.snapshot(player))
        for watcher in room.watchers():
            await self._send(watcher, room.snapshot(watcher))

    async def _event(self, room: Room, payload: dict[str, Any]) -> None:
        """Send a one-off event (start, emote, presence) without a snapshot."""
        for player in room.players():
            await self._send(player, payload)

    async def _error(self, conn: Conn, code: str, message: str) -> None:
        await self._send(conn, {"type": "ERROR", "code": code, "message": message})

    # Public helpers for the tournament hall, which lives in its own module.
    async def send_to(self, conn: Conn, payload: dict[str, Any]) -> None:
        await self._send(conn, payload)

    async def error(self, conn: Conn, code: str, message: str) -> None:
        await self._error(conn, code, message)

    def _drop_watch(self, conn: Conn) -> None:
        """A watcher who takes a seat stops watching first."""
        code = self.user_watch.pop(conn.user_id, None)
        if code is not None:
            watched = self.rooms.get(code)
            if watched is not None:
                watched.spectators.pop(conn.user_id, None)

    def _new_code(self) -> str:
        for _ in range(40):
            code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
            if code not in self.rooms:
                return code
        raise RuntimeError("room code space exhausted")

    def _spawn(self, coro) -> None:
        task = asyncio.create_task(coro)
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    # ------------------------------------------------------------------- entry

    async def serve(self, ws: WebSocket) -> None:
        token = ws.query_params.get("token", "")
        try:
            payload = decode_token(token)
            user_id = int(payload["sub"])
        except Exception:
            await ws.close(code=4401)
            return

        conn: Conn | None = None
        async with SessionLocal() as session:
            user = await session.get(User, user_id)
            if user is None or not user.is_active or user.is_banned:
                await ws.close(code=4401)
                return
            conn = Conn(
                ws=ws,
                user_id=user.id,
                username=user.username,
                display_name=user.display_name,
                rating=user.rating,
                is_guest=user.is_guest,
            )

        await ws.accept()
        presence.mark_online(conn.user_id)
        await self._send(
            conn,
            {
                "type": "WELCOME",
                "player": {
                    "username": conn.username,
                    "display_name": conn.display_name,
                    "rating": conn.rating,
                    "is_guest": conn.is_guest,
                },
            },
        )

        # Reconnect into a room that is still alive.
        existing_code = self.user_room.get(conn.user_id)
        if existing_code:
            room = self.rooms.get(existing_code)
            seat = room.conn_of(conn.user_id) if room else None
            if room and seat:
                # Take the seat over with this socket and send the board back, so
                # a returning player sees the match without asking again.
                conn.mark = seat.mark
                seat.connected = False
                if room.host is seat:
                    room.host = conn
                else:
                    room.guest = conn
                await self._event(room, {"type": "RIVAL_BACK", "name": conn.display_name})
                await self._send(conn, room.snapshot(conn))
            else:
                self.user_room.pop(conn.user_id, None)

        self.conns[conn.user_id] = conn
        await self.cups.restore(conn)

        try:
            while True:
                raw = await ws.receive_text()
                now = time.time()
                conn.bucket = [t for t in conn.bucket if now - t < 1.0] + [now]
                if len(conn.bucket) > settings.ws_message_rate_per_second:
                    await self._error(conn, "rate_limited", "Slow down a little.")
                    continue

                try:
                    message = json.loads(raw)
                except json.JSONDecodeError:
                    await self._error(conn, "bad_json", "Message must be JSON.")
                    continue
                if not isinstance(message, dict):
                    await self._error(conn, "bad_json", "Message must be an object.")
                    continue

                await self._dispatch(conn, message)
        except WebSocketDisconnect:
            pass
        except Exception:  # network tear-down of any kind
            log.exception("arena socket failed")
        finally:
            presence.mark_offline(conn.user_id)
            await self._on_disconnect(conn)

    async def _dispatch(self, conn: Conn, message: dict[str, Any]) -> None:
        kind = message.get("type")
        if not isinstance(kind, str):
            await self._error(conn, "bad_payload", "Missing message type.")
            return

        if kind == "PING":
            await self._send(conn, {"type": "PONG", "t": time.time()})
        elif kind == "CREATE_ROOM":
            await self.create_room(conn, message)
        elif kind == "JOIN_ROOM":
            await self.join_room(conn, message)
        elif kind == "WATCH_ROOM":
            await self.watch_room(conn, message)
        elif kind == "QUICK_MATCH":
            await self.quick_match(conn, message)
        elif kind == "CANCEL_QUEUE":
            self.queue = [(c, b) for c, b in self.queue if c.user_id != conn.user_id]
            await self._send(conn, {"type": "QUEUE_CANCELLED"})
        elif kind == "MAKE_MOVE":
            await self.make_move(conn, message)
        elif kind == "REMATCH":
            await self.rematch(conn)
        elif kind == "LEAVE_ROOM":
            await self.leave_room(conn)
        elif kind == "EMOTE":
            await self.emote(conn, message)
        elif kind in {"CREATE_TOURNAMENT", "JOIN_TOURNAMENT", "LEAVE_TOURNAMENT", "TOURNAMENT_READY"}:
            await self.cups.handle(conn, message)
        else:
            await self._error(conn, "unknown_type", f"Unknown message: {kind}")

    # ----------------------------------------------------------------- actions

    def _board_or_error(self, conn: Conn, board_type: Any) -> str | None:
        if not isinstance(board_type, str) or board_type not in rules.SUPPORTED_BOARDS:
            return None
        return board_type

    async def create_room(self, conn: Conn, message: dict[str, Any]) -> None:
        board_type = self._board_or_error(conn, message.get("board", "classic3"))
        if board_type is None:
            await self._error(conn, "bad_board", "Pick a valid board.")
            return
        starter = message.get("starter", "host")
        if starter not in ("host", "guest", "random"):
            starter = "host"

        self._drop_watch(conn)
        await self.leave_room(conn, silent=True)

        async with self.lock:
            if conn.user_id in self.user_room:
                await self._error(conn, "already_in_room", "Leave your current room first.")
                return
            room = Room(code=self._new_code(), board_type=board_type, host=conn)
            starter_is_host = starter != "guest" if starter != "random" else secrets.randbelow(2) == 0
            if starter_is_host:
                conn.mark = "X"
            else:
                conn.mark = "O"
            room.status = "waiting"
            self.rooms[room.code] = room
            self.user_room[conn.user_id] = room.code

        await self._send(conn, room.snapshot(conn))

    async def join_room(self, conn: Conn, message: dict[str, Any]) -> None:
        code = str(message.get("code", "")).strip().upper()
        if not code:
            await self._error(conn, "bad_payload", "Enter a room code.")
            return

        self._drop_watch(conn)
        started = False
        async with self.lock:
            room = self.rooms.get(code)
            if room is None:
                await self._error(conn, "room_not_found", "No room uses that code.")
                return
            if room.has(conn.user_id):
                # A new socket takes the seat. Replacing the seat keeps the old
                # socket's teardown from touching the live connection.
                seat = room.conn_of(conn.user_id)
                assert seat is not None
                if seat is not conn:
                    conn.mark = seat.mark
                    seat.connected = False
                    if room.host is seat:
                        room.host = conn
                    else:
                        room.guest = conn
                self.user_room[conn.user_id] = room.code
            elif room.guest is not None:
                if room.guest.connected:
                    await self._error(conn, "room_full", "That room is already full.")
                    return
                room.guest = None
                # fall through and take the free seat
            if room.guest is None and not room.has(conn.user_id):
                if conn.user_id in self.user_room:
                    await self._error(conn, "already_in_room", "Leave your current room first.")
                    return
                conn.mark = "O" if room.host.mark == "X" else "X"
                room.guest = conn
                self.user_room[conn.user_id] = code
                room.state = rules.new_game(
                    room.board_type,
                    "X" if room.host.mark == "X" else "O",
                )
                room.status = "playing"
                started = True

            snapshot_host = room.snapshot(room.host)
            snapshot_guest = room.snapshot(room.guest) if room.guest else None

        await self._send(room.host, snapshot_host)
        if room.guest:
            await self._send(room.guest, snapshot_guest)
        if started:
            await self._event(room, {"type": "GAME_START", "code": room.code})

    async def watch_room(self, conn: Conn, message: dict[str, Any]) -> None:
        """Join a room as a read-only watcher. Never takes a seat."""
        code = str(message.get("code", "")).strip().upper()
        if not code:
            await self._error(conn, "bad_payload", "Enter a room code.")
            return
        async with self.lock:
            room = self.rooms.get(code)
            if room is None:
                await self._error(conn, "room_not_found", "No room uses that code.")
                return
            if conn.user_id in self.user_room:
                await self._error(conn, "already_in_room", "Leave your current match first.")
                return
            if room.has(conn.user_id):
                await self._error(conn, "already_in_room", "You are playing in this room.")
                return
            if conn.user_id not in room.spectators and len(room.spectators) >= MAX_WATCHERS:
                await self._error(conn, "room_full", "This room has enough watchers.")
                return
            conn.mark = None
            room.spectators[conn.user_id] = conn
            self.user_watch[conn.user_id] = code
        await self._send(conn, room.snapshot(conn))

    async def quick_match(self, conn: Conn, message: dict[str, Any]) -> None:
        board_type = self._board_or_error(conn, message.get("board", "classic3"))
        if board_type is None:
            await self._error(conn, "bad_board", "Pick a valid board.")
            return
        self._drop_watch(conn)
        if conn.user_id in self.user_room:
            await self._error(conn, "already_in_room", "Leave your current room first.")
            return

        partner: Conn | None = None
        async with self.lock:
            self.queue = [
                (c, b) for c, b in self.queue if c.connected and c.user_id != conn.user_id
            ]
            for index, (candidate, candidate_board) in enumerate(self.queue):
                if candidate_board == board_type and candidate.user_id != conn.user_id:
                    partner = candidate
                    self.queue.pop(index)
                    break

            if partner is None:
                self.queue.append((conn, board_type))

        if partner is None:
            await self._send(conn, {"type": "QUEUED", "board": board_type})
            return

        async with self.lock:
            room = Room(
                code=self._new_code(),
                board_type=board_type,
                host=partner,
                guest=conn,
                status="playing",
            )
            first = secrets.randbelow(2) == 0
            room.host.mark = "X" if first else "O"
            room.guest.mark = "O" if first else "X"
            room.state = rules.new_game(board_type, "X")
            self.rooms[room.code] = room
            self.user_room[conn.user_id] = room.code
            self.user_room[partner.user_id] = room.code

        for player in room.players():
            await self._send(player, room.snapshot(player))
        await self._event(room, {"type": "GAME_START", "code": room.code})

    async def open_cup_match(
        self,
        cup_code: str,
        board_type: str,
        round_no: int,
        match_no: int,
        a: Conn,
        b: Conn,
    ) -> str | None:
        """Seat two cup players in a fresh room. Returns the room code."""
        for player in (a, b):
            old = self._room_of(player)
            if old is None:
                continue
            if old.status != "finished":
                return None
            await self._teardown(old)

        async with self.lock:
            room = Room(
                code=self._new_code(),
                board_type=board_type,
                host=a,
                guest=b,
                status="playing",
                tournament=cup_code,
                round_no=round_no,
                match_no=match_no,
            )
            first = secrets.randbelow(2) == 0
            room.host.mark = "X" if first else "O"
            room.guest.mark = "O" if first else "X"
            room.state = rules.new_game(board_type, "X")
            self.rooms[room.code] = room
            self.user_room[a.user_id] = room.code
            self.user_room[b.user_id] = room.code

        for player in room.players():
            await self._send(player, room.snapshot(player))
        await self._event(room, {"type": "GAME_START", "code": room.code})
        return room.code

    async def make_move(self, conn: Conn, message: dict[str, Any]) -> None:
        finished_now = False
        room: Room | None = None
        error: tuple[str, str] | None = None
        async with self.lock:
            room = self._room_of(conn)
            if room is None or room.state is None:
                error = ("no_room", "You are not in a match.")
            elif room.status != "playing":
                error = ("game_over", "This match is already finished.")
            else:
                seat = room.conn_of(conn.user_id)
                if seat is None or seat.mark is None:
                    error = ("no_seat", "You have no seat in this match.")
                else:
                    try:
                        room.state = rules.apply(room.state, seat.mark, message)
                        room.moves.append(
                            {
                                "mark": seat.mark,
                                "index": message.get("index"),
                                "board": message.get("board"),
                                "cell": message.get("cell"),
                            }
                        )
                        if room.state["result"]["status"] != "playing":
                            room.status = "finished"
                            finished_now = True
                    except IllegalMove as exc:
                        error = (exc.code, exc.message)
                    except Exception:
                        error = ("bad_payload", "That move could not be read.")

        if error is not None:
            await self._error(conn, *error)
            return

        assert room is not None

        await self._broadcast(room)
        if finished_now:
            await self._finish(room)

    async def rematch(self, conn: Conn) -> None:
        started = False
        room: Room | None = None
        async with self.lock:
            room = self._room_of(conn)
            if room is not None and room.guest is not None:
                room.rematch.add(conn.user_id)
                if len(room.rematch) >= 2:
                    room.host.mark, room.guest.mark = room.guest.mark, room.host.mark
                    room.state = rules.new_game(room.board_type, "X")
                    room.status = "playing"
                    room.rematch.clear()
                    room.moves.clear()
                    room.recorded = False
                    started = True

        if room is None or room.guest is None:
            await self._error(conn, "no_room", "No rival to rematch with.")
            return
        await self._broadcast(room)
        if started:
            await self._event(room, {"type": "GAME_START", "code": room.code})

    async def leave_room(self, conn: Conn, silent: bool = False) -> None:
        watch_code = self.user_watch.pop(conn.user_id, None)
        if watch_code is not None:
            room = self.rooms.get(watch_code)
            if room is not None:
                room.spectators.pop(conn.user_id, None)
            if not silent:
                await self._send(conn, {"type": "ROOM_CLOSED"})
            return

        forfeit: Room | None = None
        async with self.lock:
            room = self._room_of(conn)
            if room is not None and room.status == "playing" and room.state is not None:
                rival = room.guest if room.host.user_id == conn.user_id else room.host
                if rival is not None and rival.connected:
                    forfeit = room
                    self._set_winner(room, rival)

        if room is None:
            if not silent:
                await self._send(conn, {"type": "ROOM_CLOSED"})
            return

        if forfeit is not None:
            await self._finish(forfeit)
            await self._broadcast(forfeit)

        await self._teardown(room, leaver=conn, silent=silent)

    async def emote(self, conn: Conn, message: dict[str, Any]) -> None:
        emoji = message.get("emoji")
        if emoji not in EMOJIS:
            await self._error(conn, "bad_emoji", "Pick one of the arena reactions.")
            return
        room = self._room_of(conn)
        if room is None:
            return
        for player in room.players():
            if player.user_id != conn.user_id:
                await self._send(
                    player, {"type": "EMOTE", "emoji": emoji, "from": conn.display_name}
                )

    # ------------------------------------------------------------------ finish

    def _room_of(self, conn: Conn) -> Room | None:
        code = self.user_room.get(conn.user_id)
        return self.rooms.get(code) if code else None

    def _set_winner(self, room: Room, winner: Conn) -> None:
        if room.state is None:
            return
        room.state["result"] = {
            "status": "won",
            "winner": winner.mark,
            "line": None,
            "boards_line": None,
            "forfeit": True,
        }
        room.status = "finished"

    async def _finish(self, room: Room) -> None:
        await self._record(room)
        if room.tournament:
            await self.cups.on_match_finished(room)

    async def _record(self, room: Room) -> None:
        if room.recorded or room.state is None:
            return
        room.recorded = True
        result = room.state["result"]
        winner_mark = result.get("winner")
        guest = room.guest
        host = room.host
        winner = host if winner_mark == host.mark else guest if guest and winner_mark == guest.mark else None

        async with SessionLocal() as session:
            xp_awarded = 0
            delta = 0

            host_row = await session.get(User, host.user_id)
            guest_row = await session.get(User, guest.user_id) if guest else None
            participants = [p for p in (host_row, guest_row) if p is not None]

            rated = (
                host_row is not None
                and guest_row is not None
                and not host_row.is_guest
                and not guest_row.is_guest
            )
            if rated and host_row and guest_row:
                host_score = 0.5 if result["status"] == "draw" else (1.0 if winner is host else 0.0)
                host_rating, guest_rating = host_row.rating, guest_row.rating
                delta = elo_delta(host_rating, guest_rating, host_score)
                guest_delta = elo_delta(guest_rating, host_rating, 1.0 - host_score)
                host_row.rating = max(100, host_rating + delta)
                guest_row.rating = max(100, guest_rating + guest_delta)

            for player in participants:
                if result["status"] == "draw":
                    outcome = "draw"
                elif winner is not None and winner.user_id == player.id:
                    outcome = "win"
                else:
                    outcome = "loss"
                xp_awarded += apply_outcome(player, outcome, mode="online")
                await unlock_achievements(session, player)

            game = Game(
                room_code=room.code,
                mode="online",
                board_type=room.board_type,
                player_x_id=(
                    host_row.id
                    if host_row is not None and host.mark == "X"
                    else guest_row.id
                    if guest_row is not None
                    else None
                ),
                player_o_id=(
                    host_row.id
                    if host_row is not None and host.mark == "O"
                    else guest_row.id
                    if guest_row is not None
                    else None
                ),
                winner_id=winner.user_id if winner is not None else None,
                is_draw=result["status"] == "draw",
                move_count=len(room.moves),
                rating_delta=delta,
                xp_awarded=xp_awarded,
                finished_at=datetime.now(UTC),
            )
            session.add(game)
            await session.flush()
            for index, move in enumerate(room.moves, start=1):
                session.add(
                    GameMove(
                        game_id=game.id,
                        move_no=index,
                        mark=move["mark"],
                        board_index=move.get("board"),
                        cell_index=move.get("index")
                        if move.get("index") is not None
                        else move.get("cell", 0),
                    )
                )
            await session.commit()

    # -------------------------------------------------------------- teardown

    async def _teardown(self, room: Room, leaver: Conn | None = None, silent: bool = False) -> None:
        async with self.lock:
            self.rooms.pop(room.code, None)
            for player in room.players():
                if self.user_room.get(player.user_id) == room.code:
                    self.user_room.pop(player.user_id, None)
        for player in room.players():
            if leaver is not None and player.user_id == leaver.user_id:
                continue
            await self._send(player, {"type": "ROOM_CLOSED"})
        for watcher in room.watchers():
            self.user_watch.pop(watcher.user_id, None)
            await self._send(watcher, {"type": "ROOM_CLOSED"})
        room.spectators.clear()
        if leaver is not None and not silent:
            await self._send(leaver, {"type": "ROOM_CLOSED"})

    async def _on_disconnect(self, conn: Conn) -> None:
        conn.connected = False
        if self.conns.get(conn.user_id) is conn:
            self.conns.pop(conn.user_id, None)
        await self.cups.on_disconnect(conn)
        watch_code = self.user_watch.pop(conn.user_id, None)
        if watch_code is not None:
            watched = self.rooms.get(watch_code)
            if watched is not None:
                watched.spectators.pop(conn.user_id, None)
            return

        room = self._room_of(conn)
        if room is None:
            self.queue = [(c, b) for c, b in self.queue if c.user_id != conn.user_id]
            return
        seat = room.conn_of(conn.user_id)
        if seat is not None and seat is not conn:
            # A newer socket holds this seat; the old one closing changes nothing.
            return

        async with self.lock:
            stay = [p for p in room.players() if p.connected]
        if not stay:
            # A cup room belongs to its bracket: keep it while both players are
            # away so they can come back to the same board.
            if room.tournament is None:
                await self._teardown(room)
                return

        await self._event(room, {"type": "RIVAL_OFFLINE", "name": conn.display_name})

        self._spawn(self._grace_timer(room, conn))

    async def _grace_timer(self, room: Room, conn: Conn) -> None:
        await asyncio.sleep(settings.room_grace_seconds)
        seated = room.conn_of(conn.user_id)
        if self.rooms.get(room.code) is not room or (seated is not None and seated.connected):
            return
        rival = room.guest if room.host.user_id == conn.user_id else room.host
        if room.status == "playing" and rival is not None and rival.connected:
            self._set_winner(room, rival)
            await self._finish(room)
            await self._broadcast(room)
        elif room.status == "finished" and room.recorded:
            await self._broadcast(room)
        elif room.tournament is not None:
            # The cup still needs this match; leave the room for a return.
            return
        await self._teardown(room)

    async def shutdown(self) -> None:
        for task in list(self.tasks):
            task.cancel()
        self.rooms.clear()
        self.user_room.clear()
        self.user_watch.clear()
        self.queue.clear()
        self.conns.clear()
        await self.cups.shutdown()


arena = Arena()
