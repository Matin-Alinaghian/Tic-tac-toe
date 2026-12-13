/**
 * Connect Four engine. Pure functions only — no UI, no React, no I/O.
 *
 * The board is 7 columns × 6 rows stored as one flat list. Row 0 is the top
 * row, so index = row * 7 + column. A move is a column number; the disc falls
 * to the lowest empty cell in that column.
 */
import { otherPlayer, type Cell, type GameResult, type Player } from './engine';

export const CONNECT_COLS = 7;
export const CONNECT_ROWS = 6;
export const CONNECT_CELLS = CONNECT_COLS * CONNECT_ROWS;

/** All 4-cell lines: horizontal, vertical and both diagonals. */
const LINES: number[][] = (() => {
  const lines: number[][] = [];
  for (let row = 0; row < CONNECT_ROWS; row += 1) {
    for (let col = 0; col < CONNECT_COLS; col += 1) {
      for (const [dr, dc] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1],
      ] as const) {
        const endRow = row + dr * 3;
        const endCol = col + dc * 3;
        if (endRow < 0 || endRow >= CONNECT_ROWS || endCol < 0 || endCol >= CONNECT_COLS) continue;
        const line: number[] = [];
        for (let k = 0; k < 4; k += 1) line.push((row + dr * k) * CONNECT_COLS + (col + dc * k));
        lines.push(line);
      }
    }
  }
  return lines;
})();

export function createConnectBoard(): Cell[] {
  return Array<Cell>(CONNECT_CELLS).fill(null);
}

/** Lowest empty row in a column, or -1 when the column is full. */
export function dropRow(board: readonly Cell[], column: number): number {
  if (!Number.isInteger(column) || column < 0 || column >= CONNECT_COLS) return -1;
  for (let row = CONNECT_ROWS - 1; row >= 0; row -= 1) {
    if (board[row * CONNECT_COLS + column] === null) return row;
  }
  return -1;
}

export function legalColumns(board: readonly Cell[]): number[] {
  const columns: number[] = [];
  for (let column = 0; column < CONNECT_COLS; column += 1) {
    if (dropRow(board, column) >= 0) columns.push(column);
  }
  return columns;
}

export function evaluateConnect4(board: readonly Cell[]): GameResult {
  for (const line of LINES) {
    const first = board[line[0]];
    if (!first) continue;
    if (board[line[1]] === first && board[line[2]] === first && board[line[3]] === first) {
      return { status: 'won', winner: first, line: [...line] };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { status: 'draw', winner: null, line: null };
  }
  return { status: 'playing', winner: null, line: null };
}

export interface DropResult {
  board: Cell[];
  /** Flat index of the new disc. */
  index: number;
  result: GameResult;
}

export function applyDrop(
  board: readonly Cell[],
  column: number,
  player: Player,
): DropResult | null {
  const row = dropRow(board, column);
  if (row < 0) return null;
  const index = row * CONNECT_COLS + column;
  const next = board.slice();
  next[index] = player;
  return { board: next, index, result: evaluateConnect4(next) };
}

/* ------------------------------------------------------------------- AI */

const ORDER: number[] = [3, 2, 4, 1, 5, 0, 6];

function windowScore(board: readonly Cell[], me: Player): number {
  const foe = otherPlayer(me);
  let score = 0;
  for (const line of LINES) {
    let mine = 0;
    let theirs = 0;
    for (const index of line) {
      if (board[index] === me) mine += 1;
      else if (board[index] === foe) theirs += 1;
    }
    if (mine > 0 && theirs > 0) continue;
    if (mine === 3) score += 55;
    else if (mine === 2) score += 8;
    else if (theirs === 3) score -= 65;
    else if (theirs === 2) score -= 9;
  }
  // The centre column opens the most lines.
  for (let row = 0; row < CONNECT_ROWS; row += 1) {
    const cell = board[row * CONNECT_COLS + 3];
    if (cell === me) score += 6;
    else if (cell === foe) score -= 6;
  }
  return score;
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
  const result = evaluateConnect4(board);
  if (result.status === 'won') {
    return result.winner === me ? 100_000 + depth : -100_000 - depth;
  }
  if (result.status === 'draw') return 0;
  if (depth <= 0 || nodes > budget) return windowScore(board, me);

  const maximizing = turn === me;
  let value = maximizing ? -Infinity : Infinity;

  for (const column of ORDER) {
    const row = dropRow(board, column);
    if (row < 0) continue;
    const index = row * CONNECT_COLS + column;
    board[index] = turn;
    const score = search(board, me, otherPlayer(turn), depth - 1, alpha, beta, budget);
    board[index] = null;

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

export function chooseConnect4Move(
  board: readonly Cell[],
  me: Player,
  difficulty: 'easy' | 'medium' | 'hard' | 'expert',
): number | null {
  const columns = legalColumns(board);
  if (columns.length === 0) return null;
  if (difficulty === 'easy') return columns[Math.floor(Math.random() * columns.length)];

  // Win now, then block a rival win. Medium stops here.
  for (const column of ORDER) {
    if (!columns.includes(column)) continue;
    const probe = applyDrop(board, column, me);
    if (probe?.result.status === 'won') return column;
  }
  for (const column of ORDER) {
    if (!columns.includes(column)) continue;
    const probe = applyDrop(board, column, otherPlayer(me));
    if (probe?.result.status === 'won') return column;
  }
  if (difficulty === 'medium') {
    let best = columns[0];
    let bestScore = -Infinity;
    for (const column of ORDER) {
      if (!columns.includes(column)) continue;
      const probe = applyDrop(board, column, me);
      if (!probe) continue;
      const score = windowScore(probe.board, me) + (3 - Math.abs(3 - column)) * 4;
      if (score > bestScore) {
        bestScore = score;
        best = column;
      }
    }
    return best;
  }

  nodes = 0;
  const depth = difficulty === 'expert' ? 7 : 5;
  const budget = difficulty === 'expert' ? 220_000 : 90_000;
  let bestScore = -Infinity;
  let bestColumns: number[] = [];

  for (const column of ORDER) {
    if (!columns.includes(column)) continue;
    const row = dropRow(board, column);
    if (row < 0) continue;
    const next = board.slice();
    next[row * CONNECT_COLS + column] = me;
    const score = search(next, me, otherPlayer(me), depth - 1, -Infinity, Infinity, budget);
    if (score > bestScore) {
      bestScore = score;
      bestColumns = [column];
    } else if (score === bestScore) {
      bestColumns.push(column);
    }
  }

  if (bestColumns.length === 0) return columns[0];
  return bestColumns[Math.floor(Math.random() * bestColumns.length)];
}
