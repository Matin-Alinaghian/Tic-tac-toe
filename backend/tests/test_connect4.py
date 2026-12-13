import pytest

from app.games import connect4, rules
from app.games.engine import IllegalMove


def test_new_state_is_empty_and_x_starts():
    state = rules.new_game("connect4")
    assert state["kind"] == "connect4"
    assert state["turn"] == "X"
    assert len(state["board"]) == 42
    assert connect4.legal_columns(state["board"]) == list(range(7))
    assert connect4.drop_row(state["board"], 3) == 5


def test_a_disc_falls_to_the_lowest_row():
    state = rules.new_game("connect4")
    first = rules.apply(state, "X", {"index": 3})
    assert first["board"][5 * 7 + 3] == "X"
    assert first["turn"] == "O"
    second = rules.apply(first, "O", {"index": 3})
    assert second["board"][4 * 7 + 3] == "O"
    assert second["board"][5 * 7 + 3] == "X"


def test_illegal_moves_are_rejected():
    state = rules.new_game("connect4")
    with pytest.raises(IllegalMove) as column:
        rules.apply(state, "X", {"index": 7})
    assert column.value.code == "out_of_range"

    with pytest.raises(IllegalMove) as turn:
        rules.apply(state, "O", {"index": 0})
    assert turn.value.code == "not_your_turn"

    full = state["board"].copy()
    for row in range(6):
        full[row * 7 + 0] = "X"
    state = {**state, "board": full}
    with pytest.raises(IllegalMove) as taken:
        rules.apply(state, "X", {"index": 0})
    assert taken.value.code == "column_full"


def test_horizontal_and_diagonal_wins():
    board = [None] * 42
    for column in range(4):
        board[5 * 7 + column] = "X"
    assert connect4.evaluate(board)["winner"] == "X"

    diagonal = [None] * 42
    for offset in range(4):
        diagonal[(5 - offset) * 7 + offset] = "O"
    result = connect4.evaluate(diagonal)
    assert result["status"] == "won"
    assert result["winner"] == "O"


def test_a_finished_state_refuses_more_moves():
    state = rules.new_game("connect4")
    for column in (0, 0, 1, 1, 2, 2, 3):
        state = rules.apply(state, state["turn"], {"index": column})
    assert state["result"]["status"] == "won"
    assert state["result"]["winner"] == "X"
    with pytest.raises(IllegalMove) as over:
        rules.apply(state, "O", {"index": 4})
    assert over.value.code == "game_over"
