from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_session
from app.core.security import decode_token
from app.models import User


def _bearer_token(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return None
    return token.strip()


async def user_from_token(session: AsyncSession, token: str) -> User:
    payload = decode_token(token)
    subject = payload.get("sub")
    if not subject:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token.")
    try:
        user_id = int(subject)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid token subject.") from exc

    user = await session.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="Account not found.")
    if user.is_banned:
        raise HTTPException(status_code=403, detail="This account is banned.")
    return user


async def current_user(
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
) -> User:
    token = _bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to continue.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return await user_from_token(session, token)


async def optional_user(
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
) -> User | None:
    token = _bearer_token(authorization)
    if not token:
        return None
    try:
        return await user_from_token(session, token)
    except HTTPException:
        return None


async def require_admin(user: User = Depends(current_user)) -> User:
    from app.core.config import settings

    if user.username.strip().lower() not in settings.admins:
        raise HTTPException(status_code=403, detail="Admins only.")
    return user


async def find_user(session: AsyncSession, identifier: str) -> User | None:
    ident = identifier.strip()
    lower = ident.lower()
    stmt = select(User).where(User.username == ident)
    found = (await session.execute(stmt)).scalar_one_or_none()
    if found:
        return found
    stmt = select(User).where(User.email == lower)
    return (await session.execute(stmt)).scalar_one_or_none()
