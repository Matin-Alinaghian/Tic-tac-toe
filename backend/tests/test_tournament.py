"""Cups: bracket, readiness, results and advancement over the arena socket."""

from __future__ import annotations

from contextlib import ExitStack


def token_of(headers: dict[str, str]) -> str:
    return headers["Authorization"].split(" ", 1)[1]


def take(ws, kind: str, limit: int = 60) -> dict:
    """Read messages until one has the wanted type."""
    for _ in range(limit):
        message = ws.receive_json()
        if message["type"] == kind:
            return message
    raise AssertionError(f"no {kind} message arrived")


def wait_for(ws, check, limit: int = 60) -> dict:
    """Read until a message passes the check; older ones are dropped."""
    for _ in range(limit):
        message = ws.receive_json()
        if check(message):
            return message
    raise AssertionError("the wanted message never arrived")


def open_socket(client, stack: ExitStack, headers):
    ws = stack.enter_context(client.websocket_connect(f"/ws/arena?token={token_of(headers)}"))
    take(ws, "WELCOME")
    return ws


def match_of(cup: dict, user_id: int) -> dict:
    for rnd in cup["rounds"]:
        for match in rnd:
            for side in ("a", "b"):
                if match[side] and match[side]["id"] == user_id:
                    return match
    raise AssertionError("no match for user")


def begin_match(first_ws, second_ws, first_id: int, second_id: int) -> dict:
    """Both players press Ready; return the room and who holds X."""
    first_ws.send_json({"type": "TOURNAMENT_READY"})
    take(first_ws, "TOURNAMENT")
    second_ws.send_json({"type": "TOURNAMENT_READY"})

    first_room = take(first_ws, "ROOM")
    second_room = take(second_ws, "ROOM")
    assert first_room["code"] == second_room["code"]
    assert first_room["tournament"]
    take(first_ws, "GAME_START")
    take(second_ws, "GAME_START")

    by_mark = {first_room["you"]["mark"]: first_ws, second_room["you"]["mark"]: second_ws}
    id_by_mark = {first_room["you"]["mark"]: first_id, second_room["you"]["mark"]: second_id}
    return {
        "code": first_room["code"],
        "x_ws": by_mark["X"],
        "o_ws": by_mark["O"],
        "x_id": id_by_mark["X"],
    }


def finish_with_x_win(x_ws, o_ws) -> None:
    for move, ws in [(0, x_ws), (3, o_ws), (1, x_ws), (4, o_ws), (2, x_ws)]:
        ws.send_json({"type": "MAKE_MOVE", "index": move})
        take(x_ws, "ROOM")
        take(o_ws, "ROOM")


def test_two_player_cup_finishes_and_awards_the_champion(client, new_user):
    a_headers, a_user = new_user("cup_a")
    b_headers, b_user = new_user("cup_b")

    with ExitStack() as stack:
        a = open_socket(client, stack, a_headers)
        b = open_socket(client, stack, b_headers)

        a.send_json({"type": "CREATE_TOURNAMENT", "board": "classic3", "size": 2})
        lobby = take(a, "TOURNAMENT")
        code = lobby["code"]
        assert lobby["status"] == "open"
        assert [person["id"] for person in lobby["members"]] == [a_user["id"]]

        b.send_json({"type": "JOIN_TOURNAMENT", "code": code})
        started = take(a, "TOURNAMENT")
        take(b, "TOURNAMENT")
        assert started["status"] == "playing"
        assert started["size"] == 2
        assert len(started["rounds"]) == 1
        assert len(started["rounds"][0]) == 1

        match = match_of(started, a_user["id"])
        assert {match["a"]["id"], match["b"]["id"]} == {a_user["id"], b_user["id"]}

        a.send_json({"type": "TOURNAMENT_READY"})
        half = take(a, "TOURNAMENT")
        take(b, "TOURNAMENT")
        assert half["your_match"]["ready"] == [a_user["id"]]

        live = begin_match(a, b, a_user["id"], b_user["id"])
        after_ready = take(a, "TOURNAMENT")
        take(b, "TOURNAMENT")
        assert after_ready["your_match"]["room"] == live["code"]

        finish_with_x_win(live["x_ws"], live["o_ws"])

        final = take(a, "TOURNAMENT")
        take(b, "TOURNAMENT")
        assert final["status"] == "finished"
        assert final["champion"]["id"] == live["x_id"]
        assert final["your_match"] is None

        # The tournament room is over: a further move is refused.
        live["o_ws"].send_json({"type": "MAKE_MOVE", "index": 8})
        assert take(live["o_ws"], "ERROR")["code"] == "game_over"

        champion = a_user if live["x_id"] == a_user["id"] else b_user
        profile = client.get(f"/api/users/{champion['username']}").json()
        assert profile["xp"] >= 150


def test_four_player_cup_builds_the_next_round(client, new_user):
    headers = [new_user(f"cup4_{name}") for name in "abcd"]
    users = [user for _, user in headers]

    with ExitStack() as stack:
        sockets = [open_socket(client, stack, h) for h, _ in headers]
        sockets[0].send_json({"type": "CREATE_TOURNAMENT", "board": "classic3", "size": 4})
        code = wait_for(sockets[0], lambda m: m["type"] == "TOURNAMENT") ["code"]

        for index in range(1, 4):
            sockets[index].send_json({"type": "JOIN_TOURNAMENT", "code": code})

        started = wait_for(
            sockets[0],
            lambda m: m["type"] == "TOURNAMENT" and m["status"] == "playing",
        )
        assert len(started["members"]) == 4
        assert len(started["rounds"]) == 1
        assert len(started["rounds"][0]) == 2

        first = match_of(started, users[0]["id"])
        rival_id = first["a"]["id"] if first["b"]["id"] == users[0]["id"] else first["b"]["id"]
        rival = next(index for index, user in enumerate(users) if user["id"] == rival_id)

        live = begin_match(sockets[0], sockets[rival], users[0]["id"], rival_id)
        finish_with_x_win(live["x_ws"], live["o_ws"])

        after_first = wait_for(
            sockets[0],
            lambda m: m["type"] == "TOURNAMENT" and any(mt["winner"] for mt in m["rounds"][0]),
        )
        # One semi-final is done; the final waits for the other.
        assert after_first["status"] == "playing"
        assert len(after_first["rounds"]) == 1
        assert after_first["your_match"] is None

        remaining = [index for index in range(4) if index not in (0, rival)]
        other = match_of(after_first, users[remaining[0]]["id"])
        assert {other["a"]["id"], other["b"]["id"]} == {
            users[remaining[0]]["id"],
            users[remaining[1]]["id"],
        }
        second = begin_match(
            sockets[remaining[0]],
            sockets[remaining[1]],
            users[remaining[0]]["id"],
            users[remaining[1]]["id"],
        )
        finish_with_x_win(second["x_ws"], second["o_ws"])

        grown = wait_for(
            sockets[0],
            lambda m: m["type"] == "TOURNAMENT" and len(m["rounds"]) == 2,
        )
        assert len(grown["rounds"][1]) == 1
        final_slot = grown["rounds"][1][0]
        assert {final_slot["a"]["id"], final_slot["b"]["id"]} == {
            live["x_id"],
            second["x_id"],
        }


        # The two winners are now paired for the final.
        finalist = next(index for index, user in enumerate(users) if user["id"] == live["x_id"])
        final_rival = next(index for index, user in enumerate(users) if user["id"] == second["x_id"])
        cup_final = begin_match(
            sockets[finalist], sockets[final_rival], live["x_id"], second["x_id"]
        )
        finish_with_x_win(cup_final["x_ws"], cup_final["o_ws"])
        finished = wait_for(
            sockets[finalist],
            lambda m: m["type"] == "TOURNAMENT" and m["status"] == "finished",
        )
        assert finished["champion"]["id"] == cup_final["x_id"]
        assert finished["rounds"][1][0]["winner"]["id"] == cup_final["x_id"]


def test_cup_rules(client, new_user):
    a_headers, _ = new_user("cr_a")
    b_headers, _ = new_user("cr_b")

    with ExitStack() as stack:
        a = open_socket(client, stack, a_headers)
        b = open_socket(client, stack, b_headers)

        a.send_json({"type": "CREATE_TOURNAMENT", "board": "classic3", "size": 3})
        assert take(a, "ERROR")["code"] == "bad_size"

        a.send_json({"type": "JOIN_TOURNAMENT", "code": "ZZZZZZ"})
        assert take(a, "ERROR")["code"] == "cup_not_found"

        a.send_json({"type": "TOURNAMENT_READY"})
        assert take(a, "ERROR")["code"] == "no_cup"

        a.send_json({"type": "CREATE_TOURNAMENT", "board": "classic3", "size": 2})
        code = take(a, "TOURNAMENT")["code"]
        a.send_json({"type": "CREATE_TOURNAMENT", "board": "classic3", "size": 2})
        assert take(a, "ERROR")["code"] == "already_in_cup"

        b.send_json({"type": "JOIN_TOURNAMENT", "code": code})
        take(a, "TOURNAMENT")
        take(b, "TOURNAMENT")

        # Asking again just returns the bracket.
        b.send_json({"type": "JOIN_TOURNAMENT", "code": code})
        assert take(b, "TOURNAMENT")["status"] == "playing"

        c_headers, _ = new_user("cr_c")
        with client.websocket_connect(f"/ws/arena?token={token_of(c_headers)}") as c:
            take(c, "WELCOME")
            c.send_json({"type": "JOIN_TOURNAMENT", "code": code})
            assert take(c, "ERROR")["code"] == "cup_started"

        b.send_json({"type": "LEAVE_TOURNAMENT"})
        assert take(b, "ERROR")["code"] == "cup_locked"

    # The host leaves the lobby and everyone hears about it.
    host_headers, _ = new_user("cr_host")
    guest_headers, _ = new_user("cr_guest")
    with ExitStack() as stack:
        a = open_socket(client, stack, host_headers)
        b = open_socket(client, stack, guest_headers)
        a.send_json({"type": "CREATE_TOURNAMENT", "board": "classic3", "size": 4})
        code = take(a, "TOURNAMENT")["code"]
        b.send_json({"type": "JOIN_TOURNAMENT", "code": code})
        take(a, "TOURNAMENT")
        take(b, "TOURNAMENT")
        a.send_json({"type": "LEAVE_TOURNAMENT"})
        assert take(a, "TOURNAMENT_CLOSED")["code"] == code
        assert take(b, "TOURNAMENT_CLOSED")["code"] == code
