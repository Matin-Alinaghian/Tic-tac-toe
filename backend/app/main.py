"""TicTac Arena API entry point."""

from __future__ import annotations

import json
import logging
import os
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.api import achievements as achievements_api
from app.api import (
    auth,
    chat,
    daily,
    friends,
    games,
    invites,
    leaderboard,
    reports,
    store,
    users,
)
from app.core.config import settings
from app.core.security import decode_token
from app.models import User
from app.realtime.inbox import inbox
from app.core.db import init_db
from app.realtime.arena import arena
from app.services import ensure_achievement_rows
from app.core.db import SessionLocal


@asynccontextmanager
async def lifespan(_: FastAPI):
    if not logging.getLogger().handlers:
        logging.basicConfig(level=logging.INFO, format="%(message)s")
    await init_db()
    async with SessionLocal() as session:
        await ensure_achievement_rows(session)
        await session.commit()
    yield
    await arena.shutdown()


logger = logging.getLogger("arena.access")

app = FastAPI(
    title="TicTac Arena API",
    version="0.1.0",
    description="Accounts, matches, leaderboards and the realtime arena.",
    lifespan=lifespan,
)

# Text answers (the bundle, JSON, HTML) travel gzipped when the client asks for
# it, so small hosting plans send far fewer bytes.
app.add_middleware(GZipMiddleware, minimum_size=800)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# ---------------------------------------------------------- security headers
# Fonts come from Google Fonts; everything else must come from this origin.
_CSP = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com data:; "
    "img-src 'self' data: blob:; "
    "connect-src 'self' ws: wss:; "
    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)
_SECURITY_HEADERS = {
    "Content-Security-Policy": _CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}

# --------------------------------------------------------------------- limits
_WINDOW = 60.0
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_LIMITS = {
    ("POST", "/api/auth/register"): 10,
    ("POST", "/api/auth/login"): 20,
    ("POST", "/api/auth/guest"): 15,
}
_DEFAULT_LIMIT = 240


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if settings.app_env == "test":
        return await call_next(request)
    client = request.client.host if request.client else "unknown"
    key = f"{client}:{request.url.path}"
    limit = _LIMITS.get((request.method, request.url.path), _DEFAULT_LIMIT)
    now = time.monotonic()
    bucket = _BUCKETS[key]
    while bucket and now - bucket[0] > _WINDOW:
        bucket.popleft()
    if len(bucket) >= limit:
        return JSONResponse(
            status_code=429,
            content={"detail": "Too many requests. Please wait a moment."},
            headers={"Retry-After": "30"},
        )
    bucket.append(now)
    if len(_BUCKETS) > 5000:  # keep memory bounded
        _BUCKETS.clear()
    return await call_next(request)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    for name, value in _SECURITY_HEADERS.items():
        response.headers.setdefault(name, value)
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    if request.url.scheme == "https" or forwarded == "https":
        response.headers.setdefault(
            "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
        )
    return response


@app.middleware("http")
async def access_log(request: Request, call_next):
    started = time.perf_counter()
    response = await call_next(request)
    path = request.url.path
    if not path.startswith("/assets/") and path != "/favicon.ico":
        logger.info(
            json.dumps(
                {
                    "event": "request",
                    "method": request.method,
                    "path": path,
                    "status": response.status_code,
                    "ms": round((time.perf_counter() - started) * 1000, 1),
                    "client": request.client.host if request.client else None,
                },
                separators=(",", ":"),
            )
        )
    return response


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(friends.router)
app.include_router(chat.router)
app.include_router(daily.router)
app.include_router(invites.router)
app.include_router(reports.router)
app.include_router(store.router)
app.include_router(games.router)
app.include_router(leaderboard.router)
app.include_router(achievements_api.router)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "env": settings.app_env,
        "rooms": len(arena.rooms),
        "inbox_connections": inbox.connections,
    }


@app.websocket("/ws/arena")
async def arena_socket(ws: WebSocket) -> None:
    await arena.serve(ws)


async def _socket_user_id(token: str) -> int | None:
    try:
        payload = decode_token(token)
        user_id = int(payload.get("sub", ""))
    except Exception:  # noqa: BLE001 - any bad token is the same answer
        return None
    async with SessionLocal() as session:
        user = await session.get(User, user_id)
    if user is None or not user.is_active or user.is_banned:
        return None
    return user_id


@app.websocket("/ws/social")
async def social_socket(ws: WebSocket) -> None:
    """Signed-in clients keep this open to receive chat and friend events."""
    user_id = await _socket_user_id(ws.query_params.get("token", ""))
    if user_id is None:
        await ws.close(code=4401)
        return
    await inbox.serve(ws, user_id)


# ------------------------------------------------------------ web (optional)
# A single-container deploy (see Dockerfile) builds the site and points
# WEB_DIST at it, so the API and the site share one origin. Without the
# variable, or without the folder, this route only answers 404.
_web_raw = os.environ.get("WEB_DIST", "").strip()
_WEB_DIR = Path(_web_raw).resolve() if _web_raw else None


# Files in assets/ carry a content hash in their name, so a browser can keep
# them for a year. index.html must stay fresh, or a new build never shows up.
_IMMUTABLE = "public, max-age=31536000, immutable"
_REVALIDATE = "no-cache"


@app.get("/{full_path:path}", include_in_schema=False)
async def web_app(full_path: str) -> FileResponse:
    if _WEB_DIR is None or not _WEB_DIR.is_dir():
        raise HTTPException(status_code=404, detail="Not found")
    if full_path.startswith(("api/", "ws/")):
        raise HTTPException(status_code=404, detail="Not found")
    file = (_WEB_DIR / full_path).resolve()
    if full_path and file.is_file() and _WEB_DIR in file.parents:
        hashed = full_path.startswith("assets/")
        return FileResponse(file, headers={"Cache-Control": _IMMUTABLE if hashed else _REVALIDATE})
    if full_path.startswith("assets/"):
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(_WEB_DIR / "index.html", headers={"Cache-Control": _REVALIDATE})
