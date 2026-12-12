"""Cosmetic store.

XP is progress, not currency: a purchase adds to `xp_spent` through `paid` rows
and never lowers the level. The spendable balance is `xp - price of paid items`.

On the first store request, looks the user already wears are granted for free, so
nobody loses a skin they had before the store existed.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import store as catalog
from app.core.db import get_session
from app.core.deps import current_user
from app.models import User, UserItem
from app.schemas import StoreItemOut, StoreOut

router = APIRouter(prefix="/api/store", tags=["store"])


async def owned_items(session: AsyncSession, user_id: int) -> dict[tuple[str, str], UserItem]:
    rows = (
        await session.scalars(select(UserItem).where(UserItem.user_id == user_id))
    ).all()
    return {(row.kind, row.item_id): row for row in rows}


def xp_available(user: User, owned: dict[tuple[str, str], UserItem]) -> int:
    spent = 0
    for (kind, item_id), row in owned.items():
        if not row.paid:
            continue
        item = catalog.get(kind, item_id)
        if item is not None:
            spent += item.price
    return max(0, user.xp - spent)


async def grant_current_look(
    session: AsyncSession, user: User, owned: dict[tuple[str, str], UserItem]
) -> None:
    """Give the wearer their current theme and piece sets, once, for free."""
    current = [
        ("theme", user.theme),
        ("piece", user.piece_set),
        ("piece", user.opponent_piece_set),
    ]
    added = False
    for kind, item_id in current:
        key = (kind, item_id)
        if key in owned or catalog.get(kind, item_id) is None:
            continue
        session.add(UserItem(user_id=user.id, kind=kind, item_id=item_id, paid=False))
        owned[key] = UserItem(user_id=user.id, kind=kind, item_id=item_id, paid=False)
        added = True
    if added:
        await session.commit()


def _equipped(user: User, item: catalog.CatalogItem) -> bool:
    if item.kind == "theme":
        return user.theme == item.id
    return item.id in (user.piece_set, user.opponent_piece_set)


def _build_out(
    user: User, owned: dict[tuple[str, str], UserItem]
) -> StoreOut:
    items = [
        StoreItemOut(
            kind=item.kind,
            id=item.id,
            name=item.name,
            hint=item.hint,
            price=item.price,
            owned=item.price == 0 or (item.kind, item.id) in owned,
            equipped=_equipped(user, item),
        )
        for item in catalog.items()
    ]
    return StoreOut(xp=user.xp, xp_available=xp_available(user, owned), items=items)


@router.get("", response_model=StoreOut)
async def list_items(
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> StoreOut:
    owned = await owned_items(session, user.id)
    await grant_current_look(session, user, owned)
    return _build_out(user, owned)


@router.post("/{kind}/{item_id}/unlock", response_model=StoreOut)
async def unlock(
    kind: str,
    item_id: str,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> StoreOut:
    if kind not in ("theme", "piece"):
        raise HTTPException(status_code=404, detail="Unknown item type.")
    item = catalog.get(kind, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Unknown item.")
    if item.price == 0:
        raise HTTPException(status_code=400, detail="This item is already yours.")

    owned = await owned_items(session, user.id)
    await grant_current_look(session, user, owned)
    if (kind, item_id) in owned:
        raise HTTPException(status_code=409, detail="You already own this look.")

    if xp_available(user, owned) < item.price:
        raise HTTPException(
            status_code=400,
            detail=f"You need {item.price} XP for this look. Play matches to earn more.",
        )

    row = UserItem(user_id=user.id, kind=kind, item_id=item_id, paid=True)
    session.add(row)
    await session.commit()
    owned[(kind, item_id)] = row
    return _build_out(user, owned)


@router.post("/{kind}/{item_id}/equip", response_model=StoreOut)
async def equip(
    kind: str,
    item_id: str,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> StoreOut:
    if kind not in ("theme", "piece"):
        raise HTTPException(status_code=404, detail="Unknown item type.")
    item = catalog.get(kind, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Unknown item.")
    owned = await owned_items(session, user.id)
    if item.price > 0 and (kind, item_id) not in owned:
        raise HTTPException(
            status_code=403, detail="Unlock this look in the store first."
        )

    if kind == "theme":
        user.theme = item.id
    else:
        user.piece_set = item.id
    await session.commit()
    await session.refresh(user)
    return _build_out(user, owned)


__all__ = ["router", "owned_items", "xp_available", "status"]
