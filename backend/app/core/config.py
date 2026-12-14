from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration. Read from the environment or a local .env file."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "dev"
    secret_key: str = "dev-only-insecure-secret-change-me"
    # A month, and every visit renews it, so a player stays signed in until
    # they sign out.
    access_token_ttl_minutes: int = 60 * 24 * 30
    database_url: str = "sqlite+aiosqlite:///./data/arena.db"
    redis_url: str | None = None
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"

    # Real-time
    room_grace_seconds: int = 60
    ws_message_rate_per_second: int = 20

    # Moderation: comma-separated usernames that can review reports.
    admin_usernames: str = ""

    # Progression
    xp_win: int = 50
    xp_draw: int = 20
    xp_loss: int = 10
    elo_k: int = 32

    @property
    def async_database_url(self) -> str:
        """The URL the async engine needs, even when a host prints a web URL.

        Hosts such as Neon hand out `postgresql://…?sslmode=require`. asyncpg
        wants `postgresql+asyncpg://…?ssl=require` and rejects `channel_binding`.
        """
        url = self.database_url.strip()
        for plain in ("postgres://", "postgresql://"):
            if url.startswith(plain):
                url = "postgresql+asyncpg://" + url[len(plain) :]
                break
        if not url.startswith("postgresql+asyncpg://"):
            return url

        parts = urlsplit(url)
        params = []
        for key, value in parse_qsl(parts.query):
            if key == "channel_binding":
                continue
            if key == "sslmode":
                key = "ssl"
                value = "require" if value in {"require", "verify-ca", "verify-full"} else value
            params.append((key, value))
        return urlunsplit(parts._replace(query=urlencode(params)))

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admins(self) -> set[str]:
        return {name.strip().lower() for name in self.admin_usernames.split(",") if name.strip()}

    @property
    def is_prod(self) -> bool:
        return self.app_env.lower() in {"prod", "production"}


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
