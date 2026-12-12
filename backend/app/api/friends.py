"""Friendships, friend requests and blocks.

Rules enforced here:
- no self requests
- one pending request per direction, and none while friends or blocked
- accepting creates one friendship row (lower id first)
- blocking removes the friendship and every pending request
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import presence
from app.api.chat import unread_count
from app.core.db import get_session
from app.core.deps import current_user
from app.models import Block, FriendRequest, Friendship, RoomInvite, User
from app.realtime.inbox import inbox
from app.schemas import (
    FriendRequestOut,
    FriendRequestsOut,
    FriendSummaryOut,
    PersonListOut,
    PersonOut,
    person_out,
)
from app.social import block_sets as _block_sets
from app.social import friend_ids as _friend_ids
from app.social import pair as _pair

router = APIRouter(prefix="/api/friends", tags=["friends"])


async def _person(session: AsyncSession, user_id: int) -> User:
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Player not found.")
    return user


async def _username_lookup(session: AsyncSession, username: str) -> User:
    user = (
        await session.execute(select(User).where(User.username == username.strip()))
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail="Player not found.")
    return user


def _online(users) -> dict[int, bool]:
    ids = presence.online_ids()
    return {user.id: user.id in ids for user in users}


# --------------------------------------------------------------------- lists


@router.get("", response_model=PersonListOut)
async def list_friends(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> PersonListOut:
    ids = await _friend_ids(session, user.id)
    if not ids:
        return PersonListOut(people=[])
    users = (await session.scalars(select(User).where(User.id.in_(ids)))).all()
    online = _online(users)
    people = [person_out(u, "friend", online.get(u.id, False)) for u in users]
    people.sort(key=lambda p: (not p.online, p.display_name.lower()))
    return PersonListOut(people=people)


@router.get("/summary", response_model=FriendSummaryOut)
async def summary(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> FriendSummaryOut:
    friends = len(await _friend_ids(session, user.id))
    return FriendSummaryOut(
        friends=friends,
        incoming=await _count_pending(session, to_id=user.id),
        outgoing=await _count_pending(session, from_id=user.id),
        unread=await unread_count(session, user.id),
        invites=await _count_invites(session, user.id),
    )


async def _count_invites(session: AsyncSession, user_id: int) -> int:
    since = datetime.now(UTC) - timedelta(minutes=10)
    value = await session.scalar(
        select(func.count())
        .select_from(RoomInvite)
        .where(
            RoomInvite.to_user_id == user_id,
            RoomInvite.status == "pending",
            RoomInvite.created_at >= since,
        )
    )
    return int(value or 0)


async def _count_pending(
    session: AsyncSession, *, to_id: int | None = None, from_id: int | None = None
) -> int:
    conditions = [FriendRequest.status == "pending"]
    if to_id is not None:
        conditions.append(FriendRequest.to_user_id == to_id)
    if from_id is not None:
        conditions.append(FriendRequest.from_user_id == from_id)
    value = await session.scalar(select(func.count()).select_from(FriendRequest).where(*conditions))
    return int(value or 0)


@router.get("/requests", response_model=FriendRequestsOut)
async def requests(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> FriendRequestsOut:
    rows = (
        await session.scalars(
            select(FriendRequest).where(
                FriendRequest.status == "pending",
                or_(
                    FriendRequest.to_user_id == user.id,
                    FriendRequest.from_user_id == user.id,
                ),
            )
        )
    ).all()

    other_ids = {
        row.from_user_id if row.to_user_id == user.id else row.to_user_id for row in rows
    }
    users = (
        (await session.scalars(select(User).where(User.id.in_(other_ids)))).all()
        if other_ids
        else []
    )
    by_id = {u.id: u for u in users}
    online = _online(users)

    incoming: list[FriendRequestOut] = []
    outgoing: list[FriendRequestOut] = []
    for row in rows:
        other_id = row.from_user_id if row.to_user_id == user.id else row.to_user_id
        other = by_id.get(other_id)
        if other is None:
            continue
        direction = "incoming" if row.to_user_id == user.id else "outgoing"
        item = FriendRequestOut(
            id=row.id,
            direction=direction,
            person=person_out(
                other, "pending_in" if direction == "incoming" else "pending_out", online.get(other_id, False)
            ),
            created_at=row.created_at,
        )
        (incoming if direction == "incoming" else outgoing).append(item)
    return FriendRequestsOut(incoming=incoming, outgoing=outgoing)


# ------------------------------------------------------------------ requests


@router.post("/requests", response_model=FriendRequestOut, status_code=status.HTTP_201_CREATED)
async def send_request(
    payload: dict,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> FriendRequestOut:
    username = str(payload.get("username", "")).strip()
    if not username:
        raise HTTPException(status_code=422, detail="Enter a username.")
    target = await _username_lookup(session, username)
    if target.id == user.id:
        raise HTTPException(status_code=400, detail="You cannot add yourself.")

    by_me, of_me = await _block_sets(session, user.id)
    if target.id in by_me:
        raise HTTPException(status_code=400, detail="You blocked this player.")
    if target.id in of_me:
        raise HTTPException(status_code=403, detail="This player blocked requests.")

    if target.id in await _friend_ids(session, user.id):
        raise HTTPException(status_code=409, detail="You are already friends.")
    if target.id in await _friend_ids(session, target.id):
        raise HTTPException(status_code=409, detail="You are already friends.")

    # A pending request from the other side can be answered, not duplicated.
    reverse = (
        await session.execute(
            select(FriendRequest).where(
                FriendRequest.from_user_id == target.id,
                FriendRequest.to_user_id == user.id,
                FriendRequest.status == "pending",
            )
        )
    ).scalar_one_or_none()
    if reverse is not None:
        raise HTTPException(
            status_code=409,
            detail="This player already sent you a request. Accept it instead.",
        )

    existing = (
        await session.execute(
            select(FriendRequest).where(
                FriendRequest.from_user_id == user.id,
                FriendRequest.to_user_id == target.id,
            )
        )
    ).scalar_one_or_none()

    if existing is not None and existing.status == "pending":
        raise HTTPException(status_code=409, detail="Request already sent.")

    if existing is not None:
        existing.status = "pending"
        existing.created_at = datetime.now(UTC)
        existing.responded_at = None
        row = existing
    else:
        row = FriendRequest(from_user_id=user.id, to_user_id=target.id, status="pending")
        session.add(row)

    await session.commit()
    await session.refresh(row)

    inbox.push(
        target.id,
        {
            "type": "friend_request",
            "request": {
                "id": row.id,
                "created_at": row.created_at.isoformat(),
                "person": person_out(
                    user, "pending_in", presence.is_online(user.id)
                ).model_dump(mode="json"),
            },
        },
    )

    return FriendRequestOut(
        id=row.id,
        direction="outgoing",
        person=person_out(target, "pending_out", presence.is_online(target.id)),
        created_at=row.created_at,
    )


@router.post("/requests/{request_id}/accept", response_model=PersonOut)
async def accept_request(
    request_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> PersonOut:
    row = await session.get(FriendRequest, request_id)
    if row is None or row.to_user_id != user.id:
        raise HTTPException(status_code=404, detail="Request not found.")
    if row.status != "pending":
        raise HTTPException(status_code=400, detail="This request is no longer open.")

    by_me, of_me = await _block_sets(session, user.id)
    if row.from_user_id in by_me or row.from_user_id in of_me:
        raise HTTPException(status_code=403, detail="Unblock this player first.")

    low, high = _pair(user.id, row.from_user_id)
    already = (
        await session.execute(
            select(Friendship).where(
                Friendship.user_low_id == low, Friendship.user_high_id == high
            )
        )
    ).scalar_one_or_none()
    if already is None:
        session.add(Friendship(user_low_id=low, user_high_id=high))

    row.status = "accepted"
    row.responded_at = datetime.now(UTC)

    # Clear the mirror request, if both sides asked at the same time.
    await session.execute(
        delete(FriendRequest).where(
            FriendRequest.from_user_id == user.id,
            FriendRequest.to_user_id == row.from_user_id,
            FriendRequest.status == "pending",
        )
    )
    await session.commit()

    other = await _person(session, row.from_user_id)
    return person_out(other, "friend", presence.is_online(other.id))


@router.post("/requests/{request_id}/decline", status_code=status.HTTP_204_NO_CONTENT)
async def decline_request(
    request_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    row = await session.get(FriendRequest, request_id)
    if row is None or row.to_user_id != user.id:
        raise HTTPException(status_code=404, detail="Request not found.")
    if row.status != "pending":
        raise HTTPException(status_code=400, detail="This request is no longer open.")
    row.status = "declined"
    row.responded_at = datetime.now(UTC)
    await session.commit()


@router.delete("/requests/{request_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_request(
    request_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    row = await session.get(FriendRequest, request_id)
    if row is None or row.from_user_id != user.id:
        raise HTTPException(status_code=404, detail="Request not found.")
    await session.delete(row)
    await session.commit()


# ------------------------------------------------------------------ friends


@router.delete("/{username}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_friend(
    username: str,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    other = await _username_lookup(session, username)
    low, high = _pair(user.id, other.id)
    result = await session.execute(
        delete(Friendship).where(
            and_(Friendship.user_low_id == low, Friendship.user_high_id == high)
        )
    )
    if not result.rowcount:
        raise HTTPException(status_code=404, detail="You are not friends.")
    await session.commit()


# ------------------------------------------------------------------- blocks


@router.post("/block", response_model=PersonOut)
async def block_user(
    payload: dict,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> PersonOut:
    username = str(payload.get("username", "")).strip()
    target = await _username_lookup(session, username)
    if target.id == user.id:
        raise HTTPException(status_code=400, detail="You cannot block yourself.")

    existing = (
        await session.execute(
            select(Block).where(Block.blocker_id == user.id, Block.blocked_id == target.id)
        )
    ).scalar_one_or_none()
    if existing is None:
        session.add(Block(blocker_id=user.id, blocked_id=target.id))

    low, high = _pair(user.id, target.id)
    await session.execute(
        delete(Friendship).where(
            and_(Friendship.user_low_id == low, Friendship.user_high_id == high)
        )
    )
    await session.execute(
        delete(FriendRequest).where(
            or_(
                and_(
                    FriendRequest.from_user_id == user.id,
                    FriendRequest.to_user_id == target.id,
                ),
                and_(
                    FriendRequest.from_user_id == target.id,
                    FriendRequest.to_user_id == user.id,
                ),
            )
        )
    )
    await session.commit()
    return person_out(target, "blocked", presence.is_online(target.id))


@router.delete("/block/{username}", status_code=status.HTTP_204_NO_CONTENT)
async def unblock_user(
    username: str,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> None:
    target = await _username_lookup(session, username)
    result = await session.execute(
        delete(Block).where(Block.blocker_id == user.id, Block.blocked_id == target.id)
    )
    if not result.rowcount:
        raise HTTPException(status_code=404, detail="This player is not blocked.")
    await session.commit()
