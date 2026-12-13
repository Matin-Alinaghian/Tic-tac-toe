import { describe, expect, test } from 'bun:test';
import {
  applyOthelloMove,
  chooseOthelloMove,
  createOthelloBoard,
  discCounts,
  flipsFor,
  hasMoves,
  legalMoves,
  othelloOutcome,
} from './othello';

describe('othello setup', () => {
  test('starts with two discs each and four legal moves for X', () => {
    const board = createOthelloBoard();
    expect(discCounts(board)).toEqual({ X: 2, O: 2 });
    expect(legalMoves(board, 'X').sort((a, b) => a - b)).toEqual([19, 26, 37, 44]);
    expect(legalMoves(board, 'O').sort((a, b) => a - b)).toEqual([20, 29, 34, 43]);
  });

  test('rejects a cell with no capture', () => {
    const board = createOthelloBoard();
    expect(flipsFor(board, 0, 'X')).toEqual([]);
    expect(applyOthelloMove(board, 0, 'X')).toBeNull();
    expect(applyOthelloMove(board, 27, 'X')).toBeNull();
  });
});

describe('othello moves', () => {
  test('a move flips the trapped disc', () => {
    const board = createOthelloBoard();
    const applied = applyOthelloMove(board, 19, 'X');
    expect(applied).not.toBeNull();
    expect(applied?.flipped).toEqual([27]);
    expect(applied?.board[19]).toBe('X');
    expect(applied?.board[27]).toBe('X');
    expect(discCounts(applied!.board)).toEqual({ X: 4, O: 1 });
    // The input board is untouched.
    expect(board[19]).toBeNull();
    expect(board[27]).toBe('O');
  });

  test('another opening move flips its own line', () => {
    const board = createOthelloBoard();
    const applied = applyOthelloMove(board, 44, 'X');
    expect(applied?.flipped).toEqual([36]);
    expect(discCounts(applied!.board)).toEqual({ X: 4, O: 1 });
  });
});

describe('othello end state', () => {
  test('counts decide the winner', () => {
    const board = createOthelloBoard();
    expect(othelloOutcome(board)).toEqual({ status: 'draw', winner: null });

    const won = board.slice();
    won[0] = 'X';
    expect(othelloOutcome(won)).toEqual({ status: 'won', winner: 'X' });

    const lost = board.slice();
    lost[0] = 'O';
    expect(othelloOutcome(lost)).toEqual({ status: 'won', winner: 'O' });
  });

  test('both sides have a move on the opening board', () => {
    const board = createOthelloBoard();
    expect(hasMoves(board, 'X')).toBe(true);
    expect(hasMoves(board, 'O')).toBe(true);
  });
});

describe('othello AI', () => {
  test('every level returns a legal move', () => {
    const board = createOthelloBoard();
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      const move = chooseOthelloMove(board, 'X', level);
      expect(move).not.toBeNull();
      expect(legalMoves(board, 'X')).toContain(move as number);
    }
  });

  test('returns null when the player has no move', () => {
    const board = createOthelloBoard();
    // X has moves, but an empty board has none for either side.
    const empty = Array(64).fill(null);
    expect(chooseOthelloMove(empty, 'X', 'hard')).toBeNull();
    expect(legalMoves(board, 'X').length).toBeGreaterThan(0);
  });
});
