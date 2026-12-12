"""Spectators: read-only watchers of a live room."""

from __future__ import annotations

from contextlib import ExitStack


def token_of(headers: dict[str, str]) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def expect(ws, kind: str) -> dict:
    message = ws.receive_json()
    assert message["type"] == kind, message
    return message


def open_game(client, host_headers, guest_headers):
    """Open a playing room and keep both sockets open until the stack closes."""
    stack = ExitStack()
    host = stack.enter_context(
        client.websocket_connect(f"/ws/arena?token={token_of(host_headers)}")
    )
    expect(host, "WELCOME")
    host.send_json({"type": "CREATE_ROOM", "board": "classic3", "starter": "host"})
    code = expect(host, "ROOM")["code"]

    guest = stack.enter_context(
        client.websocket_connect(f"/ws/arena?token={token_of(guest_headers)}")
    )
    expect(guest, "WELCOME")
    guest.send_json({"type": "JOIN_ROOM", "code": code})
    expect(host, "ROOM")
    expect(guest, "ROOM")
    expect(host, "GAME_START")
    expect(guest, "GAME_START")
    return stack, host, guest, code


def test_watcher_sees_moves_but_cannot_play(client, new_user):
    host_headers, _ = new_user("watch_host")
    guest_headers, _ = new_user("watch_guest")
    watcher_headers, _ = new_user("watch_eye")

    stack, host, guest, code = open_game(client, host_headers, guest_headers)
    with stack:
        with client.websocket_connect(f"/ws/arena?token={token_of(watcher_headers)}") as eye:
            expect(eye, "WELCOME")
            eye.send_json({"type": "WATCH_ROOM", "code": code})
            seen = expect(eye, "ROOM")
            assert seen["you"]["slot"] == "spectator"
            assert seen["you"]["mark"] is None
            assert seen["status"] == "playing"
            assert len(seen["players"]) == 2

            # Host (X) opens; every seat and the watcher get the new snapshot.
            host.send_json({"type": "MAKE_MOVE", "index": 4})
            expect(host, "ROOM")
            expect(guest, "ROOM")
            watched = expect(eye, "ROOM")
            assert watched["state"]["moves"] == 1

            # A watcher has no seat: moves are refused.
            eye.send_json({"type": "MAKE_MOVE", "index": 0})
            assert expect(eye, "ERROR")["code"] == "no_room"

            # Leaving as a watcher does not forfeit the match.
            eye.send_json({"type": "LEAVE_ROOM"})
            expect(eye, "ROOM_CLOSED")

        guest.send_json({"type": "MAKE_MOVE", "index": 0})
        after = expect(host, "ROOM")
        expect(guest, "ROOM")
        assert after["state"]["moves"] == 2
        assert after["status"] == "playing"


def test_watch_rules(client, new_user):
    host_headers, _ = new_user("watch_rule_a")
    guest_headers, _ = new_user("watch_rule_b")
    watcher_headers, _ = new_user("watch_rule_c")

    stack, host, _guest, code = open_game(client, host_headers, guest_headers)
    with stack:
        with client.websocket_connect(f"/ws/arena?token={token_of(watcher_headers)}") as eye:
            expect(eye, "WELCOME")
            eye.send_json({"type": "WATCH_ROOM", "code": "ZZZZZZ"})
            assert expect(eye, "ERROR")["code"] == "room_not_found"
            eye.send_json({"type": "WATCH_ROOM", "code": code})
            expect(eye, "ROOM")

        # A player in a room cannot also watch a room.
        host.send_json({"type": "WATCH_ROOM", "code": code})
        assert expect(host, "ERROR")["code"] == "already_in_room"
