import { describe, expect, test } from 'bun:test';
import {
  applyMove,
  availableMoves,
  CLASSIC_RULES,
  createBoard,
  evaluate,
  findImmediateWin,
  RULES_4X4,
  RULES_5X5,
  turnAt,
  winningLines,
} from './engine';

describe('board setup', () => {
  test('3x3 has 9 cells and 8 winning lines', () => {
    expect(createBoard(CLASSIC_RULES)).toHaveLength(9);
    expect(winningLines(CLASSIC_RULES)).toHaveLength(8);
  });

  test('4x4 needs 4 in a row', () => {
    expect(winningLines(RULES_4X4).every((l) => l.length === 4)).toBe(true);
  });

  test('5x5 lines are 4 long', () => {
    // 10 horizontal + 10 vertical + 4 + 4 diagonal
    expect(winningLines(RULES_5X5)).toHaveLength(28);
  });
});

describe('moves', () => {
  test('valid move fills the cell and switches result', () => {
    const out = applyMove(createBoard(CLASSIC_RULES), 4, 'X', CLASSIC_RULES);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.board[4]).toBe('X');
    expect(out.result.status).toBe('playing');
  });

  test('occupied cell is rejected', () => {
    const first = applyMove(createBoard(CLASSIC_RULES), 0, 'X', CLASSIC_RULES);
    if (!first.ok) throw new Error('setup');
    const second = applyMove(first.board, 0, 'O', CLASSIC_RULES);
    expect(second).toEqual({ ok: false, error: 'cell_taken' });
  });

  test('out of range and wrong turn are rejected', () => {
    const board = createBoard(CLASSIC_RULES);
    expect(applyMove(board, 9, 'X', CLASSIC_RULES)).toEqual({ ok: false, error: 'out_of_range' });
    expect(applyMove(board, -1, 'X', CLASSIC_RULES)).toEqual({ ok: false, error: 'out_of_range' });
    expect(applyMove(board, 0, 'O', CLASSIC_RULES, 'X')).toEqual({
      ok: false,
      error: 'not_your_turn',
    });
  });

  test('input board is not mutated', () => {
    const board = createBoard(CLASSIC_RULES);
    applyMove(board, 4, 'X', CLASSIC_RULES);
    expect(board[4]).toBeNull();
  });
});

describe('win detection', () => {
  const cases: Array<[string, number[]]> = [
    ['top row', [0, 1, 2]],
    ['middle row', [3, 4, 5]],
    ['bottom row', [6, 7, 8]],
    ['left column', [0, 3, 6]],
    ['centre column', [1, 4, 7]],
    ['right column', [2, 5, 8]],
    ['main diagonal', [0, 4, 8]],
    ['anti diagonal', [2, 4, 6]],
  ];

  for (const [name, line] of cases) {
    test(`detects ${name}`, () => {
      const board = createBoard(CLASSIC_RULES);
      for (const i of line) board[i] = 'O';
      const result = evaluate(board, CLASSIC_RULES);
      expect(result.status).toBe('won');
      expect(result.winner).toBe('O');
      expect(result.line?.sort()).toEqual([...line].sort());
    });
  }

  test('split marks are not a win', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'X';
    board[1] = 'O';
    board[2] = 'X';
    expect(evaluate(board, CLASSIC_RULES).status).toBe('playing');
  });

  test('full board without a line is a draw', () => {
    const board = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'] as const;
    expect(evaluate([...board], CLASSIC_RULES)).toEqual({
      status: 'draw',
      winner: null,
      line: null,
    });
  });

  test('no moves accepted after the game ends', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'X';
    board[1] = 'X';
    board[2] = 'X';
    expect(applyMove(board, 5, 'O', CLASSIC_RULES)).toEqual({ ok: false, error: 'game_over' });
  });

  test('4x4 row of three is not enough', () => {
    const board = createBoard(RULES_4X4);
    board[0] = 'X';
    board[1] = 'X';
    board[2] = 'X';
    expect(evaluate(board, RULES_4X4).status).toBe('playing');
    board[3] = 'X';
    expect(evaluate(board, RULES_4X4).status).toBe('won');
  });
});

describe('helpers', () => {
  test('availableMoves lists empty cells only', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'X';
    board[4] = 'O';
    expect(availableMoves(board)).toEqual([1, 2, 3, 5, 6, 7, 8]);
  });

  test('findImmediateWin completes a line', () => {
    const board = createBoard(CLASSIC_RULES);
    board[3] = 'O';
    board[4] = 'O';
    expect(findImmediateWin(board, 'O', CLASSIC_RULES)?.move).toBe(5);
    expect(findImmediateWin(board, 'X', CLASSIC_RULES)).toBeNull();
  });

  test('turnAt alternates from the starter', () => {
    expect(turnAt(0, 'O')).toBe('O');
    expect(turnAt(1, 'O')).toBe('X');
    expect(turnAt(2, 'O')).toBe('O');
  });
});
