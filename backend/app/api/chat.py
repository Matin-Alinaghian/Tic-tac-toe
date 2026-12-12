"""Direct messages between friends.

Access rules:
- only friends can read or write a thread
- a blocked pair cannot message
- 20 messages per minute per sender
- bodies are plain text, 1–500 characters, stored verbatim and rendered as text
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app import presence
from app.core.db import get_session
from app.core.deps import current_user
from app.models import Message, User
from app.realtime.inbox import inbox
from app.schemas import ChatHistoryOut, MessageOut, ThreadOut, ThreadsOut, person_out
from app.social import are_friends, block_sets

router = APIRouter(prefix="/api/chat", tags=["chat"])

MAX_BODY = 500
RATE_LIMIT = 20
RATE_WINDOW = 60


async def unread_count(session: AsyncSession, user_id: int) -> int:
    value = await session.scalar(
        select(func.count())
        .select_from(Message)
        .where(Message.recipient_id == user_id, Message.read_at.is_(None))
    )
    return int(value or 0)


async def _lookup(session: AsyncSession, username: str) -> User:
    user = (
        await session.execute(select(User).where(User.username == username.strip()))
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="Player not found.")
    return user


def _to_out(row: Message, me_id: int) -> MessageOut:
    return MessageOut(
        id=row.id,
        body=row.body,
        from_me=row.sender_id == me_id,
        created_at=row.created_at,
        read_at=row.read_at,
    )


async def _guard(session: AsyncSession, me: User, other: User) -> None:
    if other.id == me.id:
        raise HTTPException(status_code=400, detail="You cannot message yourself.")
    by_me, of_me = await block_sets(session, me.id)
    if other.id in by_me:
        raise HTTPException(status_code=403, detail="You blocked this player.")
    if other.id in of_me:
        raise HTTPException(status_code=403, detail="This player blocked you.")
    if not await are_friends(session, me.id, other.id):
        raise HTTPException(status_code=403, detail="You can only message friends.")


@router.get("/threads", response_model=ThreadsOut)
async def threads(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> ThreadsOut:
    """Conversations ordered by the newest message."""
    rows = (
        await session.scalars(
            select(Message)
            .where(or_(Message.sender_id == user.id, Message.recipient_id == user.id))
            .order_by(Message.id.desc())
            .limit(500)
        )
    ).all()

    last_by_partner: dict[int, Message] = {}
    for row in rows:
        partner = row.recipient_id if row.sender_id == user.id else row.sender_id
        last_by_partner.setdefault(partner, row)

    if not last_by_partner:
        return ThreadsOut(threads=[])

    unread_rows = (
        await session.execute(
            select(Message.sender_id, func.count())
            .where(Message.recipient_id == user.id, Message.read_at.is_(None))
            .group_by(Message.sender_id)
        )
    ).all()
    unread = {sender: int(count) for sender, count in unread_rows}

    users = (
        await session.scalars(select(User).where(User.id.in_(last_by_partner.keys())))
    ).all()
    by_id = {u.id: u for u in users}
    online = presence.online_ids()

    items: list[ThreadOut] = []
    for partner_id, last in last_by_partner.items():
        partner = by_id.get(partner_id)
        if partner is None:
            continue
        items.append(
            ThreadOut(
                person=person_out(partner, "friend", partner_id in online),
                last_body=last.body,
                last_at=last.created_at,
                unread=unread.get(partner_id, 0),
            )
        )
    items.sort(key=lambda item: item.last_at, reverse=True)
    return ThreadsOut(threads=items)


@router.get("/{username}", response_model=ChatHistoryOut)
async def history(
    username: str,
    limit: int = Query(default=50, ge=1, le=200),
    before_id: int | None = Query(default=None, ge=1),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ChatHistoryOut:
    other = await _lookup(session, username)
    await _guard(session, user, other)

    conditions = [
        or_(
            (Message.sender_id == user.id) & (Message.recipient_id == other.id),
            (Message.sender_id == other.id) & (Message.recipient_id == user.id),
        )
    ]
    if before_id is not None:
        conditions.append(Message.id < before_id)

    rows = (
        await session.scalars(
            select(Message).where(*conditions).order_by(Message.id.desc()).limit(limit)
        )
    ).all()
    messages = [_to_out(row, user.id) for row in reversed(rows)]
    return ChatHistoryOut(
        person=person_out(other, "friend", presence.is_online(other.id)),
        messages=messages,
        can_reply=True,
    )


@router.post("/{username}", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def send(
    username: str,
    payload: dict,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> MessageOut:
    body = str(payload.get("body", "")).strip()
    if not body:
        raise HTTPException(status_code=422, detail="Write a message first.")
    if len(body) > MAX_BODY:
        raise HTTPException(status_code=422, detail=f"Keep messages under {MAX_BODY} characters.")

    other = await _lookup(session, username)
    await _guard(session, user, other)

    since = datetime.now(UTC) - timedelta(seconds=RATE_WINDOW)
    recent = await session.scalar(
        select(func.count())
        .select_from(Message)
        .where(Message.sender_id == user.id, Message.created_at >= since)
    )
    if (recent or 0) >= RATE_LIMIT:
        raise HTTPException(
            status_code=429,
            detail="You are sending messages too fast. Wait a minute.",
            headers={"Retry-After": "30"},
        )

    row = Message(sender_id=user.id, recipient_id=other.id, body=body)
    session.add(row)
    await session.commit()
    await session.refresh(row)

    inbox.push(
        other.id,
        {
            "type": "message",
            "message": {
                "id": row.id,
                "body": row.body,
                "created_at": row.created_at.isoformat(),
                "from": {"username": user.username, "display_name": user.display_name},
            },
        },
    )
    return _to_out(row, user.id)


@router.post("/{username}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_read(
    username: str,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    other = await _lookup(session, username)
    await session.execute(
        update(Message)
        .where(
            Message.sender_id == other.id,
            Message.recipient_id == user.id,
            Message.read_at.is_(None),
        )
        .values(read_at=datetime.now(UTC))
    )
    await session.commit()


__all__ = ["router", "unread_count"]
