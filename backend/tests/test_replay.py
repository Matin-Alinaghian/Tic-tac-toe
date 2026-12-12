"""Replay of a finished online match: moves, seats, access and limits."""

from __future__ import annotations

import time


def token_of(headers: dict[str, str]) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def expect(ws, kind: str) -> dict:
    message = ws.receive_json()
    assert message["type"] == kind, message
    return message


def play_online_game(client, host_headers, guest_headers) -> None:
    """Host (X) wins 0, 1, 2 while the guest (O) takes 3 and 4."""
    with client.websocket_connect(f"/ws/arena?token={token_of(host_headers)}") as host:
        expect(host, "WELCOME")
        host.send_json({"type": "CREATE_ROOM", "board": "classic3", "starter": "host"})
        code = expect(host, "ROOM")["code"]

        with client.websocket_connect(f"/ws/arena?token={token_of(guest_headers)}") as guest:
            expect(guest, "WELCOME")
            guest.send_json({"type": "JOIN_ROOM", "code": code})
            expect(host, "ROOM")
            expect(guest, "ROOM")
            expect(host, "GAME_START")
            expect(guest, "GAME_START")

            for move, ws in [(0, host), (3, guest), (1, host), (4, guest), (2, host)]:
                ws.send_json({"type": "MAKE_MOVE", "index": move})
                state = expect(host, "ROOM")
                expect(guest, "ROOM")

            assert state["status"] == "finished"
            # The row is written after the final broadcast; let it commit before
            # the sockets close, or the task can be cancelled mid-write.
            time.sleep(0.5)


def last_game_id(client, headers) -> int:
    """The row is written just after the final ROOM frame, so wait for it."""
    for _ in range(20):
        history = client.get("/api/users/me/history", headers=headers)
        assert history.status_code == 200, history.text
        if history.json():
            return history.json()[0]["id"]
        time.sleep(0.1)
    raise AssertionError("finished online game was not stored")


def test_replay_for_both_players(client, new_user):
    host_headers, host = new_user("rep_host")
    guest_headers, guest = new_user("rep_guest")
    play_online_game(client, host_headers, guest_headers)

    game_id = last_game_id(client, host_headers)

    seen = client.get(f"/api/games/{game_id}/replay", headers=host_headers)
    assert seen.status_code == 200, seen.text
    body = seen.json()
    assert body["board_type"] == "classic3"
    assert body["starter"] == "X"
    assert body["you"] == "X"
    assert body["winner"] == "X"
    assert body["status"] == "won"
    assert body["x"]["username"] == host["username"]
    assert body["o"]["username"] == guest["username"]
    assert [m["index"] for m in body["moves"]] == [0, 3, 1, 4, 2]
    assert [m["mark"] for m in body["moves"]] == ["X", "O", "X", "O", "X"]

    other_side = client.get(f"/api/games/{game_id}/replay", headers=guest_headers)
    assert other_side.status_code == 200
    assert other_side.json()["you"] == "O"


def test_replay_is_private(client, new_user):
    host_headers, _ = new_user("rep_priv_a")
    guest_headers, _ = new_user("rep_priv_b")
    outsider_headers, _ = new_user("rep_priv_c")
    play_online_game(client, host_headers, guest_headers)
    game_id = last_game_id(client, host_headers)

    outsider = client.get(f"/api/games/{game_id}/replay", headers=outsider_headers)
    assert outsider.status_code == 404

    missing = client.get("/api/games/999999/replay", headers=host_headers)
    assert missing.status_code == 404


def test_offline_games_have_no_replay(client, new_user):
    headers, _ = new_user("rep_ai")
    played = client.post(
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
    assert played.status_code == 200
    game_id = last_game_id(client, headers)

    response = client.get(f"/api/games/{game_id}/replay", headers=headers)
    assert response.status_code == 409
