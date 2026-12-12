from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import achievements as registry
from app.core.db import get_session
from app.core.deps import current_user
from app.models import User, UserAchievement
from app.schemas import AchievementListOut, AchievementOut
from app.services import ensure_achievement_rows, unlock_achievements

router = APIRouter(prefix="/api/achievements", tags=["achievements"])


@router.get("", response_model=AchievementListOut)
async def list_achievements(
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> AchievementListOut:
    # Sweep once per view so a finished match never leaves a reward unclaimed.
    await unlock_achievements(session, user)
    await session.commit()
    await session.refresh(user)
    await ensure_achievement_rows(session)
    await session.commit()

    rows = (
        await session.scalars(
            select(UserAchievement).where(UserAchievement.user_id == user.id)
        )
    ).all()
    unlocked_at = {row.achievement_id: row.unlocked_at for row in rows}

    items = [
        AchievementOut(
            id=definition.id,
            name=definition.name,
            description=definition.description,
            xp_reward=definition.xp_reward,
            icon=definition.icon,
            unlocked=definition.id in unlocked_at,
            unlocked_at=unlocked_at.get(definition.id),
        )
        for definition in registry.ACHIEVEMENTS
    ]
    return AchievementListOut(
        achievements=items,
        unlocked_count=len(unlocked_at),
        total_count=len(items),
    )
