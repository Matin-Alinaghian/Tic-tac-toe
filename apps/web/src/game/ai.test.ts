import { describe, expect, test } from 'bun:test';
import {
  applyMove,
  CLASSIC_RULES,
  createBoard,
  evaluate,
  type Board,
  type Player,
} from './engine';
import { chooseMove, chooseUltimateMove } from './ai';
import {
  allowedBoards,
  applyUltimateMove,
  createUltimate,
  evaluateUltimate,
  legalMoves,
  type UltimateState,
} from './ultimate';

/** Play one 3x3 game. `other` takes wins, then blocks, then plays randomly. */
function playGame(difficulty: 'hard' | 'expert', aiStarts: boolean): 'ai' | 'other' | 'draw' {
  let board: Board = createBoard(CLASSIC_RULES);
  const ai: Player = 'X';
  const human: Player = 'O';
  let turn: Player = aiStarts ? ai : human;

  for (let i = 0; i < 9; i += 1) {
    if (turn === ai) {
      const move = chooseMove(board, ai, CLASSIC_RULES, { difficulty });
      expect(move).not.toBeNull();
      const out = applyMove(board, move as number, ai, CLASSIC_RULES);
      if (!out.ok) throw new Error(out.error);
      board = out.board;
    } else {
      const empty = board.map((c, idx) => (c === null ? idx : -1)).filter((i) => i >= 0);
      let move = empty[Math.floor(Math.random() * empty.length)];
      for (const idx of empty) {
        const probe = board.slice();
        probe[idx] = human;
        if (evaluate(probe, CLASSIC_RULES).winner === human) move = idx;
      }
      const out = applyMove(board, move, human, CLASSIC_RULES);
      if (!out.ok) throw new Error(out.error);
      board = out.board;
    }
    const result = evaluate(board, CLASSIC_RULES);
    if (result.status === 'won') return result.winner === ai ? 'ai' : 'other';
    if (result.status === 'draw') return 'draw';
    turn = turn === ai ? human : ai;
  }
  return 'draw';
}

describe('unbeatable 3x3 play', () => {
  for (const difficulty of ['hard', 'expert'] as const) {
    test(`${difficulty} never loses in 60 games (both seats)`, () => {
      for (let game = 0; game < 60; game += 1) {
        const outcome = playGame(difficulty, game % 2 === 0);
        expect(outcome).not.toBe('other');
      }
    });
  }

  test('hard AI takes the immediate win', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'X';
    board[1] = 'X';
    board[4] = 'O';
    board[5] = 'O';
    expect(chooseMove(board, 'X', CLASSIC_RULES, { difficulty: 'hard' })).toBe(2);
  });

  test('hard AI blocks an immediate threat', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'O';
    board[1] = 'O';
    board[4] = 'X';
    expect(chooseMove(board, 'X', CLASSIC_RULES, { difficulty: 'hard' })).toBe(2);
  });

  test('easy AI still returns a legal move', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'X';
    const move = chooseMove(board, 'O', CLASSIC_RULES, { difficulty: 'easy' });
    expect(move).not.toBeNull();
    expect(board[move as number]).toBeNull();
  });

  test('no move on a finished board', () => {
    const board = createBoard(CLASSIC_RULES);
    board[0] = 'X';
    board[1] = 'X';
    board[2] = 'X';
    expect(chooseMove(board, 'O', CLASSIC_RULES, { difficulty: 'hard' })).toBeNull();
  });

  test('4x4 and 5x5 always produce a legal move', () => {
    for (const rules of [
      { size: 4, winLength: 4 },
      { size: 5, winLength: 4 },
    ]) {
      const board = createBoard(rules);
      board[0] = 'O';
      board[1] = 'O';
      board[2] = 'O';
      const move = chooseMove(board, 'X', rules, { difficulty: 'hard' });
      expect(move).not.toBeNull();
      expect(board[move as number]).toBeNull();
    }
  });
});

describe('ultimate rules', () => {
  test('first move is free, next move is forced into the matching sub-board', () => {
    const state = createUltimate('X');
    const first = applyUltimateMove(state, 4, 4);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.state.activeBoard).toBe(4);
    expect(allowedBoards(first.state)).toEqual([4]);
    expect(legalMoves(first.state).every((m) => m.board === 4)).toBe(true);
  });

  test('illegal cross-board move is rejected', () => {
    const state = createUltimate('X');
    const first = applyUltimateMove(state, 4, 4);
    if (!first.ok) throw new Error('setup');
    expect(applyUltimateMove(first.state, 8, 0)).toEqual({ ok: false, error: 'illegal_move' });
  });

  test('meta line of three sub-board wins ends the match', () => {
    const state = createUltimate('X');
    const crafted: UltimateState = {
      ...state,
      subResults: ['X', 'X', 'X', 'O', 'draw', 'playing', 'playing', 'playing', 'playing'],
    };
    expect(evaluateUltimate(crafted).winner).toBe('X');
  });

  test('random legal play never breaks an invariant', () => {
    let state = createUltimate('X');
    let guard = 0;
    while (evaluateUltimate(state).status === 'playing' && guard < 400) {
      guard += 1;
      const allowed = allowedBoards(state);
      const moves = legalMoves(state);
      expect(moves.length).toBeGreaterThan(0);
      for (const move of moves) expect(allowed).toContain(move.board);
      const move = moves[Math.floor(Math.random() * moves.length)];
      const out = applyUltimateMove(state, move.board, move.cell);
      if (!out.ok) throw new Error(out.error);
      state = out.state;
    }
    expect(guard).toBeLessThan(400);
  });

  test('AI only returns legal moves and finishes its own sub-board', () => {
    let state = createUltimate('X');
    state = {
      ...state,
      boards: [['X', 'X', null, 'O', 'O', null, null, null, null], ...state.boards.slice(1)],
      subResults: ['playing', ...state.subResults.slice(1)],
      activeBoard: 0,
      turn: 'X',
    };
    const move = chooseUltimateMove(state, { difficulty: 'hard' });
    expect(move).toEqual({ board: 0, cell: 2 });
  });
});
