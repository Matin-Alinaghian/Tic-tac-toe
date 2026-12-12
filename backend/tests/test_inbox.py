"""Server-pushed events on /ws/social."""

import pytest
from starlette.websockets import WebSocketDisconnect


def befriend(client, a_headers, a, b_headers, b):
    request = client.post("/api/friends/requests", headers=a_headers, json={"username": b["username"]})
    assert request.status_code == 201, request.text
    accepted = client.post(
        f"/api/friends/requests/{request.json()['id']}/accept", headers=b_headers
    )
    assert accepted.status_code == 200


def token_of(headers) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def test_socket_rejects_bad_token(client):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws/social?token=not-a-token") as ws:
            ws.receive_json()


def test_chat_message_is_pushed(client, new_user):
    a_headers, a = new_user("push_a")
    b_headers, b = new_user("push_b")
    befriend(client, a_headers, a, b_headers, b)

    with client.websocket_connect(f"/ws/social?token={token_of(b_headers)}") as ws:
        sent = client.post(f"/api/chat/{b['username']}", headers=a_headers, json={"body": "hello"})
        assert sent.status_code == 201, sent.text

        event = ws.receive_json()
        assert event["type"] == "message"
        assert event["message"]["body"] == "hello"
        assert event["message"]["from"]["username"] == a["username"]


def test_friend_request_is_pushed(client, new_user):
    a_headers, a = new_user("reqpush_a")
    b_headers, b = new_user("reqpush_b")

    with client.websocket_connect(f"/ws/social?token={token_of(b_headers)}") as ws:
        sent = client.post(
            "/api/friends/requests", headers=a_headers, json={"username": b["username"]}
        )
        assert sent.status_code == 201, sent.text

        event = ws.receive_json()
        assert event["type"] == "friend_request"
        assert event["request"]["person"]["username"] == a["username"]
