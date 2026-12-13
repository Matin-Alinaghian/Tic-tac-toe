def test_offline_result_awards_xp_and_achievements(client, new_user):
    headers, _ = new_user("xp")
    response = client.post(
        "/api/games/result",
        headers=headers,
        json={"board_type": "classic3", "mode": "ai", "result": "win", "move_count": 5, "difficulty": "hard"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["xp_awarded"] > 0
    assert "first_victory" in body["unlocked"]
    assert body["level"] >= 1

    # XP only grows on later wins; achievements are awarded once.
    second = client.post(
        "/api/games/result",
        headers=headers,
        json={"board_type": "classic3", "mode": "ai", "result": "win", "move_count": 5, "difficulty": "hard"},
    )
    assert second.status_code == 200
    assert "first_victory" not in second.json()["unlocked"]


def test_achievement_list(client, new_user):
    headers, _ = new_user("ach")
    client.post(
        "/api/games/result",
        headers=headers,
        json={"board_type": "classic3", "mode": "local", "result": "loss", "move_count": 6},
    )
    listing = client.get("/api/achievements", headers=headers)
    assert listing.status_code == 200
    body = listing.json()
    assert body["total_count"] >= 5
    assert any(item["id"] == "first_victory" for item in body["achievements"])


def test_daily_cap_keeps_recording_but_stops_xp(client, new_user):
    headers, _ = new_user("cap")
    results = []
    for _ in range(121):
        response = client.post(
            "/api/games/result",
            headers=headers,
            json={"board_type": "classic3", "mode": "ai", "result": "loss", "move_count": 9},
        )
        results.append(response.json()["xp_awarded"])
    assert results[0] > 0
    assert results[-1] == 0


def test_history(client, new_user):
    headers, _ = new_user("hist")
    client.post(
        "/api/games/result",
        headers=headers,
        json={"board_type": "classic4", "mode": "ai", "result": "draw", "move_count": 16, "difficulty": "medium"},
    )
    history = client.get("/api/users/me/history", headers=headers)
    assert history.status_code == 200
    items = history.json()
    assert len(items) >= 1
    assert items[0]["outcome"] == "draw"
    assert items[0]["board_type"] == "classic4"


def test_othello_result_is_accepted(client, new_user):
    headers, _ = new_user("oth")
    response = client.post(
        "/api/games/result",
        headers=headers,
        json={
            "board_type": "othello",
            "mode": "ai",
            "result": "win",
            "move_count": 40,
            "difficulty": "expert",
        },
    )
    assert response.status_code == 200
    assert response.json()["xp_awarded"] > 0

    history = client.get("/api/users/me/history", headers=headers)
    assert history.status_code == 200
    assert history.json()[0]["board_type"] == "othello"


def test_leaderboard_excludes_guests(client, new_user):
    headers, user = new_user("rank")
    client.post(
        "/api/games/result",
        headers=headers,
        json={"board_type": "classic3", "mode": "ai", "result": "win", "move_count": 5},
    )
    guest = client.post("/api/auth/guest", json={}).json()
    board = client.get("/api/leaderboard?period=all&limit=100")
    assert board.status_code == 200
    names = [row["username"] for row in board.json()]
    assert user["username"] in names
    assert guest["user"]["username"] not in names
    assert client.get("/api/leaderboard?period=week").status_code == 422
    assert client.get("/api/leaderboard?period=weekly").status_code == 200


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"
