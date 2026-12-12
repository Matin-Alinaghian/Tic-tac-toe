"""Ultimate Tic-Tac-Toe, server side. Mirror of apps/web/src/game/ultimate.ts."""

from __future__ import annotations

from app.games.engine import IllegalMove, evaluate, other

META_LINES: tuple[tuple[int, int, int], ...] = (
    (0, 1, 2),
    (3, 4, 5),
    (6, 7, 8),
    (0, 3, 6),
    (1, 4, 7),
    (2, 5, 8),
    (0, 4, 8),
    (2, 4, 6),
)


def new_state(starter: str = "X") -> dict:
    return {
        "kind": "ultimate",
        "board_type": "ultimate",
        "boards": [[None] * 9 for _ in range(9)],
        "subs": ["playing"] * 9,
        "active": None,
        "turn": starter,
        "moves": 0,
        "result": {"status": "playing", "winner": None, "line": None, "boards_line": None},
    }


def board_open(state: dict, board: int) -> bool:
    return state["subs"][board] == "playing"


def allowed_boards(state: dict) -> list[int]:
    active = state["active"]
    if active is not None and board_open(state, active):
        return [active]
    return [b for b in range(9) if board_open(state, b)]


def evaluate_state(state: dict) -> dict:
    for trio in META_LINES:
        first = state["subs"][trio[0]]
        if first not in ("X", "O"):
            continue
        if state["subs"][trio[1]] == first and state["subs"][trio[2]] == first:
            return {
                "status": "won",
                "winner": first,
                "line": None,
                "boards_line": list(trio),
            }
    if all(sub != "playing" for sub in state["subs"]):
        return {"status": "draw", "winner": None, "line": None, "boards_line": None}
    return {"status": "playing", "winner": None, "line": None, "boards_line": None}


def apply_move(state: dict, mark: str, board: int, cell: int) -> dict:
    if state["result"]["status"] != "playing":
        raise IllegalMove("game_over", "The game has already finished.")
    if mark != state["turn"]:
        raise IllegalMove("not_your_turn", "It is not your turn.")
    if not isinstance(board, int) or not 0 <= board <= 8:
        raise IllegalMove("out_of_range", "Unknown sub-board.")
    if not isinstance(cell, int) or not 0 <= cell <= 8:
        raise IllegalMove("out_of_range", "That cell is outside the board.")
    if board not in allowed_boards(state):
        raise IllegalMove("wrong_board", "You must play in the highlighted sub-board.")
    if state["boards"][board][cell] is not None:
        raise IllegalMove("cell_taken", "That cell is already taken.")

    boards = [list(b) for b in state["boards"]]
    boards[board][cell] = mark
    subs = list(state["subs"])

    sub = evaluate(boards[board], 3, 3)
    if sub["status"] == "won":
        subs[board] = sub["winner"]
    elif sub["status"] == "draw":
        subs[board] = "draw"

    next_state = {
        **state,
        "boards": boards,
        "subs": subs,
        "active": cell,
        "turn": other(mark),
        "moves": state["moves"] + 1,
        "last": {"board": board, "cell": cell},
    }
    next_state["result"] = evaluate_state(next_state)
    return next_state
