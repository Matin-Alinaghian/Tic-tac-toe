/**
 * Core tic-tac-toe engine. Pure functions only — no UI, no React, no I/O.
 *
 * The engine is generic over board size so the same rules code drives
 * 3x3 Classic, 4x4 and 5x5. Ultimate Tic-Tac-Toe lives in `ultimate.ts`
 * and reuses this file for every sub-board.
 */

export type Player = 'X' | 'O';
export type Cell = Player | null;
export type Board = readonly Cell[];

export type Status = 'playing' | 'won' | 'draw';

export interface GameResult {
  status: Status;
  winner: Player | null;
  /** Indexes of the winning cells, or null. */
  line: number[] | null;
}

export interface BoardRules {
  size: number;
  /** How many marks in a row win the game. */
  winLength: number;
}

export const CLASSIC_RULES: BoardRules = { size: 3, winLength: 3 };
export const RULES_4X4: BoardRules = { size: 4, winLength: 4 };
export const RULES_5X5: BoardRules = { size: 5, winLength: 4 };

export const RULES_BY_SIZE: Record<number, BoardRules> = {
  3: CLASSIC_RULES,
  4: RULES_4X4,
  5: RULES_5X5,
};

export function otherPlayer(p: Player): Player {
  return p === 'X' ? 'O' : 'X';
}

export function createBoard(rules: BoardRules): Cell[] {
  return Array<Cell>(rules.size * rules.size).fill(null);
}

export function isInside(index: number, rules: BoardRules): boolean {
  return Number.isInteger(index) && index >= 0 && index < rules.size * rules.size;
}

/** Why `applyMove` refused a move. */
export type MoveError = 'cell_taken' | 'out_of_range' | 'game_over' | 'not_your_turn';

export type MoveOutcome =
  | { ok: true; board: Cell[]; result: GameResult }
  | { ok: false; error: MoveError };

/**
 * Validate and apply a move. Returns a new board; never mutates the input.
 */
export function applyMove(
  board: Board,
  index: number,
  player: Player,
  rules: BoardRules,
  currentTurn: Player = player,
): MoveOutcome {
  const before = evaluate(board, rules);
  if (before.status !== 'playing') return { ok: false, error: 'game_over' };
  if (!isInside(index, rules)) return { ok: false, error: 'out_of_range' };
  if (board[index] !== null) return { ok: false, error: 'cell_taken' };
  if (player !== currentTurn) return { ok: false, error: 'not_your_turn' };

  const next = board.slice();
  next[index] = player;
  return { ok: true, board: next, result: evaluate(next, rules) };
}

export function availableMoves(board: Board): number[] {
  const moves: number[] = [];
  for (let i = 0; i < board.length; i += 1) if (board[i] === null) moves.push(i);
  return moves;
}

/** All winning lines for a rule set. Computed once and cached. */
const lineCache = new Map<string, number[][]>();

export function winningLines(rules: BoardRules): number[][] {
  const key = `${rules.size}:${rules.winLength}`;
  const cached = lineCache.get(key);
  if (cached) return cached;

  const { size, winLength } = rules;
  const lines: number[][] = [];
  const directions: Array<[number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      for (const [dr, dc] of directions) {
        const endRow = row + dr * (winLength - 1);
        const endCol = col + dc * (winLength - 1);
        if (endRow < 0 || endRow >= size || endCol < 0 || endCol >= size) continue;
        const line: number[] = [];
        for (let k = 0; k < winLength; k += 1) {
          line.push((row + dr * k) * size + (col + dc * k));
        }
        lines.push(line);
      }
    }
  }

  lineCache.set(key, lines);
  return lines;
}

export function evaluate(board: Board, rules: BoardRules): GameResult {
  for (const line of winningLines(rules)) {
    const first = board[line[0]];
    if (!first) continue;
    let won = true;
    for (let i = 1; i < line.length; i += 1) {
      if (board[line[i]] !== first) {
        won = false;
        break;
      }
    }
    if (won) return { status: 'won', winner: first, line: [...line] };
  }
  const full = board.every((c) => c !== null);
  if (full) return { status: 'draw', winner: null, line: null };
  return { status: 'playing', winner: null, line: null };
}

/** Find a move that completes a line for `player` immediately, if any. */
export function findImmediateWin(
  board: Board,
  player: Player,
  rules: BoardRules,
): { move: number; line: number[] } | null {
  for (const line of winningLines(rules)) {
    let own = 0;
    let empty = -1;
    let blocked = false;
    for (const idx of line) {
      const cell = board[idx];
      if (cell === player) own += 1;
      else if (cell === null) {
        if (empty !== -1) {
          blocked = true;
          break;
        }
        empty = idx;
      } else {
        blocked = true;
        break;
      }
    }
    if (!blocked && own === line.length - 1 && empty !== -1) {
      return { move: empty, line: [...line] };
    }
  }
  return null;
}

export function turnAt(moveCount: number, starter: Player): Player {
  return moveCount % 2 === 0 ? starter : otherPlayer(starter);
}
