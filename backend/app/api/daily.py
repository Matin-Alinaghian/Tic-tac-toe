"""Daily puzzle: one generated position per UTC day, verified on the server."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.deps import current_user
from app.daily import generate_puzzle, verify_solution
from app.models import DailyChallenge, DailySolve, User
from app.schemas import DailyPuzzleOut, DailySolveIn, DailySolveOut, level_from_xp
from app.services import unlock_achievements

router = APIRouter(prefix="/api/daily", tags=["daily"])


def today() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


async def _challenge(session: AsyncSession, day: str) -> DailyChallenge:
    """Today's puzzle, created on first request. Safe when two requests race."""
    result = await session.execute(select(DailyChallenge).where(DailyChallenge.day == day))
    row = result.scalar_one_or_none()
    if row is not None:
        return row

    base = int(day.replace("-", ""))
    puzzle = None
    for offset in range(60):
        puzzle = generate_puzzle(base + offset)
        if puzzle is not None:
            break
    if puzzle is None:
        raise HTTPException(status_code=503, detail="The puzzle could not be built. Try later.")

    row = DailyChallenge(
        day=day,
        board=puzzle["board"],
        turn=puzzle["turn"],
        win_in=puzzle["win_in"],
        xp_reward=puzzle["xp_reward"],
    )
    session.add(row)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        result = await session.execute(select(DailyChallenge).where(DailyChallenge.day == day))
        row = result.scalar_one()
    else:
        await session.refresh(row)
    return row


async def _solve_row(session: AsyncSession, user_id: int, challenge_id: int) -> DailySolve | None:
    result = await session.execute(
        select(DailySolve).where(
            DailySolve.user_id == user_id, DailySolve.challenge_id == challenge_id
        )
    )
    return result.scalar_one_or_none()


@router.get("", response_model=DailyPuzzleOut)
async def get_daily(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> DailyPuzzleOut:
    challenge = await _challenge(session, today())
    solve = await _solve_row(session, user.id, challenge.id)
    return DailyPuzzleOut(
        day=challenge.day,
        board=challenge.board,
        turn=challenge.turn,
        win_in=challenge.win_in,
        xp_reward=challenge.xp_reward,
        solved=solve is not None,
        solved_at=solve.created_at if solve is not None else None,
    )


@router.post("/solve", response_model=DailySolveOut)
async def solve(
    payload: DailySolveIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> DailySolveOut:
    challenge = await _challenge(session, today())

    if await _solve_row(session, user.id, challenge.id) is not None:
        raise HTTPException(status_code=409, detail="You already solved today's puzzle.")

    error = verify_solution(challenge.board, challenge.win_in, payload.moves)
    if error is not None:
        raise HTTPException(status_code=422, detail=error)

    session.add(
        DailySolve(
            user_id=user.id,
            challenge_id=challenge.id,
            xp_awarded=challenge.xp_reward,
            created_at=datetime.now(UTC),
        )
    )
    user.xp += challenge.xp_reward
    await session.flush()
    unlocked = await unlock_achievements(session, user)
    await session.commit()
    await session.refresh(user)

    return DailySolveOut(
        xp_awarded=challenge.xp_reward,
        xp_total=user.xp,
        level=level_from_xp(user.xp),
        unlocked=unlocked,
    )
