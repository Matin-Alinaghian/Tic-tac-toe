"""Daily Tic-Tac-Toe puzzle: generation and solution checking.

A puzzle is a legal 3x3 position with X to move where X can force a win in one
or two of his own moves. The server generates it from a date seed and verifies
the submitted line itself, so the client cannot invent a result.
"""

from __future__ import annotations

import random

from app.games.engine import IllegalMove, apply_move, create_board, evaluate, new_state

SIZE = 3
WIN = 3
XP_FOR_WIN_IN = {1: 25, 2: 60}


def immediate_win_moves(board: list[str | None], player: str) -> list[int]:
    """Cells where `player` completes a line right now."""
    found: list[int] = []
    for index, cell in enumerate(board):
        if cell is not None:
            continue
        probe = list(board)
        probe[index] = player
        if evaluate(probe, SIZE, WIN)["winner"] == player:
            found.append(index)
    return found


def forced_win(board: list[str | None]) -> tuple[int, list[int]] | None:
    """Return (moves_needed, first_moves) for X, or None when X cannot force it.

    moves_needed counts X's own moves. A "win in 2" means: every legal reply by O
    still leaves X with an immediate win.
    """
    direct = immediate_win_moves(board, "X")
    if direct:
        return (1, direct)

    if evaluate(board, SIZE, WIN)["status"] != "playing":
        return None

    forcing: list[int] = []
    for first in range(SIZE * SIZE):
        if board[first] is not None:
            continue
        after_x = list(board)
        after_x[first] = "X"
        if evaluate(after_x, SIZE, WIN)["winner"] == "X":
            continue

        replies = [i for i, cell in enumerate(after_x) if cell is None]
        if not replies:
            continue

        ok = True
        for reply in replies:
            after_o = list(after_x)
            after_o[reply] = "O"
            result = evaluate(after_o, SIZE, WIN)
            if result["winner"] == "O":
                ok = False
                break
            if result["status"] == "draw" or not immediate_win_moves(after_o, "X"):
                ok = False
                break
        if ok:
            forcing.append(first)

    if forcing:
        return (2, forcing)
    return None


def generate_puzzle(seed: int) -> dict | None:
    """Deterministic puzzle for a seed. Same seed gives the same board.

    Two-move puzzles are preferred; a one-move win is the fallback so a day
    never goes without a puzzle.
    """
    rng = random.Random(seed)
    fallback: dict | None = None

    for _ in range(600):
        board = create_board(SIZE)
        plies = rng.choice([2, 2, 4, 4, 6])
        turn = "X"
        broken = False
        for _ply in range(plies):
            empty = [i for i, cell in enumerate(board) if cell is None]
            if not empty:
                broken = True
                break
            move = rng.choice(empty)
            board[move] = turn
            if evaluate(board, SIZE, WIN)["status"] != "playing":
                broken = True
                break
            turn = "O" if turn == "X" else "X"
        if broken or turn != "X":
            continue

        if board.count("X") != board.count("O"):
            continue

        result = forced_win(board)
        if result is None:
            continue
        moves_needed, first_moves = result
        puzzle = {
            "board": board,
            "turn": "X",
            "win_in": moves_needed,
            "xp_reward": XP_FOR_WIN_IN[moves_needed],
            "solution": first_moves,
        }
        if moves_needed == 2:
            return puzzle
        if fallback is None:
            fallback = puzzle
    return fallback


def verify_solution(board: list[str | None], win_in: int, moves: list[int]) -> str | None:
    """Replay a submitted line. Returns an error message, or None when valid.

    Requirements:
    - the first move must be a forced-winning first move
    - every move is legal and alternates from X
    - the line ends with an X win within `win_in` X moves
    """
    if not moves:
        return "Send your moves."
    if len(moves) > 9:
        return "Too many moves."

    forced = forced_win(board)
    if forced is None:
        return "This puzzle has no solution."
    _, first_moves = forced
    if moves[0] not in first_moves:
        return "That first move does not force a win."

    state = new_state("classic3", "X")
    state["board"] = list(board)
    state["result"] = evaluate(state["board"], SIZE, WIN)
    x_moves = 0

    for position, index in enumerate(moves):
        mark = "X" if position % 2 == 0 else "O"
        try:
            state = apply_move(state, mark, index)
        except IllegalMove:
            return "That move is not legal."

        if mark == "X":
            x_moves += 1

        result = state["result"]
        if result["status"] == "won":
            if result["winner"] != "X":
                return "The line loses."
            if x_moves > win_in:
                return f"The solution must win in {win_in} moves."
            if position != len(moves) - 1:
                return "Trailing moves after the win."
            return None
        if result["status"] == "draw":
            return "The line ends in a draw."

    return "The line does not reach a win."
