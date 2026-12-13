"""End-to-end realtime tests: two real WebSocket clients through the arena."""


def token_of(headers: dict[str, str]) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def expect(ws, kind: str) -> dict:
    message = ws.receive_json()
    assert message["type"] == kind, message
    return message


def test_online_match_then_rematch_and_emote(client, new_user):
    host_headers, host_user = new_user("host")
    guest_headers, guest_user = new_user("guest")

    with client.websocket_connect(f"/ws/arena?token={token_of(host_headers)}") as host:
        expect(host, "WELCOME")
        host.send_json({"type": "CREATE_ROOM", "board": "classic3", "starter": "host"})
        created = expect(host, "ROOM")
        code = created["code"]
        assert created["you"]["mark"] == "X"
        assert created["status"] == "waiting"

        with client.websocket_connect(f"/ws/arena?token={token_of(guest_headers)}") as guest:
            expect(guest, "WELCOME")
            guest.send_json({"type": "JOIN_ROOM", "code": code})

            assert expect(host, "ROOM")["status"] == "playing"
            assert expect(guest, "ROOM")["you"]["mark"] == "O"
            expect(host, "GAME_START")
            expect(guest, "GAME_START")

            # X wins 0,1,2 while O takes 3,4.
            for move, ws in [(0, host), (3, guest), (1, host), (4, guest), (2, host)]:
                ws.send_json({"type": "MAKE_MOVE", "index": move})
                host_state = expect(host, "ROOM")
                guest_state = expect(guest, "ROOM")
                assert host_state["state"]["moves"] == guest_state["state"]["moves"]

            assert host_state["status"] == "finished"
            assert host_state["state"]["result"]["winner"] == "X"

            # A move after the end is refused, and only the sender hears about it.
            guest.send_json({"type": "MAKE_MOVE", "index": 5})
            assert expect(guest, "ERROR")["code"] == "game_over"

            # Rematch needs both players.
            guest.send_json({"type": "REMATCH"})
            assert any(p["rematch"] for p in expect(host, "ROOM")["players"])
            expect(guest, "ROOM")

            host.send_json({"type": "REMATCH"})
            restarted = expect(host, "ROOM")
            expect(guest, "ROOM")
            expect(host, "GAME_START")
            expect(guest, "GAME_START")
            assert restarted["status"] == "playing"
            assert restarted["state"]["moves"] == 0

            guest.send_json({"type": "EMOTE", "emoji": "🔥"})
            assert expect(host, "EMOTE")["emoji"] == "🔥"

            # Leaving mid-match forfeits: the rival gets the win, then the room closes.
            host.send_json({"type": "LEAVE_ROOM"})
            final = expect(host, "ROOM")
            expect(guest, "ROOM")
            assert final["status"] == "finished"
            expect(host, "ROOM_CLOSED")
            expect(guest, "ROOM_CLOSED")

    # Both results were written server side: host won game one, guest won the forfeit.
    host_profile = client.get(f"/api/users/{host_user['username']}").json()
    guest_profile = client.get(f"/api/users/{guest_user['username']}").json()
    assert host_profile["wins"] == 1
    assert guest_profile["wins"] == 1
    assert host_profile["rating"] != 1000 or guest_profile["rating"] != 1000


def test_online_othello_room_flips_discs(client, new_user):
    host_headers, _ = new_user("othhost")
    guest_headers, _ = new_user("othguest")

    with client.websocket_connect(f"/ws/arena?token={token_of(host_headers)}") as host:
        expect(host, "WELCOME")
        host.send_json({"type": "CREATE_ROOM", "board": "othello", "starter": "host"})
        created = expect(host, "ROOM")
        assert created["board_type"] == "othello"
        code = created["code"]

        with client.websocket_connect(f"/ws/arena?token={token_of(guest_headers)}") as guest:
            expect(guest, "WELCOME")
            guest.send_json({"type": "JOIN_ROOM", "code": code})
            host_view = expect(host, "ROOM")
            guest_view = expect(guest, "ROOM")
            expect(host, "GAME_START")
            expect(guest, "GAME_START")

            assert host_view["state"]["kind"] == "othello"
            assert host_view["state"]["turn"] == "X"
            assert guest_view["you"]["mark"] == "O"

            host.send_json({"type": "MAKE_MOVE", "index": 19})
            host_view = expect(host, "ROOM")
            guest_view = expect(guest, "ROOM")
            assert host_view["state"]["board"][27] == "X"
            assert host_view["state"]["turn"] == "O"
            assert host_view["state"]["moves"] == 1
            assert guest_view["state"]["board"][19] == "X"

            guest.send_json({"type": "MAKE_MOVE", "index": 34})
            host_view = expect(host, "ROOM")
            expect(guest, "ROOM")
            assert host_view["state"]["moves"] == 2
            assert host_view["state"]["board"][35] == "O"
            assert host_view["state"]["turn"] == "X"
            assert host_view["status"] == "playing"

            # A taken cell and a cell with no capture are both refused.
            host.send_json({"type": "MAKE_MOVE", "index": 19})
            assert expect(host, "ERROR")["code"] == "cell_taken"
            host.send_json({"type": "MAKE_MOVE", "index": 0})
            assert expect(host, "ERROR")["code"] == "illegal_move"

            host.send_json({"type": "LEAVE_ROOM"})
            final = expect(host, "ROOM")
            expect(guest, "ROOM")
            assert final["status"] == "finished"
            expect(host, "ROOM_CLOSED")
            expect(guest, "ROOM_CLOSED")


def test_online_connect4_room_drops_discs(client, new_user):
    host_headers, _ = new_user("c4host")
    guest_headers, _ = new_user("c4guest")

    with client.websocket_connect(f"/ws/arena?token={token_of(host_headers)}") as host:
        expect(host, "WELCOME")
        host.send_json({"type": "CREATE_ROOM", "board": "connect4", "starter": "host"})
        created = expect(host, "ROOM")
        assert created["board_type"] == "connect4"
        code = created["code"]

        with client.websocket_connect(f"/ws/arena?token={token_of(guest_headers)}") as guest:
            expect(guest, "WELCOME")
            guest.send_json({"type": "JOIN_ROOM", "code": code})
            expect(host, "ROOM")
            expect(guest, "ROOM")
            expect(host, "GAME_START")
            expect(guest, "GAME_START")

            host.send_json({"type": "MAKE_MOVE", "index": 3})
            host_view = expect(host, "ROOM")
            guest_view = expect(guest, "ROOM")
            assert host_view["state"]["kind"] == "connect4"
            assert host_view["state"]["board"][5 * 7 + 3] == "X"
            assert host_view["state"]["turn"] == "O"
            assert guest_view["state"]["moves"] == 1

            guest.send_json({"type": "MAKE_MOVE", "index": 3})
            host_view = expect(host, "ROOM")
            expect(guest, "ROOM")
            assert host_view["state"]["board"][4 * 7 + 3] == "O"
            assert host_view["state"]["moves"] == 2

            host.send_json({"type": "MAKE_MOVE", "index": 9})
            assert expect(host, "ERROR")["code"] == "out_of_range"

            host.send_json({"type": "LEAVE_ROOM"})
            expect(host, "ROOM")
            expect(guest, "ROOM")
            expect(host, "ROOM_CLOSED")
            expect(guest, "ROOM_CLOSED")


def test_illegal_ultimate_moves_are_rejected(client, new_user):
    host_headers, _ = new_user("strict")
    guest_headers, _ = new_user("strict2")

    with client.websocket_connect(f"/ws/arena?token={token_of(host_headers)}") as host:
        expect(host, "WELCOME")
        host.send_json({"type": "CREATE_ROOM", "board": "ultimate"})
        code = expect(host, "ROOM")["code"]

        with client.websocket_connect(f"/ws/arena?token={token_of(guest_headers)}") as guest:
            expect(guest, "WELCOME")
            guest.send_json({"type": "JOIN_ROOM", "code": code})
            expect(host, "ROOM")
            expect(guest, "ROOM")
            expect(host, "GAME_START")
            expect(guest, "GAME_START")

            host.send_json({"type": "MAKE_MOVE", "board": 4, "cell": 4})
            expect(host, "ROOM")
            expect(guest, "ROOM")

            guest.send_json({"type": "MAKE_MOVE", "board": 8, "cell": 0})
            assert expect(guest, "ERROR")["code"] == "wrong_board"

            guest.send_json({"type": "MAKE_MOVE", "board": 4, "cell": 4})
            assert expect(guest, "ERROR")["code"] == "cell_taken"

            guest.send_json({"type": "MAKE_MOVE", "board": 4, "cell": 0})
            assert expect(guest, "ROOM")["state"]["active"] == 0
            expect(host, "ROOM")

            host.send_json({"type": "LEAVE_ROOM"})
            expect(host, "ROOM")
            expect(guest, "ROOM")
            expect(host, "ROOM_CLOSED")
            expect(guest, "ROOM_CLOSED")


def test_quick_match_pairs_two_players(client, new_user):
    one, _ = new_user("qm1")
    two, _ = new_user("qm2")

    with client.websocket_connect(f"/ws/arena?token={token_of(one)}") as a:
        expect(a, "WELCOME")
        a.send_json({"type": "QUICK_MATCH", "board": "classic4"})
        assert expect(a, "QUEUED")["board"] == "classic4"

        with client.websocket_connect(f"/ws/arena?token={token_of(two)}") as b:
            expect(b, "WELCOME")
            b.send_json({"type": "QUICK_MATCH", "board": "classic4"})

            a_room = expect(a, "ROOM")
            b_room = expect(b, "ROOM")
            assert a_room["code"] == b_room["code"]
            assert {a_room["you"]["mark"], b_room["you"]["mark"]} == {"X", "O"}
            expect(a, "GAME_START")
            expect(b, "GAME_START")

            a.send_json({"type": "LEAVE_ROOM"})
            expect(a, "ROOM")
            expect(b, "ROOM")
            expect(a, "ROOM_CLOSED")
            expect(b, "ROOM_CLOSED")
