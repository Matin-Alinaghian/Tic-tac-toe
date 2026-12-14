from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.deps import current_user, find_user
from app.core.security import (
    create_access_token,
    hash_password,
    password_problem,
    verify_password,
)
from app.models import User
from app.schemas import (
    ConvertIn,
    GuestIn,
    LoginIn,
    RegisterIn,
    TokenOut,
    UserPrivate,
    to_private,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


async def _username_taken(session: AsyncSession, username: str) -> bool:
    stmt = select(func.count()).select_from(User).where(func.lower(User.username) == username.lower())
    return bool((await session.scalar(stmt)) or 0)


async def _email_taken(session: AsyncSession, email: str) -> bool:
    stmt = select(User).where(User.email == email)
    return (await session.execute(stmt)).scalar_one_or_none() is not None


def _token_for(user: User) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(str(user.id), {"g": user.is_guest}),
        user=to_private(user),
    )


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    problem = password_problem(payload.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    if await _username_taken(session, payload.username):
        raise HTTPException(status_code=409, detail="That username is already taken.")
    if payload.email and await _email_taken(session, payload.email):
        raise HTTPException(status_code=409, detail="That email is already registered.")

    user = User(
        username=payload.username,
        display_name=(payload.display_name or payload.username).strip()[:32],
        email=payload.email,
        password_hash=hash_password(payload.password),
        is_guest=False,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return _token_for(user)


@router.post("/login", response_model=TokenOut)
async def login(payload: LoginIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    user = await find_user(session, payload.identifier)
    if user is None or user.is_guest or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Wrong username or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled.")
    if user.is_banned:
        raise HTTPException(status_code=403, detail="This account is banned.")
    return _token_for(user)


@router.post("/guest", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def guest(payload: GuestIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    """Guests get a real account row so online play has a stable identity.
    Guests are excluded from the leaderboard and cannot use rated modes."""
    for _ in range(5):
        username = f"guest_{secrets.token_hex(4)}"
        if not await _username_taken(session, username):
            break
    else:  # pragma: no cover - astronomically unlikely
        raise HTTPException(status_code=503, detail="Could not create a guest account.")

    user = User(
        username=username,
        display_name=(payload.display_name or "Guest").strip()[:32] or "Guest",
        password_hash=None,
        is_guest=True,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return _token_for(user)


@router.post("/convert", response_model=TokenOut)
async def convert(
    payload: ConvertIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> TokenOut:
    """Turn the signed-in guest into a permanent account, keeping progress."""
    if not user.is_guest:
        raise HTTPException(status_code=400, detail="This account is already permanent.")
    problem = password_problem(payload.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    if await _username_taken(session, payload.username):
        raise HTTPException(status_code=409, detail="That username is already taken.")
    if payload.email and await _email_taken(session, payload.email):
        raise HTTPException(status_code=409, detail="That email is already registered.")

    user.username = payload.username
    user.display_name = payload.username
    user.email = payload.email
    user.password_hash = hash_password(payload.password)
    user.is_guest = False
    await session.commit()
    await session.refresh(user)
    return _token_for(user)


@router.get("/me", response_model=UserPrivate)
async def me(user: User = Depends(current_user)) -> UserPrivate:
    return to_private(user)


@router.post("/renew", response_model=TokenOut)
async def renew(user: User = Depends(current_user)) -> TokenOut:
    """Hand back a fresh token, so an active player never has to sign in again."""
    return _token_for(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(_: User = Depends(current_user)) -> None:
    """Tokens are stateless; the client drops the token. Kept for a clear API."""
    return None
