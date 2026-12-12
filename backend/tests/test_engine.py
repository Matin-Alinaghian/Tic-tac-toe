import pytest

from app.games import rules
from app.games.engine import IllegalMove, evaluate, new_state, winning_lines


def test_classic_line_count():
    assert len(winning_lines(3, 3)) == 8
    assert len(winning_lines(5, 4)) == 28


def test_win_detection_all_directions():
    for line in winning_lines(3, 3):
        board = [None] * 9
        for index in line:
            board[index] = "X"
        result = evaluate(board, 3, 3)
        assert result["status"] == "won"
        assert result["winner"] == "X"


def test_draw_detection():
    board = ["X", "O", "X", "X", "O", "O", "O", "X", "X"]
    assert evaluate(board, 3, 3)["status"] == "draw"


def test_apply_move_rejects_bad_input():
    state = new_state("classic3", "X")
    with pytest.raises(IllegalMove) as wrong_turn:
        rules.apply(state, "O", {"index": 0})
    assert wrong_turn.value.code == "not_your_turn"

    moved = rules.apply(state, "X", {"index": 0})
    with pytest.raises(IllegalMove) as taken:
        rules.apply(moved, "O", {"index": 0})
    assert taken.value.code == "cell_taken"

    with pytest.raises(IllegalMove) as outside:
        rules.apply(moved, "O", {"index": 9})
    assert outside.value.code == "out_of_range"


def test_game_over_blocks_more_moves():
    state = new_state("classic3", "X")
    for mark, index in [("X", 0), ("O", 3), ("X", 1), ("O", 4), ("X", 2)]:
        state = rules.apply(state, mark, {"index": index})
    assert state["result"]["winner"] == "X"
    with pytest.raises(IllegalMove) as exc:
        rules.apply(state, "O", {"index": 5})
    assert exc.value.code == "game_over"


def test_ultimate_forced_board():
    state = rules.new_game("ultimate", "X")
    state = rules.apply(state, "X", {"board": 4, "cell": 4})
    assert state["active"] == 4
    with pytest.raises(IllegalMove):
        rules.apply(state, "O", {"board": 8, "cell": 0})
    state = rules.apply(state, "O", {"board": 4, "cell": 0})
    assert state["last"] == {"board": 4, "cell": 0}
    assert state["turn"] == "X"


def test_ultimate_meta_win():
    state = rules.new_game("ultimate", "X")
    state["subs"] = ["X", "X", "X", "O", "draw", "playing", "playing", "playing", "playing"]
    from app.games.ultimate import evaluate_state

    result = evaluate_state(state)
    assert result["status"] == "won"
    assert result["winner"] == "X"
