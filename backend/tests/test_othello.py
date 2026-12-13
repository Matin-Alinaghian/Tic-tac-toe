import pytest

from app.games import othello, rules
from app.games.engine import IllegalMove


def test_new_state_has_the_standard_opening():
    state = rules.new_game("othello")
    assert state["kind"] == "othello"
    assert state["turn"] == "X"
    assert othello.disc_counts(state["board"]) == {"X": 2, "O": 2}
    assert othello.legal_moves(state["board"], "X") == [19, 26, 37, 44]
    assert othello.legal_moves(state["board"], "O") == [20, 29, 34, 43]


def test_apply_move_flips_the_trapped_disc():
    state = rules.new_game("othello")
    after = rules.apply(state, "X", {"index": 19})
    assert after["turn"] == "O"
    assert after["moves"] == 1
    assert after["board"][27] == "X"
    assert othello.disc_counts(after["board"]) == {"X": 4, "O": 1}
    assert after["result"]["status"] == "playing"
    # The input state is not mutated.
    assert state["board"][19] is None
    assert state["board"][27] == "O"


def test_illegal_moves_are_rejected():
    state = rules.new_game("othello")
    with pytest.raises(IllegalMove) as taken:
        rules.apply(state, "X", {"index": 27})
    assert taken.value.code == "cell_taken"

    with pytest.raises(IllegalMove) as no_flip:
        rules.apply(state, "X", {"index": 0})
    assert no_flip.value.code == "illegal_move"

    with pytest.raises(IllegalMove) as turn:
        rules.apply(state, "O", {"index": 20})
    assert turn.value.code == "not_your_turn"

    with pytest.raises(IllegalMove) as outside:
        rules.apply(state, "X", {"index": 64})
    assert outside.value.code == "out_of_range"


def test_a_side_with_no_move_passes_back():
    board = [None] * 64
    board[0] = "O"
    board[1] = "X"
    board[2] = "X"
    # O can play at 3 and flip both X discs. X has no legal move here.
    assert sorted(othello.flips(board, 3, "O")) == [1, 2]
    assert othello.legal_moves(board, "O") == [3]
    assert othello.legal_moves(board, "X") == []
    turn, passed, result = othello.settle(board, "O")
    assert turn == "O"
    assert passed is True
    assert result["status"] == "playing"


def test_no_move_for_either_side_ends_by_disc_count():
    board = ["X"] * 63 + ["O"]
    assert othello.has_moves(board, "X") is False
    assert othello.has_moves(board, "O") is False
    turn, passed, result = othello.settle(board, "X")
    assert passed is False
    assert result == {"status": "won", "winner": "X", "line": None}
    assert turn == "O"


def test_two_opening_moves_keep_the_counts_level():
    state = rules.new_game("othello")
    state = rules.apply(state, "X", {"index": 19})
    state = rules.apply(state, "O", {"index": 34})
    assert state["moves"] == 2
    assert othello.disc_counts(state["board"]) == {"X": 3, "O": 3}
    assert state["turn"] == "X"
    assert state["result"]["status"] == "playing"
