/**
 * Ultimate Tic-Tac-Toe: nine 3x3 boards. The cell you play sends your rival
 * to the matching sub-board. A player wins by taking three sub-boards in a row.
 *
 * Pure logic. The server mirrors this file (backend/app/games/ultimate.py),
 * so both sides agree on every rule.
 */
import { evaluate, CLASSIC_RULES, findImmediateWin, otherPlayer, type Player } from './engine';

export type SubResult = 'playing' | 'X' | 'O' | 'draw';

export interface UltimateState {
  /** 9 sub-boards, each 9 cells, in reading order. */
  boards: (Player | null)[][];
  /** Winner of each sub-board, or 'draw', or 'playing'. */
  subResults: SubResult[];
  /** Sub-board the next move must be played in, or null when free choice. */
  activeBoard: number | null;
  turn: Player;
  moveCount: number;
}

export interface UltimateResult {
  status: 'playing' | 'won' | 'draw';
  winner: Player | null;
  line: number[] | null;
  /** Sub-board indexes that form the winning trio. */
  boardsLine: number[] | null;
}

const META_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createUltimate(starter: Player = 'X'): UltimateState {
  return {
    boards: Array.from({ length: 9 }, () => Array<Player | null>(9).fill(null)),
    subResults: Array<SubResult>(9).fill('playing'),
    activeBoard: null,
    turn: starter,
    moveCount: 0,
  };
}

/** Which sub-board must be played next (null = any open board). */
export function allowedBoards(state: UltimateState): number[] {
  if (state.activeBoard !== null && isBoardPlayable(state, state.activeBoard)) {
    return [state.activeBoard];
  }
  const open: number[] = [];
  for (let i = 0; i < 9; i += 1) if (isBoardPlayable(state, i)) open.push(i);
  return open;
}

export function isBoardPlayable(state: UltimateState, board: number): boolean {
  return state.subResults[board] === 'playing';
}

export function isLegalMove(state: UltimateState, board: number, cell: number): boolean {
  if (board < 0 || board > 8 || cell < 0 || cell > 8) return false;
  if (evaluateUltimate(state).status !== 'playing') return false;
  if (!allowedBoards(state).includes(board)) return false;
  return state.boards[board][cell] === null;
}

export function evaluateUltimate(state: UltimateState): UltimateResult {
  for (const trio of META_LINES) {
    const first = state.subResults[trio[0]];
    if (first !== 'X' && first !== 'O') continue;
    if (state.subResults[trio[1]] === first && state.subResults[trio[2]] === first) {
      return { status: 'won', winner: first, line: null, boardsLine: [...trio] };
    }
  }
  const finished = state.subResults.every((r) => r !== 'playing');
  if (finished) return { status: 'draw', winner: null, line: null, boardsLine: null };
  return { status: 'playing', winner: null, line: null, boardsLine: null };
}

export type UltimateMoveOutcome =
  | { ok: true; state: UltimateState; result: UltimateResult; lastMove: { board: number; cell: number } }
  | { ok: false; error: 'illegal_move' | 'game_over' };

export function applyUltimateMove(
  state: UltimateState,
  board: number,
  cell: number,
  player: Player = state.turn,
): UltimateMoveOutcome {
  if (evaluateUltimate(state).status !== 'playing') return { ok: false, error: 'game_over' };
  if (player !== state.turn) return { ok: false, error: 'game_over' };
  if (!isLegalMove(state, board, cell)) return { ok: false, error: 'illegal_move' };

  const boards = state.boards.map((b) => b.slice());
  boards[board][cell] = player;
  const subResults = state.subResults.slice();

  const sub = evaluate(boards[board], CLASSIC_RULES);
  if (sub.status === 'won') subResults[board] = sub.winner as Player;
  else if (sub.status === 'draw') subResults[board] = 'draw';

  const next: UltimateState = {
    boards,
    subResults,
    activeBoard: cell,
    turn: otherPlayer(player),
    moveCount: state.moveCount + 1,
  };

  const result = evaluateUltimate(next);
  return { ok: true, state: next, result, lastMove: { board, cell } };
}

/** Flatten to `[board, cell]` pairs for every empty legal slot. */
export function legalMoves(state: UltimateState): Array<{ board: number; cell: number }> {
  const moves: Array<{ board: number; cell: number }> = [];
  for (const board of allowedBoards(state)) {
    for (let cell = 0; cell < 9; cell += 1) {
      if (state.boards[board][cell] === null) moves.push({ board, cell });
    }
  }
  return moves;
}

/** Heuristic evaluation from X's point of view, used by the AI and the server. */
export function scoreUltimate(state: UltimateState, me: Player): number {
  const result = evaluateUltimate(state);
  if (result.status === 'won') return result.winner === me ? 1000 : -1000;

  let score = 0;
  for (const trio of META_LINES) {
    let mine = 0;
    let theirs = 0;
    for (const b of trio) {
      if (state.subResults[b] === me) mine += 1;
      else if (state.subResults[b] !== 'draw' && state.subResults[b] !== 'playing') theirs += 1;
    }
    if (mine && !theirs) score += mine * 12;
    if (theirs && !mine) score -= theirs * 12;
  }

  for (let b = 0; b < 9; b += 1) {
    if (state.subResults[b] !== 'playing') continue;
    const board = state.boards[b];
    for (let c = 0; c < 9; c += 1) {
      if (board[c] === me) score += 1;
      else if (board[c] !== null) score -= 1;
    }
  }
  return score;
}

/** True when the player can win a sub-board right now and that board matters. */
export function ultimateTacticalMove(state: UltimateState, me: Player, board: number): number | null {
  const win = findImmediateWin(state.boards[board], me, CLASSIC_RULES);
  return win ? win.move : null;
}
