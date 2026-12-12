"""Shared social queries used by the friends and chat routers."""

from __future__ import annotations

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Block, Friendship


def pair(a: int, b: int) -> tuple[int, int]:
    """Friendships store the lower user id first."""
    return (a, b) if a < b else (b, a)


async def friend_ids(session: AsyncSession, user_id: int) -> set[int]:
    rows = (
        await session.scalars(
            select(Friendship).where(
                or_(Friendship.user_low_id == user_id, Friendship.user_high_id == user_id)
            )
        )
    ).all()
    return {row.user_high_id if row.user_low_id == user_id else row.user_low_id for row in rows}


async def are_friends(session: AsyncSession, a: int, b: int) -> bool:
    return b in await friend_ids(session, a)


async def block_sets(session: AsyncSession, user_id: int) -> tuple[set[int], set[int]]:
    """(ids I blocked, ids that blocked me)."""
    by_me = set(
        (await session.scalars(select(Block.blocked_id).where(Block.blocker_id == user_id))).all()
    )
    of_me = set(
        (await session.scalars(select(Block.blocker_id).where(Block.blocked_id == user_id))).all()
    )
    return by_me, of_me
