from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.deps import current_user
from app.models import Game, GameMove, User
from app.schemas import (
    GameResultIn,
    GameResultOut,
    ReplayMoveOut,
    ReplayOut,
    ReplaySeatOut,
    level_from_xp,
)
from app.services import apply_outcome, unlock_achievements

router = APIRouter(prefix="/api/games", tags=["games"])

DAILY_REWARD_LIMIT = 120


@router.get("/{game_id}/replay", response_model=ReplayOut)
async def replay(
    game_id: int,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ReplayOut:
    """Move list and seats of a finished online match, for its two players only."""
    game = await session.get(Game, game_id)
    if game is None or user.id not in (game.player_x_id, game.player_o_id):
        raise HTTPException(status_code=404, detail="Match not found.")
    if game.mode != "online":
        raise HTTPException(
            status_code=409, detail="Replays are only kept for online matches."
        )

    rows = (
        await session.scalars(
            select(GameMove).where(GameMove.game_id == game.id).order_by(GameMove.move_no)
        )
    ).all()
    if not rows:
        raise HTTPException(status_code=409, detail="This match has no recorded moves.")

    x_user = await session.get(User, game.player_x_id) if game.player_x_id else None
    o_user = await session.get(User, game.player_o_id) if game.player_o_id else None

    if game.is_draw:
        status = "draw"
        winner = None
    else:
        status = "won"
        winner = (
            "X" if game.winner_id is not None and game.winner_id == game.player_x_id
            else "O" if game.winner_id is not None and game.winner_id == game.player_o_id
            else None
        )

    you = (
        "X" if user.id == game.player_x_id
        else "O" if user.id == game.player_o_id
        else None
    )

    return ReplayOut(
        id=game.id,
        board_type=game.board_type,
        room_code=game.room_code,
        finished_at=game.finished_at,
        starter=rows[0].mark,
        you=you,
        x=ReplaySeatOut(username=x_user.username, display_name=x_user.display_name)
        if x_user
        else None,
        o=ReplaySeatOut(username=o_user.username, display_name=o_user.display_name)
        if o_user
        else None,
        moves=[
            ReplayMoveOut(
                mark=row.mark,
                index=None if row.board_index is not None else row.cell_index,
                board=row.board_index,
                cell=row.cell_index,
            )
            for row in rows
        ],
        status=status,
        winner=winner,
    )


@router.post("/result", response_model=GameResultOut)
async def report_result(
    payload: GameResultIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> GameResultOut:
    """Record an offline or AI match. XP is awarded here, never by the client."""
    since = datetime.now(UTC) - timedelta(days=1)
    recent = await session.scalar(
        select(func.count())
        .select_from(Game)
        .where(Game.finished_at >= since, Game.player_x_id == user.id, Game.mode != "online")
    )
    capped = (recent or 0) >= DAILY_REWARD_LIMIT

    game = Game(
        mode=payload.mode,
        board_type=payload.board_type,
        difficulty=payload.difficulty,
        player_x_id=user.id,
        player_o_id=None,
        winner_id=user.id if payload.result == "win" else None,
        is_draw=payload.result == "draw",
        move_count=payload.move_count,
        finished_at=datetime.now(UTC),
    )

    xp_awarded = 0
    if not capped:
        xp_awarded = apply_outcome(user, payload.result, mode=payload.mode)
        if (
            payload.result == "win"
            and payload.mode == "ai"
            and payload.difficulty in ("hard", "expert")
        ):
            user.ai_hard_wins += 1
    game.xp_awarded = xp_awarded

    unlocked = await unlock_achievements(session, user)
    session.add(game)
    await session.commit()
    await session.refresh(user)

    return GameResultOut(
        xp_awarded=xp_awarded,
        xp_total=user.xp,
        level=level_from_xp(user.xp),
        unlocked=unlocked,
    )
