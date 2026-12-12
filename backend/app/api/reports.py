"""Player reports.

Anyone signed in can report another player. Reports are stored for review; the
reported player is never told. Limits:
- no self reports
- three reports per reporter per day
- details up to 500 characters
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.deps import current_user, require_admin
from app.models import Report, User
from app.schemas import (
    ReportAdminOut,
    ReportIn,
    ReportOut,
    ReportPlayerOut,
    ReportStatusIn,
)

router = APIRouter(prefix="/api/reports", tags=["reports"])

DAILY_LIMIT = 3
REVIEW_STATUSES = {"open", "reviewed", "actioned", "dismissed"}
ADMIN_PAGE_SIZE = 100


@router.post("", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
async def create_report(
    payload: ReportIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ReportOut:
    target = (
        await session.execute(
            select(User).where(User.username == payload.username.strip())
        )
    ).scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=404, detail="Player not found.")
    if target.id == user.id:
        raise HTTPException(status_code=400, detail="You cannot report yourself.")

    since = datetime.now(UTC) - timedelta(hours=24)
    recent = await session.scalar(
        select(func.count())
        .select_from(Report)
        .where(Report.reporter_id == user.id, Report.created_at >= since)
    )
    if int(recent or 0) >= DAILY_LIMIT:
        raise HTTPException(
            status_code=429,
            detail="You sent several reports today. Try again tomorrow.",
            headers={"Retry-After": "3600"},
        )

    row = Report(
        reporter_id=user.id,
        target_id=target.id,
        reason=payload.reason,
        details=(payload.details or "").strip()[:500] or None,
    )
    session.add(row)
    await session.commit()
    await session.refresh(row)
    return ReportOut(
        id=row.id,
        reason=row.reason,
        status=row.status,
        created_at=row.created_at,
    )


@router.get("", response_model=list[ReportAdminOut])
async def list_reports(
    state: str = Query(default="open"),
    _: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> list[ReportAdminOut]:
    """The moderation queue. Newest first, at most 100 rows."""
    wanted = state.strip().lower()
    if wanted != "all" and wanted not in REVIEW_STATUSES:
        raise HTTPException(
            status_code=422,
            detail="Use open, reviewed, actioned, dismissed or all.",
        )

    stmt = select(Report).order_by(Report.id.desc()).limit(ADMIN_PAGE_SIZE)
    if wanted != "all":
        stmt = stmt.where(Report.status == wanted)
    rows = (await session.scalars(stmt)).all()

    people_ids = {row.reporter_id for row in rows} | {row.target_id for row in rows}
    people: dict[int, User] = {}
    if people_ids:
        found = (
            await session.scalars(select(User).where(User.id.in_(people_ids)))
        ).all()
        people = {person.id: person for person in found}

    def brief(user_id: int) -> ReportPlayerOut:
        person = people.get(user_id)
        if person is None:
            return ReportPlayerOut(username="deleted", display_name="Deleted player")
        return ReportPlayerOut(username=person.username, display_name=person.display_name)

    return [
        ReportAdminOut(
            id=row.id,
            reason=row.reason,
            details=row.details,
            status=row.status,
            created_at=row.created_at,
            reporter=brief(row.reporter_id),
            target=brief(row.target_id),
            target_banned=bool(
                people.get(row.target_id) is not None
                and people[row.target_id].is_banned
            ),
        )
        for row in rows
    ]


@router.patch("/{report_id}", response_model=ReportOut)
async def review_report(
    report_id: int,
    payload: ReportStatusIn,
    _: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> ReportOut:
    row = await session.get(Report, report_id)
    if row is None:
        raise HTTPException(status_code=404, detail="No report with that id.")
    row.status = payload.status
    await session.commit()
    await session.refresh(row)
    return ReportOut(id=row.id, reason=row.reason, status=row.status, created_at=row.created_at)


async def _set_ban(
    report_id: int, banned: bool, session: AsyncSession
) -> ReportOut:
    row = await session.get(Report, report_id)
    if row is None:
        raise HTTPException(status_code=404, detail="No report with that id.")
    target = await session.get(User, row.target_id)
    if target is None:
        raise HTTPException(status_code=404, detail="The reported player is gone.")
    target.is_banned = banned
    row.status = "actioned" if banned else "reviewed"
    await session.commit()
    await session.refresh(row)
    return ReportOut(id=row.id, reason=row.reason, status=row.status, created_at=row.created_at)


@router.post("/{report_id}/ban", response_model=ReportOut)
async def ban_reported_player(
    report_id: int,
    _: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> ReportOut:
    """Ban the reported player. Their tokens and sockets stop working at once."""
    return await _set_ban(report_id, True, session)


@router.post("/{report_id}/unban", response_model=ReportOut)
async def unban_reported_player(
    report_id: int,
    _: User = Depends(require_admin),
    session: AsyncSession = Depends(get_session),
) -> ReportOut:
    return await _set_ban(report_id, False, session)


@router.get("/mine", response_model=list[ReportOut])
async def my_reports(
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> list[ReportOut]:
    rows = (
        await session.scalars(
            select(Report)
            .where(Report.reporter_id == user.id)
            .order_by(Report.id.desc())
            .limit(20)
        )
    ).all()
    return [
        ReportOut(id=row.id, reason=row.reason, status=row.status, created_at=row.created_at)
        for row in rows
    ]
