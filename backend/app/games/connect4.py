"""Connect Four, server side. Mirror of apps/web/src/game/connect4.ts.

A move is a column number. The disc falls to the lowest empty cell. Four in a
line — horizontal, vertical or diagonal — wins.
"""

from __future__ import annotations

from app.games.engine import IllegalMove, other

COLS = 7
ROWS = 6
CELLS = COLS * ROWS

_LINES: list[tuple[int, int, int, int]] = []
for _row in range(ROWS):
    for _col in range(COLS):
        for _dr, _dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
            _end_row = _row + _dr * 3
            _end_col = _col + _dc * 3
            if 0 <= _end_row < ROWS and 0 <= _end_col < COLS:
                _LINES.append(
                    tuple((_row + _dr * k) * COLS + (_col + _dc * k) for k in range(4))
                )
LINES = tuple(_LINES)


def create_board() -> list[str | None]:
    return [None] * CELLS


def drop_row(board: list[str | None], column: int) -> int:
    if not isinstance(column, int) or not 0 <= column < COLS:
        return -1
    for row in range(ROWS - 1, -1, -1):
        if board[row * COLS + column] is None:
            return row
    return -1


def legal_columns(board: list[str | None]) -> list[int]:
    return [column for column in range(COLS) if drop_row(board, column) >= 0]


def evaluate(board: list[str | None]) -> dict:
    for line in LINES:
        first = board[line[0]]
        if first is None:
            continue
        if all(board[index] == first for index in line):
            return {"status": "won", "winner": first, "line": list(line)}
    if all(cell is not None for cell in board):
        return {"status": "draw", "winner": None, "line": None}
    return {"status": "playing", "winner": None, "line": None}


def new_state(starter: str = "X") -> dict:
    return {
        "kind": "connect4",
        "board_type": "connect4",
        "board": create_board(),
        "turn": starter,
        "moves": 0,
        "result": {"status": "playing", "winner": None, "line": None},
        "last": None,
    }


def apply_move(state: dict, mark: str, column: int) -> dict:
    if state["result"]["status"] != "playing":
        raise IllegalMove("game_over", "The game has already finished.")
    if mark != state["turn"]:
        raise IllegalMove("not_your_turn", "It is not your turn.")
    if not isinstance(column, int) or not 0 <= column < COLS:
        raise IllegalMove("out_of_range", "That column is outside the board.")
    row = drop_row(state["board"], column)
    if row < 0:
        raise IllegalMove("column_full", "That column is full.")

    index = row * COLS + column
    board = list(state["board"])
    board[index] = mark
    result = evaluate(board)
    return {
        **state,
        "board": board,
        "turn": other(mark),
        "moves": state["moves"] + 1,
        "result": result,
        "last": {"index": index},
    }


def state_result(state: dict) -> dict:
    return state["result"]
