"""Progression rules: Elo, XP, and achievement unlocking. All server side."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import achievements
from app.core.config import settings
from app.models import Achievement, User, UserAchievement


def expected_score(rating_a: int, rating_b: int) -> float:
    return 1 / (1 + 10 ** ((rating_b - rating_a) / 400))


def elo_delta(rating: int, opponent_rating: int, score: float, k: int | None = None) -> int:
    k = k or settings.elo_k
    return round(k * (score - expected_score(rating, opponent_rating)))


def xp_for(outcome: str, mode: str) -> int:
    base = {"win": settings.xp_win, "draw": settings.xp_draw, "loss": settings.xp_loss}[outcome]
    return base + (15 if mode == "online" else 0)


def apply_outcome(user: User, outcome: str, rating_delta: int = 0, mode: str = "local") -> int:
    """Update counters and return the XP awarded."""
    if outcome == "win":
        user.wins += 1
        user.streak += 1
        user.best_streak = max(user.best_streak, user.streak)
        if mode == "online":
            user.online_games += 1
    elif outcome == "loss":
        user.losses += 1
        user.streak = 0
        if mode == "online":
            user.online_games += 1
    else:
        user.draws += 1
        if mode == "online":
            user.online_games += 1

    user.rating = max(100, user.rating + rating_delta)
    gained = xp_for(outcome, mode)
    user.xp += gained
    return gained


async def ensure_achievement_rows(session: AsyncSession) -> None:
    existing = {
        row for row in (await session.scalars(select(Achievement.id))).all()
    }
    missing = [a for a in achievements.ACHIEVEMENTS if a.id not in existing]
    for definition in missing:
        session.add(
            Achievement(
                id=definition.id,
                name=definition.name,
                description=definition.description,
                xp_reward=definition.xp_reward,
            )
        )
    if missing:
        await session.flush()


async def unlock_achievements(session: AsyncSession, user: User) -> list[str]:
    """Give the user every achievement they now qualify for. Returns new ids."""
    await ensure_achievement_rows(session)

    owned = set(
        (
            await session.scalars(
                select(UserAchievement.achievement_id).where(UserAchievement.user_id == user.id)
            )
        ).all()
    )

    newly: list[str] = []
    for definition in achievements.evaluate(user):
        if definition.id in owned:
            continue
        session.add(
            UserAchievement(
                user_id=user.id,
                achievement_id=definition.id,
                unlocked_at=datetime.now(UTC),
            )
        )
        user.xp += definition.xp_reward
        newly.append(definition.id)

    if newly:
        await session.flush()
    return newly
