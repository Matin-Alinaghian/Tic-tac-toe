import os
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="tta-test-"))
DB_PATH = TMP / "test_arena.db"

os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{DB_PATH.as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["APP_ENV"] = "test"
os.environ["ROOM_GRACE_SECONDS"] = "1"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


_counter = {"n": 0}


@pytest.fixture
def new_user(client):
    """Register a fresh account and return (headers, user)."""

    def make(prefix: str = "player"):
        _counter["n"] += 1
        username = f"{prefix}{_counter['n']}_{os.urandom(2).hex()}"
        response = client.post(
            "/api/auth/register",
            json={"username": username, "password": "Arena!2026", "display_name": username},
        )
        assert response.status_code == 201, response.text
        body = response.json()
        return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]

    return make
