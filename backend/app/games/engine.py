"""Board rules — the Python twin of apps/web/src/game/engine.ts.

The server owns the truth for online play, so every rule is re-implemented here
and verified by tests. Keep the two files in sync.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

Mark = Literal["X", "O"]
Cell = str | None

BOARD_RULES: dict[str, tuple[int, int]] = {
    "classic3": (3, 3),
    "classic4": (4, 4),
    "classic5": (5, 4),
}


class IllegalMove(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


@lru_cache
def winning_lines(size: int, win_length: int) -> tuple[tuple[int, ...], ...]:
    lines: list[tuple[int, ...]] = []
    directions = ((0, 1), (1, 0), (1, 1), (1, -1))
    for row in range(size):
        for col in range(size):
            for dr, dc in directions:
                end_row = row + dr * (win_length - 1)
                end_col = col + dc * (win_length - 1)
                if not (0 <= end_row < size and 0 <= end_col < size):
                    continue
                lines.append(
                    tuple((row + dr * k) * size + (col + dc * k) for k in range(win_length))
                )
    return tuple(lines)


def create_board(size: int) -> list[Cell]:
    return [None] * (size * size)


def evaluate(board: list[Cell], size: int, win_length: int) -> dict:
    for line in winning_lines(size, win_length):
        first = board[line[0]]
        if first is None:
            continue
        if all(board[i] == first for i in line):
            return {"status": "won", "winner": first, "line": list(line)}
    if all(cell is not None for cell in board):
        return {"status": "draw", "winner": None, "line": None}
    return {"status": "playing", "winner": None, "line": None}


def other(mark: str) -> str:
    return "O" if mark == "X" else "X"


def new_state(board_type: str, starter: str = "X") -> dict:
    if board_type not in BOARD_RULES:
        raise IllegalMove("bad_board", f"Unknown board type: {board_type}")
    size, win_length = BOARD_RULES[board_type]
    return {
        "kind": "classic",
        "board_type": board_type,
        "size": size,
        "win_length": win_length,
        "board": create_board(size),
        "turn": starter,
        "moves": 0,
        "result": {"status": "playing", "winner": None, "line": None},
    }


def apply_move(state: dict, mark: str, cell: int) -> dict:
    """Apply one move and return the new state. Raises IllegalMove."""
    if state["result"]["status"] != "playing":
        raise IllegalMove("game_over", "The game has already finished.")
    if mark != state["turn"]:
        raise IllegalMove("not_your_turn", "It is not your turn.")
    if not isinstance(cell, int) or cell < 0 or cell >= state["size"] ** 2:
        raise IllegalMove("out_of_range", "That cell is outside the board.")
    if state["board"][cell] is not None:
        raise IllegalMove("cell_taken", "That cell is already taken.")

    board = list(state["board"])
    board[cell] = mark
    result = evaluate(board, state["size"], state["win_length"])
    return {
        **state,
        "board": board,
        "turn": other(mark),
        "moves": state["moves"] + 1,
        "result": result,
    }


def state_result(state: dict) -> dict:
    return state["result"]
