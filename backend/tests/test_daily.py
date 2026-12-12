"""Daily puzzle: generation, verification and the XP claim."""

from app.daily import forced_win, generate_puzzle, immediate_win_moves, verify_solution
from app.games.engine import apply_move, evaluate, new_state


def _state(board):
    state = new_state("classic3", "X")
    state["board"] = list(board)
    state["result"] = evaluate(state["board"], 3, 3)
    return state


def solution_for(board: list[str | None]) -> list[int]:
    """Play one forced-winning line against the first legal reply."""
    forced = forced_win(board)
    assert forced is not None
    first = forced[1][0]
    state = apply_move(_state(board), "X", first)
    moves = [first]
    if state["result"]["status"] == "won":
        return moves

    reply = next(i for i, cell in enumerate(state["board"]) if cell is None)
    state = apply_move(state, "O", reply)
    moves.append(reply)
    moves.append(immediate_win_moves(state["board"], "X")[0])
    return moves


def test_generation_is_repeatable_and_solvable():
    a = generate_puzzle(20261210)
    b = generate_puzzle(20261210)
    assert a is not None and a == b
    assert a["turn"] == "X"
    assert a["board"].count("X") == a["board"].count("O")
    assert a["win_in"] in (1, 2)
    assert a["xp_reward"] > 0

    forced = forced_win(a["board"])
    assert forced is not None
    assert forced[0] == a["win_in"]

    moves = solution_for(a["board"])
    assert verify_solution(a["board"], a["win_in"], moves) is None


def test_verify_rejects_wrong_and_slow_lines():
    puzzle = generate_puzzle(20261210)
    board = puzzle["board"]
    assert verify_solution(board, puzzle["win_in"], [99]) is not None
    assert verify_solution(board, puzzle["win_in"], []) is not None

    # A line that wins but not within the limit is refused.
    moves = solution_for(board)
    if puzzle["win_in"] == 2:
        assert verify_solution(board, 1, moves) is not None


def test_daily_requires_auth(client):
    assert client.get("/api/daily").status_code == 401
    assert client.post("/api/daily/solve", json={"moves": [0]}).status_code == 401


def test_daily_same_board_and_solve_awards_once(client, new_user):
    headers, user = new_user("daily")
    first = client.get("/api/daily", headers=headers)
    assert first.status_code == 200, first.text
    body = first.json()
    assert len(body["board"]) == 9
    assert body["win_in"] in (1, 2)
    assert body["solved"] is False

    again = client.get("/api/daily", headers=headers).json()
    assert again["day"] == body["day"]
    assert again["board"] == body["board"]

    moves = solution_for(body["board"])
    solved = client.post("/api/daily/solve", headers=headers, json={"moves": moves})
    assert solved.status_code == 200, solved.text
    payload = solved.json()
    assert payload["xp_awarded"] == body["xp_reward"]
    assert payload["xp_total"] == user["xp"] + body["xp_reward"]

    assert client.get("/api/daily", headers=headers).json()["solved"] is True
    assert (
        client.post("/api/daily/solve", headers=headers, json={"moves": moves}).status_code == 409
    )


def test_daily_rejects_bad_line(client, new_user):
    headers, _ = new_user("dailybad")
    puzzle = client.get("/api/daily", headers=headers).json()

    bad = client.post("/api/daily/solve", headers=headers, json={"moves": [99]})
    assert bad.status_code == 422
    assert "force" in bad.json()["detail"].lower()

    forced = forced_win(puzzle["board"])
    assert forced is not None
    wrong = [i for i, cell in enumerate(puzzle["board"]) if cell is None and i not in forced[1]]
    if wrong:
        assert client.post("/api/daily/solve", headers=headers, json={"moves": wrong}).status_code == 422


def test_verification_rejects_trailing_moves():
    board = ["X", "X", None, "O", "O", None, None, None, None]
    assert verify_solution(board, 1, [2]) is None
    assert verify_solution(board, 1, [2, 6]) is not None
