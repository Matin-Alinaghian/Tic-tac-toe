import { describe, expect, test } from 'bun:test';
import {
  CONNECT_COLS,
  applyDrop,
  chooseConnect4Move,
  createConnectBoard,
  dropRow,
  evaluateConnect4,
  legalColumns,
} from './connect4';
import type { Cell } from './engine';

function boardWith(cells: Array<[number, number, 'X' | 'O']>): Cell[] {
  const board = createConnectBoard();
  for (const [row, column, mark] of cells) board[row * CONNECT_COLS + column] = mark;
  return board;
}

describe('connect four setup', () => {
  test('the board is empty and every column accepts a disc', () => {
    const board = createConnectBoard();
    expect(board).toHaveLength(42);
    expect(legalColumns(board)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(dropRow(board, 0)).toBe(5);
    expect(dropRow(board, 9)).toBe(-1);
  });

  test('a disc falls to the lowest empty row', () => {
    let board = createConnectBoard();
    const first = applyDrop(board, 3, 'X');
    expect(first).not.toBeNull();
    expect(first?.index).toBe(5 * CONNECT_COLS + 3);
    board = first!.board;
    const second = applyDrop(board, 3, 'O');
    expect(second?.index).toBe(4 * CONNECT_COLS + 3);
    expect(second?.board[5 * CONNECT_COLS + 3]).toBe('X');
  });

  test('a full column rejects the move', () => {
    let board = createConnectBoard();
    for (let i = 0; i < 6; i += 1) {
      const played = applyDrop(board, 0, i % 2 === 0 ? 'X' : 'O');
      expect(played).not.toBeNull();
      board = played!.board;
    }
    expect(dropRow(board, 0)).toBe(-1);
    expect(applyDrop(board, 0, 'X')).toBeNull();
    expect(legalColumns(board)).not.toContain(0);
  });
});

describe('connect four wins', () => {
  test('horizontal four wins', () => {
    const board = boardWith([
      [5, 0, 'X'],
      [5, 1, 'X'],
      [5, 2, 'X'],
      [5, 3, 'X'],
    ]);
    const result = evaluateConnect4(board);
    expect(result.status).toBe('won');
    expect(result.winner).toBe('X');
    expect(result.line).toHaveLength(4);
  });

  test('vertical four wins', () => {
    const board = boardWith([
      [2, 4, 'O'],
      [3, 4, 'O'],
      [4, 4, 'O'],
      [5, 4, 'O'],
    ]);
    expect(evaluateConnect4(board)).toEqual({
      status: 'won',
      winner: 'O',
      line: [2 * 7 + 4, 3 * 7 + 4, 4 * 7 + 4, 5 * 7 + 4],
    });
  });

  test('both diagonals win', () => {
    const rising = boardWith([
      [5, 0, 'X'],
      [4, 1, 'X'],
      [3, 2, 'X'],
      [2, 3, 'X'],
    ]);
    expect(evaluateConnect4(rising).winner).toBe('X');

    const falling = boardWith([
      [2, 0, 'O'],
      [3, 1, 'O'],
      [4, 2, 'O'],
      [5, 3, 'O'],
    ]);
    expect(evaluateConnect4(falling).winner).toBe('O');
  });

  test('three in a row is not a win', () => {
    const board = boardWith([
      [5, 0, 'X'],
      [5, 1, 'X'],
      [5, 2, 'X'],
    ]);
    expect(evaluateConnect4(board).status).toBe('playing');
  });
});

describe('connect four AI', () => {
  test('every level returns a legal column', () => {
    const board = boardWith([
      [5, 3, 'X'],
      [4, 3, 'O'],
    ]);
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      const column = chooseConnect4Move(board, 'X', level);
      expect(column).not.toBeNull();
      expect(legalColumns(board)).toContain(column as number);
    }
  });

  test('it takes an immediate win', () => {
    const board = boardWith([
      [5, 0, 'X'],
      [5, 1, 'X'],
      [5, 2, 'X'],
      [4, 0, 'O'],
      [4, 1, 'O'],
    ]);
    expect(chooseConnect4Move(board, 'X', 'hard')).toBe(3);
  });

  test('it blocks a rival win', () => {
    const board = boardWith([
      [5, 0, 'O'],
      [5, 1, 'O'],
      [5, 2, 'O'],
      [4, 0, 'X'],
      [3, 0, 'X'],
    ]);
    expect(chooseConnect4Move(board, 'X', 'hard')).toBe(3);
  });

  test('no column when the board is full', () => {
    const board = createConnectBoard().map((_, index) => (index % 2 === 0 ? 'X' : 'O')) as Cell[];
    expect(chooseConnect4Move(board, 'X', 'hard')).toBeNull();
  });
});
