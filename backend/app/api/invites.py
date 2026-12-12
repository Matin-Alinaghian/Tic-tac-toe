"""Friend invites to an open arena room.

Rules:
- you can only invite a friend
- the room must be yours, open and still waiting for a rival
- one pending invite per sender, receiver and room
- invites expire after 10 minutes, or when the room closes
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import presence
from app.core.db import get_session
from app.core.deps import current_user
from app.models import RoomInvite, User
from app.realtime.arena import arena
from app.realtime.inbox import inbox
from app.schemas import (
    RoomInviteAcceptOut,
    RoomInviteOut,
    RoomInvitesOut,
    person_out,
)
from app.social import are_friends, block_sets

router = APIRouter(prefix="/api/arena", tags=["arena"])

INVITE_TTL = timedelta(minutes=10)


def _cutoff() -> datetime:
    return datetime.now(UTC) - INVITE_TTL


def _fresh(created_at: datetime) -> bool:
    """SQLite hands back naive datetimes; read them as UTC."""
    value = created_at if created_at.tzinfo else created_at.replace(tzinfo=UTC)
    return value >= _cutoff()


def _open_room_for(user_id: int, code: str):
    room = arena.rooms.get(code.upper())
    if room is None:
        return None
    if room.host.user_id != user_id or room.guest is not None or room.status != "waiting":
        return None
    return room


async def _lookup(session: AsyncSession, username: str) -> User:
    user = (
        await session.execute(select(User).where(User.username == username.strip()))
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="Player not found.")
    return user


async def _pending_invites(session: AsyncSession, user_id: int) -> list[RoomInvite]:
    rows = (
        await session.scalars(
            select(RoomInvite)
            .where(
                RoomInvite.status == "pending",
                RoomInvite.created_at >= _cutoff(),
                or_(
                    RoomInvite.from_user_id == user_id,
                    RoomInvite.to_user_id == user_id,
                ),
            )
            .order_by(RoomInvite.id.desc())
        )
    ).all()
    # Drop invites whose room is already gone, so the list never shows a dead room.
    live = [row for row in rows if row.code in arena.rooms]
    for row in rows:
        if row.code not in arena.rooms:
            row.status = "expired"
    if len(live) != len(rows):
        await session.commit()
    return live


def _out(row: RoomInvite, other: User, relationship: str = "friend") -> RoomInviteOut:
    created = (
        row.created_at.replace(tzinfo=UTC)
        if row.created_at.tzinfo is None
        else row.created_at
    )
    return RoomInviteOut(
        id=row.id,
        code=row.code,
        board_type=row.board_type,
        person=person_out(other, relationship, presence.is_online(other.id)),
        created_at=created,
    )


@router.get("/invites", response_model=RoomInvitesOut)
async def list_invites(
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> RoomInvitesOut:
    rows = await _pending_invites(session, user.id)
    other_ids = {
        row.from_user_id if row.to_user_id == user.id else row.to_user_id for row in rows
    }
    users = (
        (await session.scalars(select(User).where(User.id.in_(other_ids)))).all()
        if other_ids
        else []
    )
    by_id = {u.id: u for u in users}

    incoming: list[RoomInviteOut] = []
    outgoing: list[RoomInviteOut] = []
    for row in rows:
        if row.to_user_id == user.id:
            other = by_id.get(row.from_user_id)
            if other is not None:
                incoming.append(_out(row, other))
        else:
            other = by_id.get(row.to_user_id)
            if other is not None:
                outgoing.append(_out(row, other))
    return RoomInvitesOut(incoming=incoming, outgoing=outgoing)


@router.post("/invites", response_model=RoomInviteOut, status_code=status.HTTP_201_CREATED)
async def send_invite(
    payload: dict,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> RoomInviteOut:
    username = str(payload.get("username", "")).strip()
    code = str(payload.get("code", "")).strip().upper()
    if not username:
        raise HTTPException(status_code=422, detail="Pick a friend to invite.")
    if not code:
        raise HTTPException(status_code=422, detail="Open a room first.")

    target = await _lookup(session, username)
    if target.id == user.id:
        raise HTTPException(status_code=400, detail="You are already in this room.")

    if not await are_friends(session, user.id, target.id):
        raise HTTPException(status_code=403, detail="You can only invite friends.")

    by_me, of_me = await block_sets(session, user.id)
    if target.id in by_me or target.id in of_me:
        raise HTTPException(status_code=403, detail="This player is blocked.")

    room = _open_room_for(user.id, code)
    if room is None:
        raise HTTPException(
            status_code=409,
            detail="That room is not open for a rival. Create or reopen it first.",
        )

    if target.id in arena.user_room:
        raise HTTPException(
            status_code=409, detail="This player is already in a match."
        )

    existing = (
        await session.execute(
            select(RoomInvite).where(
                RoomInvite.from_user_id == user.id,
                RoomInvite.to_user_id == target.id,
                RoomInvite.code == room.code,
            )
        )
    ).scalar_one_or_none()

    if existing is not None and existing.status == "pending" and _fresh(existing.created_at):
        raise HTTPException(status_code=409, detail="Invite already sent. Wait for an answer.")

    if existing is not None:
        existing.status = "pending"
        existing.board_type = room.board_type
        existing.created_at = datetime.now(UTC)
        existing.responded_at = None
        row = existing
    else:
        row = RoomInvite(
            from_user_id=user.id,
            to_user_id=target.id,
            code=room.code,
            board_type=room.board_type,
        )
        session.add(row)

    await session.commit()
    await session.refresh(row)

    inbox.push(
        target.id,
        {
            "type": "room_invite",
            "invite": {
                "id": row.id,
                "code": row.code,
                "board_type": row.board_type,
                "created_at": row.created_at.isoformat(),
                "from": {
                    "username": user.username,
                    "display_name": user.display_name,
                },
            },
        },
    )
    return _out(row, target)


@router.post("/invites/{invite_id}/accept", response_model=RoomInviteAcceptOut)
async def accept_invite(
    invite_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> RoomInviteAcceptOut:
    row = await session.get(RoomInvite, invite_id)
    if row is None or row.to_user_id != user.id:
        raise HTTPException(status_code=404, detail="Invite not found.")
    if row.status != "pending":
        raise HTTPException(status_code=400, detail="This invite is no longer open.")
    if not _fresh(row.created_at):
        row.status = "expired"
        await session.commit()
        raise HTTPException(status_code=409, detail="This invite has expired.")

    room = arena.rooms.get(row.code)
    if room is None or room.status != "waiting" or room.guest is not None:
        row.status = "expired"
        await session.commit()
        raise HTTPException(status_code=409, detail="That room is no longer open.")

    if user.id in arena.user_room:
        raise HTTPException(
            status_code=409, detail="Leave your current match before you join."
        )

    row.status = "accepted"
    row.responded_at = datetime.now(UTC)
    await session.commit()
    return RoomInviteAcceptOut(code=row.code)


@router.post("/invites/{invite_id}/decline", status_code=status.HTTP_204_NO_CONTENT)
async def decline_invite(
    invite_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    row = await session.get(RoomInvite, invite_id)
    if row is None or row.to_user_id != user.id:
        raise HTTPException(status_code=404, detail="Invite not found.")
    if row.status == "pending":
        row.status = "declined"
        row.responded_at = datetime.now(UTC)
        await session.commit()


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_invite(
    invite_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    row = await session.get(RoomInvite, invite_id)
    if row is None or row.from_user_id != user.id:
        raise HTTPException(status_code=404, detail="Invite not found.")
    if row.status == "pending":
        row.status = "cancelled"
        row.responded_at = datetime.now(UTC)
        await session.commit()
