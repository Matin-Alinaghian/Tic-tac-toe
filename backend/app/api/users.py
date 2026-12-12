from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import presence
from app import store as catalog
from app.api.store import grant_current_look, owned_items
from app.core.db import get_session
from app.core.deps import current_user
from app.models import Block, FriendRequest, Friendship, Game, User
from app.schemas import (
    GameHistoryItem,
    PersonListOut,
    SettingsIn,
    UserPrivate,
    UserPublic,
    person_out,
    to_private,
    to_public,
)

router = APIRouter(prefix="/api/users", tags=["users"])


@router.patch("/me/settings", response_model=UserPrivate)
async def update_settings(
    payload: SettingsIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> UserPrivate:
    if payload.display_name is not None:
        name = payload.display_name.strip()
        if len(name) < 2:
            raise HTTPException(status_code=422, detail="Display name is too short.")
        user.display_name = name[:32]
    owned: dict | None = None
    if payload.theme or payload.piece_set or payload.opponent_piece_set:
        owned = await owned_items(session, user.id)
        await grant_current_look(session, user, owned)

    if payload.theme:
        item = catalog.get("theme", payload.theme)
        if item is None:
            raise HTTPException(status_code=422, detail="Unknown theme.")
        if item.price > 0 and ("theme", item.id) not in (owned or {}):
            raise HTTPException(
                status_code=403, detail="Unlock this theme in the store first."
            )
        user.theme = item.id
    if payload.piece_set:
        item = catalog.get("piece", payload.piece_set)
        if item is None:
            raise HTTPException(status_code=422, detail="Unknown piece set.")
        if item.price > 0 and ("piece", item.id) not in (owned or {}):
            raise HTTPException(
                status_code=403, detail="Unlock this piece set in the store first."
            )
        user.piece_set = item.id
    if payload.opponent_piece_set:
        item = catalog.get("piece", payload.opponent_piece_set)
        if item is None:
            raise HTTPException(status_code=422, detail="Unknown piece set.")
        if item.price > 0 and ("piece", item.id) not in (owned or {}):
            raise HTTPException(
                status_code=403, detail="Unlock this piece set in the store first."
            )
        user.opponent_piece_set = item.id
    if payload.extra_settings is not None:
        # Whitelisted scalar keys only: no nested blobs, no huge payloads.
        safe = {
            k: v
            for k, v in payload.extra_settings.items()
            if isinstance(k, str) and isinstance(v, (str, int, float, bool)) and len(str(v)) <= 64
        }
        user.extra_settings = safe

    await session.commit()
    await session.refresh(user)
    return to_private(user)


@router.get("/me/history", response_model=list[GameHistoryItem])
async def history(
    limit: int = Query(default=30, ge=1, le=100),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> list[GameHistoryItem]:
    stmt = (
        select(Game)
        .where(or_(Game.player_x_id == user.id, Game.player_o_id == user.id))
        .order_by(Game.finished_at.desc())
        .limit(limit)
    )
    games = (await session.scalars(stmt)).all()

    items: list[GameHistoryItem] = []
    for game in games:
        if game.is_draw:
            outcome = "draw"
        elif game.winner_id == user.id:
            outcome = "win"
        else:
            outcome = "loss"

        opponent = "AI" if game.mode == "ai" else "Local player"
        rival_id = game.player_o_id if game.player_x_id == user.id else game.player_x_id
        if rival_id and game.mode == "online":
            rival = await session.get(User, rival_id)
            opponent = rival.display_name if rival else "Player"

        items.append(
            GameHistoryItem(
                id=game.id,
                mode=game.mode,
                board_type=game.board_type,
                difficulty=game.difficulty,
                outcome=outcome,
                opponent=opponent,
                move_count=game.move_count,
                xp=game.xp_awarded,
                rating_delta=game.rating_delta,
                finished_at=game.finished_at,
            )
        )
    return items


@router.get("/search", response_model=PersonListOut)
async def search_players(
    q: str = Query(min_length=2, max_length=32),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> PersonListOut:
    """Find registered players by username or display name."""
    term = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    pattern = f"%{term}%"
    rows = (
        await session.scalars(
            select(User)
            .where(
                User.is_active.is_(True),
                User.is_guest.is_(False),
                User.id != user.id,
                or_(
                    User.username.ilike(pattern, escape="\\"),
                    User.display_name.ilike(pattern, escape="\\"),
                ),
            )
            .order_by(User.username.asc())
            .limit(10)
        )
    ).all()
    if not rows:
        return PersonListOut(people=[])

    ids = [row.id for row in rows]
    friends = set(
        (
            await session.scalars(
                select(Friendship).where(
                    or_(
                        and_(Friendship.user_low_id == user.id, Friendship.user_high_id.in_(ids)),
                        and_(Friendship.user_high_id == user.id, Friendship.user_low_id.in_(ids)),
                    )
                )
            )
        ).all()
    )
    friend_ids = {row.user_high_id if row.user_low_id == user.id else row.user_low_id for row in friends}

    pending = (
        await session.scalars(
            select(FriendRequest).where(
                FriendRequest.status == "pending",
                or_(
                    and_(FriendRequest.from_user_id == user.id, FriendRequest.to_user_id.in_(ids)),
                    and_(FriendRequest.to_user_id == user.id, FriendRequest.from_user_id.in_(ids)),
                ),
            )
        )
    ).all()
    outgoing = {row.to_user_id for row in pending if row.from_user_id == user.id}
    incoming = {row.from_user_id for row in pending if row.to_user_id == user.id}

    blocked = set(
        (
            await session.scalars(
                select(Block.blocked_id).where(
                    Block.blocker_id == user.id, Block.blocked_id.in_(ids)
                )
            )
        ).all()
    )
    online = presence.online_ids()

    people = []
    for row in rows:
        if row.id in blocked:
            relation = "blocked"
        elif row.id in friend_ids:
            relation = "friend"
        elif row.id in outgoing:
            relation = "pending_out"
        elif row.id in incoming:
            relation = "pending_in"
        else:
            relation = "none"
        people.append(person_out(row, relation, row.id in online))
    return PersonListOut(people=people)


@router.get("/{username}", response_model=UserPublic)
async def profile(username: str, session: AsyncSession = Depends(get_session)) -> UserPublic:
    user = (
        await session.execute(select(User).where(User.username == username))
    ).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(status_code=404, detail="Player not found.")
    return to_public(user)
