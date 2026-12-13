/**
 * Othello (Reversi) engine. Pure functions only — no UI, no React, no I/O.
 *
 * Board is a flat 8×8 list of 64 cells. `X` plays the dark discs and moves
 * first, `O` plays the light discs. A move is legal only when it flips at
 * least one rival disc.
 */
import { otherPlayer, type Cell, type Player } from './engine';

export const OTHELLO_SIZE = 8;
export const OTHELLO_CELLS = OTHELLO_SIZE * OTHELLO_SIZE;

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

export function createOthelloBoard(): Cell[] {
  const board = Array<Cell>(OTHELLO_CELLS).fill(null);
  // Standard opening: O at d4/e5, X at e4/d5.
  board[27] = 'O';
  board[28] = 'X';
  board[35] = 'X';
  board[36] = 'O';
  return board;
}

function inside(row: number, col: number): boolean {
  return row >= 0 && row < OTHELLO_SIZE && col >= 0 && col < OTHELLO_SIZE;
}

/** Indexes of rival discs that `player` would flip by playing at `index`. */
export function flipsFor(board: readonly Cell[], index: number, player: Player): number[] {
  if (!Number.isInteger(index) || index < 0 || index >= OTHELLO_CELLS) return [];
  if (board[index] !== null) return [];

  const row = Math.floor(index / OTHELLO_SIZE);
  const col = index % OTHELLO_SIZE;
  const foe = otherPlayer(player);
  const flips: number[] = [];

  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr;
    let c = col + dc;
    const line: number[] = [];
    while (inside(r, c) && board[r * OTHELLO_SIZE + c] === foe) {
      line.push(r * OTHELLO_SIZE + c);
      r += dr;
      c += dc;
    }
    if (line.length > 0 && inside(r, c) && board[r * OTHELLO_SIZE + c] === player) {
      flips.push(...line);
    }
  }

  return flips;
}

/** Every legal cell for `player`, in board order. */
export function legalMoves(board: readonly Cell[], player: Player): number[] {
  const moves: number[] = [];
  for (let index = 0; index < OTHELLO_CELLS; index += 1) {
    if (board[index] !== null) continue;
    if (flipsFor(board, index, player).length > 0) moves.push(index);
  }
  return moves;
}

export function hasMoves(board: readonly Cell[], player: Player): boolean {
  for (let index = 0; index < OTHELLO_CELLS; index += 1) {
    if (board[index] === null && flipsFor(board, index, player).length > 0) return true;
  }
  return false;
}

export interface OthelloMoveResult {
  board: Cell[];
  flipped: number[];
}

/** Place a disc and flip every captured line. Returns null for an illegal move. */
export function applyOthelloMove(
  board: readonly Cell[],
  index: number,
  player: Player,
): OthelloMoveResult | null {
  const flipped = flipsFor(board, index, player);
  if (flipped.length === 0) return null;

  const next = board.slice();
  next[index] = player;
  for (const captured of flipped) next[captured] = player;
  return { board: next, flipped };
}

export function discCounts(board: readonly Cell[]): { X: number; O: number } {
  let X = 0;
  let O = 0;
  for (const cell of board) {
    if (cell === 'X') X += 1;
    else if (cell === 'O') O += 1;
  }
  return { X, O };
}

/** Final result by disc count. Call only when neither side can move. */
export function othelloOutcome(board: readonly Cell[]): {
  status: 'won' | 'draw';
  winner: Player | null;
} {
  const { X, O } = discCounts(board);
  if (X === O) return { status: 'draw', winner: null };
  return { status: 'won', winner: X > O ? 'X' : 'O' };
}

/* ------------------------------------------------------------------- AI */

/** Classic corner-heavy positional table, written for the player to move. */
const WEIGHTS: number[] = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

function positionalScore(board: readonly Cell[], me: Player): number {
  let score = 0;
  for (let index = 0; index < OTHELLO_CELLS; index += 1) {
    const cell = board[index];
    if (!cell) continue;
    score += cell === me ? WEIGHTS[index] : -WEIGHTS[index];
  }
  return score;
}

function evaluateOthello(board: readonly Cell[], me: Player): number {
  const foe = otherPlayer(me);
  const mine = legalMoves(board, me).length;
  const theirs = legalMoves(board, foe).length;
  const { X, O } = discCounts(board);
  const discs = me === 'X' ? X - O : O - X;
  return positionalScore(board, me) + (mine - theirs) * 14 + discs * 2;
}

function terminalScore(board: readonly Cell[], me: Player): number {
  const { X, O } = discCounts(board);
  const diff = me === 'X' ? X - O : O - X;
  return diff * 1000;
}

let nodes = 0;

function search(
  board: Cell[],
  me: Player,
  turn: Player,
  depth: number,
  alpha: number,
  beta: number,
  budget: number,
): number {
  nodes += 1;
  if (nodes > budget) return evaluateOthello(board, me);

  const moves = legalMoves(board, turn);
  if (moves.length === 0) {
    if (!hasMoves(board, otherPlayer(turn))) return terminalScore(board, me);
    return search(board, me, otherPlayer(turn), depth - 1, alpha, beta, budget);
  }
  if (depth <= 0) return evaluateOthello(board, me);

  const maximizing = turn === me;
  let value = maximizing ? -Infinity : Infinity;

  // Try the most valuable squares first, so alpha-beta cuts more branches.
  const ordered = [...moves].sort((a, b) => WEIGHTS[b] - WEIGHTS[a]);

  for (const move of ordered) {
    const flipped = flipsFor(board, move, turn);
    board[move] = turn;
    for (const captured of flipped) board[captured] = turn;

    const score = search(
      board,
      me,
      otherPlayer(turn),
      depth - 1,
      alpha,
      beta,
      budget,
    );

    board[move] = null;
    for (const captured of flipped) board[captured] = otherPlayer(turn);

    if (maximizing) {
      value = Math.max(value, score);
      alpha = Math.max(alpha, value);
    } else {
      value = Math.min(value, score);
      beta = Math.min(beta, value);
    }
    if (beta <= alpha) break;
  }

  return value;
}

export type OthelloDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

/** Pick a move for `me`. Null when no legal move exists (the turn passes). */
export function chooseOthelloMove(
  board: readonly Cell[],
  me: Player,
  difficulty: OthelloDifficulty,
): number | null {
  const moves = legalMoves(board, me);
  if (moves.length === 0) return null;

  if (difficulty === 'easy') {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  if (difficulty === 'medium') {
    let best: number = moves[0];
    let bestScore = -Infinity;
    for (const move of moves) {
      const applied = applyOthelloMove(board, move, me);
      if (!applied) continue;
      // Corners are stable forever; X-squares hand the corner away.
      const cornerBonus = WEIGHTS[move];
      const score =
        cornerBonus +
        positionalScore(applied.board, me) * 0.4 +
        (legalMoves(applied.board, otherPlayer(me)).length === 0 ? 200 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }
    return best;
  }

  nodes = 0;
  const depth = difficulty === 'expert' ? 5 : 3;
  const budget = difficulty === 'expert' ? 120_000 : 25_000;
  let bestScore = -Infinity;
  let bestMoves: number[] = [];

  for (const move of moves) {
    const applied = applyOthelloMove(board, move, me);
    if (!applied) continue;
    const score = search(
      applied.board.slice(),
      me,
      otherPlayer(me),
      depth - 1,
      -Infinity,
      Infinity,
      budget,
    );
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  if (bestMoves.length === 0) return moves[0];
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
