"""Phase 4 remainder: room invites, invite counts and player reports."""

from __future__ import annotations


def befriend(client, a_headers, b_headers, b_username):
    request = client.post(
        "/api/friends/requests", headers=a_headers, json={"username": b_username}
    )
    assert request.status_code == 201, request.text
    accepted = client.post(
        f"/api/friends/requests/{request.json()['id']}/accept", headers=b_headers
    )
    assert accepted.status_code == 200, accepted.text


def token_of(headers) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def open_room(ws, board: str = "classic3") -> dict:
    """Read WELCOME, create a room, then return its ROOM snapshot."""
    welcome = ws.receive_json()
    assert welcome["type"] == "WELCOME"
    ws.send_json({"type": "CREATE_ROOM", "board": board, "starter": "host"})
    room = ws.receive_json()
    assert room["type"] == "ROOM"
    return room


def test_invite_friend_to_open_room(client, new_user):
    a_headers, a = new_user("inv_a")
    b_headers, b = new_user("inv_b")
    befriend(client, a_headers, b_headers, b["username"])

    with client.websocket_connect(f"/ws/arena?token={token_of(a_headers)}") as ws:
        code = open_room(ws)["code"]

        sent = client.post(
            "/api/arena/invites",
            headers=a_headers,
            json={"username": b["username"], "code": code},
        )
        assert sent.status_code == 201, sent.text
        assert sent.json()["code"] == code
        assert sent.json()["person"]["username"] == b["username"]

        # The same invite is not sent twice.
        again = client.post(
            "/api/arena/invites",
            headers=a_headers,
            json={"username": b["username"], "code": code},
        )
        assert again.status_code == 409

        listed = client.get("/api/arena/invites", headers=b_headers)
        assert listed.status_code == 200, listed.text
        incoming = listed.json()["incoming"]
        assert len(incoming) == 1
        invite_id = incoming[0]["id"]
        assert incoming[0]["person"]["username"] == a["username"]

        summary = client.get("/api/friends/summary", headers=b_headers).json()
        assert summary["invites"] == 1

        accepted = client.post(f"/api/arena/invites/{invite_id}/accept", headers=b_headers)
        assert accepted.status_code == 200, accepted.text
        assert accepted.json()["code"] == code

        # An accepted invite is no longer open.
        lost = client.post(f"/api/arena/invites/{invite_id}/accept", headers=b_headers)
        assert lost.status_code == 400

        summary = client.get("/api/friends/summary", headers=b_headers).json()
        assert summary["invites"] == 0


def test_invite_requires_friendship(client, new_user):
    a_headers, _ = new_user("stra_a")
    b_headers, b = new_user("stra_b")

    with client.websocket_connect(f"/ws/arena?token={token_of(a_headers)}") as ws:
        code = open_room(ws)["code"]

        sent = client.post(
            "/api/arena/invites",
            headers=a_headers,
            json={"username": b["username"], "code": code},
        )
        assert sent.status_code == 403


def test_invite_requires_your_open_room(client, new_user):
    a_headers, _ = new_user("nr_a")
    b_headers, b = new_user("nr_b")
    befriend(client, a_headers, b_headers, b["username"])

    sent = client.post(
        "/api/arena/invites",
        headers=a_headers,
        json={"username": b["username"], "code": "ZZZZZZ"},
    )
    assert sent.status_code == 409


def test_decline_and_cancel_invite(client, new_user):
    a_headers, _ = new_user("inv_dc_a")
    b_headers, b = new_user("inv_dc_b")
    befriend(client, a_headers, b_headers, b["username"])

    with client.websocket_connect(f"/ws/arena?token={token_of(a_headers)}") as ws:
        code = open_room(ws, "classic4")["code"]
        sent = client.post(
            "/api/arena/invites",
            headers=a_headers,
            json={"username": b["username"], "code": code},
        )
        invite_id = sent.json()["id"]

        declined = client.post(f"/api/arena/invites/{invite_id}/decline", headers=b_headers)
        assert declined.status_code == 204

        outgoing = client.get("/api/arena/invites", headers=a_headers).json()["outgoing"]
        assert outgoing == []

        # A cancelled invite also leaves the list.
        sent = client.post(
            "/api/arena/invites",
            headers=a_headers,
            json={"username": b["username"], "code": code},
        )
        assert sent.status_code == 201, sent.text
        cancelled = client.delete(f"/api/arena/invites/{sent.json()['id']}", headers=a_headers)
        assert cancelled.status_code == 204
        incoming = client.get("/api/arena/invites", headers=b_headers).json()["incoming"]
        assert incoming == []


def test_report_player(client, new_user):
    reporter_headers, _ = new_user("rep_a")
    target_headers, target = new_user("rep_b")

    created = client.post(
        "/api/reports",
        headers=reporter_headers,
        json={"username": target["username"], "reason": "spam", "details": "Sent ads in chat."},
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["reason"] == "spam"
    assert body["status"] == "open"

    mine = client.get("/api/reports/mine", headers=reporter_headers)
    assert mine.status_code == 200
    assert len(mine.json()) == 1

    # The target is not told about it.
    theirs = client.get("/api/reports/mine", headers=target_headers).json()
    assert theirs == []

    self_report = client.post(
        "/api/reports",
        headers=reporter_headers,
        json={"username": "rep_a_unknown", "reason": "spam"},
    )
    assert self_report.status_code == 404

    bad_reason = client.post(
        "/api/reports",
        headers=reporter_headers,
        json={"username": target["username"], "reason": "boring"},
    )
    assert bad_reason.status_code == 422
