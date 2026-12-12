"""Database URLs from hosts are turned into what asyncpg accepts."""

from __future__ import annotations

from app.core.config import Settings


def test_neon_url_becomes_asyncpg() -> None:
    settings = Settings(
        database_url=(
            "postgresql://arena:secret@ep-cool-1234.eu-central-1.aws.neon.tech/neondb"
            "?sslmode=require&channel_binding=require"
        )
    )
    assert settings.async_database_url == (
        "postgresql+asyncpg://arena:secret@ep-cool-1234.eu-central-1.aws.neon.tech/neondb"
        "?ssl=require"
    )


def test_plain_and_sqlite_urls() -> None:
    assert Settings(database_url="postgres://u:p@host/db").async_database_url == (
        "postgresql+asyncpg://u:p@host/db"
    )
    assert (
        Settings(database_url="sqlite+aiosqlite:///./data/arena.db").async_database_url
        == "sqlite+aiosqlite:///./data/arena.db"
    )
    already = "postgresql+asyncpg://u:p@host/db?ssl=require"
    assert Settings(database_url=already).async_database_url == already
