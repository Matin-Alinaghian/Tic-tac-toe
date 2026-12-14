def test_register_and_me(client, new_user):
    headers, user = new_user("alice")
    assert user["rating"] == 1000
    assert user["level"] == 1

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == user["username"]


def test_duplicate_username_is_rejected(client, new_user):
    _, user = new_user("dupe")
    response = client.post(
        "/api/auth/register",
        json={"username": user["username"].upper(), "password": "Arena!2026"},
    )
    assert response.status_code == 409


def test_weak_password_rejected(client):
    response = client.post(
        "/api/auth/register", json={"username": "weakpass1", "password": "abcdefgh"}
    )
    assert response.status_code == 422
    assert "letters" in response.text or "characters" in response.text


def test_invalid_username_rejected(client):
    response = client.post(
        "/api/auth/register", json={"username": "no spaces!", "password": "Arena!2026"}
    )
    assert response.status_code == 422


def test_login_success_and_failure(client, new_user):
    _, user = new_user("login")
    ok = client.post(
        "/api/auth/login", json={"identifier": user["username"], "password": "Arena!2026"}
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["id"] == user["id"]

    bad = client.post(
        "/api/auth/login", json={"identifier": user["username"], "password": "WrongPass1"}
    )
    assert bad.status_code == 401


def test_me_requires_token(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_renew_keeps_the_session_alive(client, new_user):
    headers, user = new_user("renew")
    renewed = client.post("/api/auth/renew", headers=headers)
    assert renewed.status_code == 200
    body = renewed.json()
    assert body["user"]["id"] == user["id"]
    # The new token works on its own, so the old one can be dropped.
    fresh = {"Authorization": f"Bearer {body['access_token']}"}
    assert client.get("/api/auth/me", headers=fresh).json()["username"] == user["username"]
    assert client.post("/api/auth/renew").status_code == 401


def test_token_lasts_a_month(client):
    from app.core.config import settings

    assert settings.access_token_ttl_minutes >= 60 * 24 * 30


def test_guest_account_and_convert(client):
    guest = client.post("/api/auth/guest", json={"display_name": "Wanderer"})
    assert guest.status_code == 201
    body = guest.json()
    assert body["user"]["is_guest"] is True
    headers = {"Authorization": f"Bearer {body['access_token']}"}

    username = f"converted{body['user']['id']}"
    converted = client.post(
        "/api/auth/convert",
        headers=headers,
        json={"username": username, "password": "Arena!2026", "email": f"{username}@example.com"},
    )
    assert converted.status_code == 200
    assert converted.json()["user"]["is_guest"] is False
    assert converted.json()["user"]["username"] == username

    again = client.post(
        "/api/auth/convert",
        headers={"Authorization": f"Bearer {converted.json()['access_token']}"},
        json={"username": "other_name", "password": "Arena!2026"},
    )
    assert again.status_code == 400


def test_profile_settings_update(client, new_user):
    headers, _ = new_user("setter")
    response = client.patch(
        "/api/users/me/settings",
        headers=headers,
        json={"theme": "minimal", "piece_set": "neon", "display_name": "Ace"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["theme"] == "minimal"
    assert body["piece_set"] == "neon"
    assert body["display_name"] == "Ace"


def test_public_profile_and_404(client, new_user):
    _, user = new_user("public")
    found = client.get(f"/api/users/{user['username']}")
    assert found.status_code == 200
    assert found.json()["username"] == user["username"]
    assert client.get("/api/users/nobody_here_xyz").status_code == 404
