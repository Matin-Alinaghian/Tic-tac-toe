"""Public rule facade used by the REST API and the realtime server."""

from __future__ import annotations

from typing import Any

from app.games import connect4, engine, othello, ultimate
from app.games.engine import IllegalMove

SUPPORTED_BOARDS = (
    "classic3",
    "classic4",
    "classic5",
    "ultimate",
    "othello",
    "connect4",
)


def new_game(board_type: str, starter: str = "X") -> dict[str, Any]:
    if board_type not in SUPPORTED_BOARDS:
        raise IllegalMove("bad_board", f"Unknown board type: {board_type}")
    if board_type == "ultimate":
        return ultimate.new_state(starter)
    if board_type == "othello":
        return othello.new_state(starter)
    if board_type == "connect4":
        return connect4.new_state(starter)
    return engine.new_state(board_type, starter)


def apply(state: dict[str, Any], mark: str, payload: dict[str, Any]) -> dict[str, Any]:
    if state["kind"] == "connect4":
        column = payload.get("index")
        if column is None:
            raise IllegalMove("bad_payload", "A Connect Four move needs a column.")
        return connect4.apply_move(state, mark, column)
    if state["kind"] == "othello":
        index = payload.get("index")
        if index is None:
            raise IllegalMove("bad_payload", "An Othello move needs a cell index.")
        return othello.apply_move(state, mark, index)
    if state["kind"] == "ultimate":
        board = payload.get("board")
        cell = payload.get("cell")
        if board is None or cell is None:
            raise IllegalMove("bad_payload", "Ultimate moves need board and cell.")
        return ultimate.apply_move(state, mark, board, cell)

    index = payload.get("index")
    if index is None:
        raise IllegalMove("bad_payload", "A move needs a cell index.")
    return engine.apply_move(state, mark, index)


def result_of(state: dict[str, Any]) -> dict[str, Any]:
    return state["result"]


def is_finished(state: dict[str, Any]) -> bool:
    return state["result"]["status"] != "playing"


def last_positions(state: dict[str, Any]) -> list[dict[str, Any]]:
    """Flatten a state into replayable moves."""
    if state["kind"] in ("ultimate", "othello", "connect4"):
        return []
    moves = []
    for index, cell in enumerate(state["board"]):
        if cell is not None:
            moves.append({"cell_index": index, "mark": cell})
    return moves
