from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.models import Game, User
from app.schemas import LeaderboardEntry, level_from_xp

router = APIRouter(prefix="/api/leaderboard", tags=["leaderboard"])

Period = Literal["all", "weekly", "monthly"]


@router.get("", response_model=list[LeaderboardEntry])
async def leaderboard(
    period: Period = Query(default="all"),
    limit: int = Query(default=20, ge=1, le=100),
    session: AsyncSession = Depends(get_session),
) -> list[LeaderboardEntry]:
    if period == "all":
        stmt = (
            select(User)
            .where(User.is_guest.is_(False), User.is_active.is_(True))
            .order_by(User.rating.desc(), User.wins.desc(), User.id.asc())
            .limit(limit)
        )
        users = (await session.scalars(stmt)).all()
        return [
            LeaderboardEntry(
                rank=index + 1,
                username=u.username,
                display_name=u.display_name,
                rating=u.rating,
                level=level_from_xp(u.xp),
                wins=u.wins,
                losses=u.losses,
                draws=u.draws,
                points=u.rating,
            )
            for index, u in enumerate(users)
        ]

    window = 7 if period == "weekly" else 30
    since = datetime.now(UTC) - timedelta(days=window)
    games = (
        await session.scalars(
            select(Game).where(Game.mode == "online", Game.finished_at >= since)
        )
    ).all()

    tally: dict[int, dict[str, int]] = {}
    for game in games:
        for player_id in (game.player_x_id, game.player_o_id):
            if player_id is None:
                continue
            row = tally.setdefault(player_id, {"wins": 0, "losses": 0, "draws": 0})
            if game.is_draw:
                row["draws"] += 1
            elif game.winner_id == player_id:
                row["wins"] += 1
            else:
                row["losses"] += 1

    if not tally:
        return []

    users = (
        await session.scalars(
            select(User).where(User.id.in_(tally.keys()), User.is_guest.is_(False))
        )
    ).all()

    entries = []
    for user in users:
        row = tally[user.id]
        points = row["wins"] * 3 + row["draws"]
        if points == 0:
            continue
        entries.append(
            (points, user.rating, user, row),
        )
    entries.sort(key=lambda item: (-item[0], -item[1], item[2].id))

    return [
        LeaderboardEntry(
            rank=index + 1,
            username=user.username,
            display_name=user.display_name,
            rating=user.rating,
            level=level_from_xp(user.xp),
            wins=row["wins"],
            losses=row["losses"],
            draws=row["draws"],
            points=points,
        )
        for index, (points, _rating, user, row) in enumerate(entries[:limit])
    ]
