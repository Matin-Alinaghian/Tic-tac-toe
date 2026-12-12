/**
 * Offline AI. Four levels, all fully local.
 *
 *  easy    random legal move
 *  medium  win now, block now, then a positional heuristic
 *  hard    full minimax + alpha-beta (perfect play on 3x3)
 *  expert  alpha-beta with move ordering, deeper search on big boards
 *
 * `hard` and `expert` never lose a game on 3x3.
 */
import {
  availableMoves,
  evaluate,
  findImmediateWin,
  otherPlayer,
  winningLines,
  type Board,
  type BoardRules,
  type Cell,
  type Player,
} from './engine';
import {
  applyUltimateMove,
  evaluateUltimate,
  legalMoves,
  scoreUltimate,
  type UltimateState,
} from './ultimate';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export const MINI_RULES: BoardRules = { size: 3, winLength: 3 };
const INF = 1_000_000;

export interface AiOptions {
  difficulty: Difficulty;
  /** Node budget for the deeper boards. */
  maxNodes?: number;
}

/* ------------------------------------------------------------ square boards */

export function chooseMove(
  board: Board,
  me: Player,
  rules: BoardRules,
  options: AiOptions,
): number | null {
  const moves = availableMoves(board);
  if (moves.length === 0) return null;
  if (evaluate(board, rules).status !== 'playing') return null;

  const { difficulty } = options;

  if (difficulty === 'easy') {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  if (difficulty === 'medium') {
    const win = findImmediateWin(board, me, rules);
    if (win) return win.move;
    const block = findImmediateWin(board, otherPlayer(me), rules);
    if (block) return block.move;
    return heuristicMove(board, me, rules, moves) ?? moves[0];
  }

  searchNodes = 0;
  const budget = options.maxNodes ?? (rules.size === 3 ? Number.POSITIVE_INFINITY : 150_000);
  const depth = rules.size === 3 ? board.length : rules.size === 4 ? 10 : 6;
  const ordered = difficulty === 'expert' ? orderMoves(board, me, rules, moves) : moves;

  let bestScore = -INF;
  let bestMoves: number[] = [];

  for (const move of ordered) {
    const next = board.slice();
    next[move] = me;
    const score = minimax(next, rules, depth - 1, otherPlayer(me), me, -INF, INF, budget);
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

let searchNodes = 0;

function minimax(
  board: Cell[],
  rules: BoardRules,
  depth: number,
  turn: Player,
  me: Player,
  alpha: number,
  beta: number,
  budget: number,
): number {
  searchNodes += 1;
  const result = evaluate(board, rules);
  if (result.status === 'won') return result.winner === me ? 10_000 + depth : -10_000 - depth;
  if (result.status === 'draw') return 0;
  if (depth <= 0 || searchNodes > budget) return positionScore(board, me, rules);

  const moves = availableMoves(board);
  if (turn === me) {
    let value = -INF;
    for (const move of moves) {
      board[move] = turn;
      value = Math.max(
        value,
        minimax(board, rules, depth - 1, otherPlayer(turn), me, alpha, beta, budget),
      );
      board[move] = null;
      alpha = Math.max(alpha, value);
      if (value >= beta) break;
    }
    return value;
  }

  let value = INF;
  for (const move of moves) {
    board[move] = turn;
    value = Math.min(
      value,
      minimax(board, rules, depth - 1, otherPlayer(turn), me, alpha, beta, budget),
    );
    board[move] = null;
    beta = Math.min(beta, value);
    if (value <= alpha) break;
  }
  return value;
}

/** Static evaluation: centre weight plus open-line pressure. */
function positionScore(board: Board, me: Player, rules: BoardRules): number {
  let score = 0;
  const { size } = rules;
  const centre = (size - 1) / 2;

  for (let i = 0; i < board.length; i += 1) {
    const cell = board[i];
    if (!cell) continue;
    const distance =
      Math.abs(Math.floor(i / size) - centre) + Math.abs((i % size) - centre);
    const weight = Math.max(0, 2 - distance);
    score += cell === me ? weight : -weight;
  }

  for (const line of winningLines(rules)) {
    let mine = 0;
    let theirs = 0;
    for (const idx of line) {
      if (board[idx] === me) mine += 1;
      else if (board[idx] !== null) theirs += 1;
    }
    if (mine && theirs) continue;
    if (mine === line.length - 1) score += 40;
    else if (theirs === line.length - 1) score -= 45;
    else score += mine * 3 - theirs * 3;
  }
  return score;
}

function heuristicMove(
  board: Board,
  me: Player,
  rules: BoardRules,
  moves: number[],
): number | null {
  let best: number | null = null;
  let bestScore = -INF;
  for (const move of moves) {
    const next = board.slice();
    next[move] = me;
    let score = positionScore(next, me, rules);
    if (findImmediateWin(next, otherPlayer(me), rules)) score -= 500;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

function orderMoves(
  board: Board,
  me: Player,
  rules: BoardRules,
  moves: number[],
): number[] {
  const centre = Math.floor(board.length / 2);
  const myWin = findImmediateWin(board, me, rules)?.move;
  const theirWin = findImmediateWin(board, otherPlayer(me), rules)?.move;
  const rank = (index: number) =>
    (index === myWin ? 100 : 0) +
    (index === theirWin ? 90 : 0) +
    (index === centre ? 10 : 0) +
    positionScore(
      board.map((c, i) => (i === index ? me : c)) as Board,
      me,
      rules,
    ) / 1000;
  return [...moves].sort((a, b) => rank(b) - rank(a));
}

/* -------------------------------------------------------------- Ultimate */

export function chooseUltimateMove(
  state: UltimateState,
  options: Pick<AiOptions, 'difficulty'>,
): { board: number; cell: number } | null {
  const moves = legalMoves(state);
  if (moves.length === 0) return null;
  if (evaluateUltimate(state).status !== 'playing') return null;

  const me = state.turn;
  const foe = otherPlayer(me);
  const { difficulty } = options;

  if (difficulty === 'easy') {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  const winsNow = (move: { board: number; cell: number }, player: Player) => {
    const probe = state.boards[move.board].slice();
    probe[move.cell] = player;
    return evaluate(probe, MINI_RULES).winner === player;
  };

  // 1. Take a sub-board outright.
  for (const move of moves) if (winsNow(move, me)) return move;
  // 2. Refuse to hand the rival one.
  for (const move of moves) if (winsNow(move, foe)) return move;

  if (difficulty === 'medium') {
    let best = moves[0];
    let bestScore = -INF;
    for (const move of moves) {
      const branch = applyUltimateMove(state, move.board, move.cell, me);
      if (!branch.ok) continue;
      const score = scoreUltimate(branch.state, me);
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }
    return best;
  }

  searchNodes = 0;
  const depth = difficulty === 'expert' ? 4 : 3;
  let bestScore = -INF;
  let best: Array<{ board: number; cell: number }> = [];

  for (const move of moves) {
    const branch = applyUltimateMove(state, move.board, move.cell, me);
    if (!branch.ok) continue;
    const score = ultimateSearch(branch.state, me, depth - 1, -INF, INF);
    if (score > bestScore) {
      bestScore = score;
      best = [move];
    } else if (score === bestScore) {
      best.push(move);
    }
  }
  return best[Math.floor(Math.random() * best.length)] ?? moves[0];
}

function ultimateSearch(
  state: UltimateState,
  me: Player,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const result = evaluateUltimate(state);
  if (result.status === 'won') return result.winner === me ? 1000 + depth : -1000 - depth;
  if (result.status === 'draw') return 0;
  if (depth <= 0) return scoreUltimate(state, me);

  const moves = legalMoves(state);
  const maximizing = state.turn === me;
  let value = maximizing ? -INF : INF;

  for (const move of moves) {
    const branch = applyUltimateMove(state, move.board, move.cell, state.turn);
    if (!branch.ok) continue;
    const score = ultimateSearch(branch.state, me, depth - 1, alpha, beta);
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
