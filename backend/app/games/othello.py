"""Othello (Reversi), server side. Mirror of apps/web/src/game/othello.ts.

`X` plays the dark discs and moves first. The server validates turns, captures
and pass turns before it broadcasts a new state.
"""

from __future__ import annotations

from app.games.engine import IllegalMove, other

SIZE = 8
CELLS = SIZE * SIZE

DIRECTIONS: tuple[tuple[int, int], ...] = (
    (-1, -1),
    (-1, 0),
    (-1, 1),
    (0, -1),
    (0, 1),
    (1, -1),
    (1, 0),
    (1, 1),
)


def create_board() -> list[str | None]:
    board: list[str | None] = [None] * CELLS
    # Standard opening: O at d4/e5, X at e4/d5.
    board[27] = "O"
    board[28] = "X"
    board[35] = "X"
    board[36] = "O"
    return board


def _inside(row: int, col: int) -> bool:
    return 0 <= row < SIZE and 0 <= col < SIZE


def flips(board: list[str | None], index: int, player: str) -> list[int]:
    """Indexes the player would flip by playing at `index`."""
    if not isinstance(index, int) or not 0 <= index < CELLS:
        return []
    if board[index] is not None:
        return []

    row, col = divmod(index, SIZE)
    foe = other(player)
    captured: list[int] = []

    for dr, dc in DIRECTIONS:
        r, c = row + dr, col + dc
        line: list[int] = []
        while _inside(r, c) and board[r * SIZE + c] == foe:
            line.append(r * SIZE + c)
            r += dr
            c += dc
        if line and _inside(r, c) and board[r * SIZE + c] == player:
            captured.extend(line)

    return captured


def legal_moves(board: list[str | None], player: str) -> list[int]:
    return [index for index in range(CELLS) if flips(board, index, player)]


def has_moves(board: list[str | None], player: str) -> bool:
    return any(flips(board, index, player) for index in range(CELLS))


def disc_counts(board: list[str | None]) -> dict[str, int]:
    return {"X": board.count("X"), "O": board.count("O")}


def outcome(board: list[str | None]) -> dict:
    counts = disc_counts(board)
    if counts["X"] == counts["O"]:
        return {"status": "draw", "winner": None, "line": None}
    return {
        "status": "won",
        "winner": "X" if counts["X"] > counts["O"] else "O",
        "line": None,
    }


def settle(board: list[str | None], mover: str) -> tuple[str, bool, dict]:
    """Decide whose turn is next, whether a pass happened, and the result."""
    nxt = other(mover)
    if has_moves(board, nxt):
        return nxt, False, {"status": "playing", "winner": None, "line": None}
    if has_moves(board, mover):
        return mover, True, {"status": "playing", "winner": None, "line": None}
    return nxt, False, outcome(board)


def new_state(starter: str = "X") -> dict:
    return {
        "kind": "othello",
        "board_type": "othello",
        "size": SIZE,
        "board": create_board(),
        "turn": starter,
        "moves": 0,
        "result": {"status": "playing", "winner": None, "line": None},
        "last": None,
    }


def apply_move(state: dict, mark: str, index: int) -> dict:
    if state["result"]["status"] != "playing":
        raise IllegalMove("game_over", "The game has already finished.")
    if mark != state["turn"]:
        raise IllegalMove("not_your_turn", "It is not your turn.")
    if not isinstance(index, int) or not 0 <= index < CELLS:
        raise IllegalMove("out_of_range", "That cell is outside the board.")
    if state["board"][index] is not None:
        raise IllegalMove("cell_taken", "That cell is already taken.")

    captured = flips(state["board"], index, mark)
    if not captured:
        raise IllegalMove("illegal_move", "That move flips no discs.")

    board = list(state["board"])
    board[index] = mark
    for cell in captured:
        board[cell] = mark

    turn, passed, result = settle(board, mark)
    return {
        **state,
        "board": board,
        "turn": turn,
        "moves": state["moves"] + 1,
        "result": result,
        "last": {"index": index},
        "passed": passed,
    }


def state_result(state: dict) -> dict:
    return state["result"]
