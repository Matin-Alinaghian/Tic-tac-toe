"""Cosmetic store: catalogue, XP budget, ownership and equip rules."""

from __future__ import annotations


def earn(client, headers, wins: int = 1) -> int:
    """Play ranked-free AI wins and return the XP total afterwards."""
    for _ in range(wins):
        response = client.post(
            "/api/games/result",
            headers=headers,
            json={
                "board_type": "classic3",
                "mode": "ai",
                "result": "win",
                "move_count": 5,
                "difficulty": "easy",
            },
        )
        assert response.status_code == 200, response.text
    return client.get("/api/auth/me", headers=headers).json()["xp"]


def test_catalogue_and_free_items(client, new_user):
    headers, _ = new_user("shop_a")
    response = client.get("/api/store", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["xp"] == 0
    assert body["xp_available"] == 0
    assert len(body["items"]) == 17

    by_key = {(item["kind"], item["id"]): item for item in body["items"]}
    assert by_key[("theme", "cyberpunk")]["price"] == 0
    assert by_key[("theme", "cyberpunk")]["owned"] is True
    assert by_key[("theme", "cyberpunk")]["equipped"] is True
    assert by_key[("piece", "classic")]["owned"] is True
    assert by_key[("theme", "galaxy")]["price"] == 250
    assert by_key[("theme", "galaxy")]["owned"] is False
    assert by_key[("theme", "galaxy")]["equipped"] is False


def test_unlock_needs_xp(client, new_user):
    headers, _ = new_user("shop_b")
    response = client.post("/api/store/piece/metallic/unlock", headers=headers)
    assert response.status_code == 400

    free = client.post("/api/store/piece/classic/unlock", headers=headers)
    assert free.status_code == 400

    unknown = client.post("/api/store/theme/doesnotexist/unlock", headers=headers)
    assert unknown.status_code == 404


def test_buy_and_equip(client, new_user):
    headers, _ = new_user("shop_c")
    xp = earn(client, headers, 3)
    assert xp >= 120

    bought = client.post("/api/store/piece/metallic/unlock", headers=headers)
    assert bought.status_code == 200, bought.text
    body = bought.json()
    by_key = {(item["kind"], item["id"]): item for item in body["items"]}
    assert by_key[("piece", "metallic")]["owned"] is True
    assert body["xp_available"] == body["xp"] - 120
    # Buying never spends progress XP.
    assert body["xp"] == xp

    again = client.post("/api/store/piece/metallic/unlock", headers=headers)
    assert again.status_code == 409

    equipped = client.post("/api/store/piece/metallic/equip", headers=headers)
    assert equipped.status_code == 200, equipped.text
    by_key = {(item["kind"], item["id"]): item for item in equipped.json()["items"]}
    assert by_key[("piece", "metallic")]["equipped"] is True

    me = client.get("/api/auth/me", headers=headers).json()
    assert me["piece_set"] == "metallic"


def test_settings_reject_locked_look(client, new_user):
    headers, _ = new_user("shop_d")
    locked = client.patch(
        "/api/users/me/settings", headers=headers, json={"theme": "galaxy"}
    )
    assert locked.status_code == 403

    unknown = client.patch(
        "/api/users/me/settings", headers=headers, json={"piece_set": "nope"}
    )
    assert unknown.status_code == 422

    # Free looks still pass.
    ok = client.patch(
        "/api/users/me/settings",
        headers=headers,
        json={"theme": "minimal", "piece_set": "neon"},
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["theme"] == "minimal"


def test_unlocked_look_can_be_set_in_settings(client, new_user):
    headers, _ = new_user("shop_e")
    assert earn(client, headers, 3) >= 120
    assert client.post("/api/store/piece/metallic/unlock", headers=headers).status_code == 200

    ok = client.patch(
        "/api/users/me/settings", headers=headers, json={"opponent_piece_set": "metallic"}
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["opponent_piece_set"] == "metallic"

    store = client.get("/api/store", headers=headers).json()
    by_key = {(item["kind"], item["id"]): item for item in store["items"]}
    assert by_key[("piece", "metallic")]["equipped"] is True
    assert store["xp_available"] == store["xp"] - 120
