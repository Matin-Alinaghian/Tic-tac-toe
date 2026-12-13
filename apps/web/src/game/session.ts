/**
 * One session shape for every source of play: local, AI and the server.
 * The board component renders a Session and nothing else, so a new mode only
 * has to produce a Session.
 */
import {
  CLASSIC_RULES,
  RULES_4X4,
  RULES_5X5,
  applyMove,
  createBoard,
  evaluate,
  type Board,
  type Player,
} from './engine';
import {
  applyUltimateMove,
  createUltimate,
  type SubResult,
  type UltimateState,
} from './ultimate';
import {
  applyOthelloMove,
  createOthelloBoard,
  discCounts,
  hasMoves,
  othelloOutcome,
} from './othello';
import { applyDrop, createConnectBoard, dropRow } from './connect4';
import type {
  ClassicState,
  Connect4StateWire,
  OthelloStateWire,
  ServerState,
  UltimateStateWire,
} from '../lib/socket';

export type BoardType = 'classic3' | 'classic4' | 'classic5' | 'ultimate' | 'othello' | 'connect4';

export interface MatchMove {
  index?: number;
  board?: number;
  cell?: number;
}

export interface SessionResult {
  status: 'playing' | 'won' | 'draw';
  winner: Player | null;
  line: number[] | null;
  boardsLine: number[] | null;
  forfeit?: boolean;
}

export interface Session {
  boardType: BoardType;
  kind: 'classic' | 'ultimate' | 'othello' | 'connect4';
  board: Cell[];
  boards: Cell[][];
  subs: SubResult[];
  active: number | null;
  turn: Player;
  moves: number;
  result: SessionResult;
  last: MatchMove | null;
  /** Disc totals, only set for Othello. */
  scores?: { X: number; O: number };
  /** True when the turn passed back because the other side had no move. */
  passed?: boolean;
}

type Cell = Player | null;

export function rulesFor(boardType: BoardType) {
  if (boardType === 'classic3') return CLASSIC_RULES;
  if (boardType === 'classic4') return RULES_4X4;
  if (boardType === 'classic5') return RULES_5X5;
  return RULES_4X4;
}

export const BOARD_LABELS: Record<BoardType, string> = {
  classic3: 'Classic 3×3',
  classic4: 'Arena 4×4',
  classic5: 'Arena 5×5',
  ultimate: 'Ultimate',
  othello: 'Othello 8×8',
  connect4: 'Connect Four',
};

export function createSession(boardType: BoardType, starter: Player = 'X'): Session {
  if (boardType === 'connect4') {
    return {
      boardType,
      kind: 'connect4',
      board: createConnectBoard(),
      boards: [],
      subs: [],
      active: null,
      turn: starter,
      moves: 0,
      result: { status: 'playing', winner: null, line: null, boardsLine: null },
      last: null,
    };
  }

  if (boardType === 'othello') {
    const board = createOthelloBoard();
    return {
      boardType,
      kind: 'othello',
      board,
      boards: [],
      subs: [],
      active: null,
      turn: starter,
      moves: 0,
      result: { status: 'playing', winner: null, line: null, boardsLine: null },
      last: null,
      scores: discCounts(board),
      passed: false,
    };
  }

  if (boardType === 'ultimate') {
    const state = createUltimate(starter);
    return {
      boardType,
      kind: 'ultimate',
      board: [],
      boards: state.boards,
      subs: state.subResults,
      active: state.activeBoard,
      turn: state.turn,
      moves: 0,
      result: { status: 'playing', winner: null, line: null, boardsLine: null },
      last: null,
    };
  }

  const rules = rulesFor(boardType);
  return {
    boardType,
    kind: 'classic',
    board: createBoard(rules),
    boards: [],
    subs: [],
    active: null,
    turn: starter,
    moves: 0,
    result: { status: 'playing', winner: null, line: null, boardsLine: null },
    last: null,
  };
}

export type PlayOutcome = { ok: true; session: Session } | { ok: false; error: string };

export function playMove(session: Session, move: MatchMove): PlayOutcome {
  if (session.result.status !== 'playing') return { ok: false, error: 'game_over' };

  if (session.kind === 'connect4') {
    if (typeof move.index !== 'number') return { ok: false, error: 'bad_move' };
    const dropped = applyDrop(session.board, move.index, session.turn);
    if (!dropped) return { ok: false, error: 'column_full' };
    return {
      ok: true,
      session: {
        ...session,
        board: dropped.board,
        turn: session.turn === 'X' ? 'O' : 'X',
        moves: session.moves + 1,
        last: { index: dropped.index },
        result: {
          status: dropped.result.status,
          winner: dropped.result.winner,
          line: dropped.result.line,
          boardsLine: null,
        },
      },
    };
  }

  if (session.kind === 'othello') {
    if (typeof move.index !== 'number') return { ok: false, error: 'bad_move' };
    const applied = applyOthelloMove(session.board, move.index, session.turn);
    if (!applied) return { ok: false, error: 'illegal_move' };

    const nextPlayer = session.turn === 'X' ? 'O' : 'X';
    const nextHasMove = hasMoves(applied.board, nextPlayer);
    const selfHasMove = hasMoves(applied.board, session.turn);

    let turn: Player = nextPlayer;
    let passed = false;
    let result: SessionResult = {
      status: 'playing',
      winner: null,
      line: null,
      boardsLine: null,
    };

    if (!nextHasMove) {
      if (selfHasMove) {
        // The rival must pass; the same player moves again.
        turn = session.turn;
        passed = true;
      } else {
        const final = othelloOutcome(applied.board);
        result = { status: final.status, winner: final.winner, line: null, boardsLine: null };
      }
    }

    return {
      ok: true,
      session: {
        ...session,
        board: applied.board,
        turn,
        moves: session.moves + 1,
        last: { index: move.index },
        result,
        scores: discCounts(applied.board),
        passed,
      },
    };
  }

  if (session.kind === 'classic') {
    if (typeof move.index !== 'number') return { ok: false, error: 'bad_move' };
    const outcome = applyMove(session.board, move.index, session.turn, rulesFor(session.boardType));
    if (!outcome.ok) return { ok: false, error: outcome.error };
    return {
      ok: true,
      session: {
        ...session,
        board: outcome.board,
        turn: session.turn === 'X' ? 'O' : 'X',
        moves: session.moves + 1,
        last: { index: move.index },
        result: {
          status: outcome.result.status,
          winner: outcome.result.winner,
          line: outcome.result.line,
          boardsLine: null,
        },
      },
    };
  }

  if (typeof move.board !== 'number' || typeof move.cell !== 'number') {
    return { ok: false, error: 'bad_move' };
  }
  const state: UltimateState = {
    boards: session.boards,
    subResults: session.subs,
    activeBoard: session.active,
    turn: session.turn,
    moveCount: session.moves,
  };
  const outcome = applyUltimateMove(state, move.board, move.cell, session.turn);
  if (!outcome.ok) return { ok: false, error: outcome.error };

  return {
    ok: true,
    session: {
      ...session,
      boards: outcome.state.boards,
      subs: outcome.state.subResults,
      active: outcome.state.activeBoard,
      turn: outcome.state.turn,
      moves: outcome.state.moveCount,
      last: { board: move.board, cell: move.cell },
      result: {
        status: outcome.result.status,
        winner: outcome.result.winner,
        line: null,
        boardsLine: outcome.result.boardsLine,
      },
    },
  };
}

/** Forfeit the player who is on move (used by the clock). */
export function forfeit(session: Session, loser: Player): Session {
  return {
    ...session,
    result: {
      status: 'won',
      winner: loser === 'X' ? 'O' : 'X',
      line: null,
      boardsLine: null,
      forfeit: true,
    },
  };
}

export function sessionFromServer(state: ServerState): Session {
  if (state.kind === 'connect4') {
    const connect = state as Connect4StateWire;
    return {
      boardType: 'connect4',
      kind: 'connect4',
      board: connect.board,
      boards: [],
      subs: [],
      active: null,
      turn: connect.turn,
      moves: connect.moves,
      result: {
        status: connect.result.status,
        winner: connect.result.winner,
        line: connect.result.line,
        boardsLine: null,
        forfeit: connect.result.forfeit,
      },
      last: connect.last ?? null,
    };
  }

  if (state.kind === 'othello') {
    const othello = state as OthelloStateWire;
    return {
      boardType: 'othello',
      kind: 'othello',
      board: othello.board,
      boards: [],
      subs: [],
      active: null,
      turn: othello.turn,
      moves: othello.moves,
      result: {
        status: othello.result.status,
        winner: othello.result.winner,
        line: null,
        boardsLine: null,
        forfeit: othello.result.forfeit,
      },
      last: othello.last ?? null,
      scores: discCounts(othello.board),
      passed: othello.passed ?? false,
    };
  }

  if (state.kind === 'classic') {
    const classic = state as ClassicState;
    return {
      boardType: classic.board_type,
      kind: 'classic',
      board: classic.board,
      boards: [],
      subs: [],
      active: null,
      turn: classic.turn,
      moves: classic.moves,
      result: {
        status: classic.result.status,
        winner: classic.result.winner,
        line: classic.result.line,
        boardsLine: null,
      },
      last: null,
    };
  }

  const ultimate = state as UltimateStateWire;
  return {
    boardType: 'ultimate',
    kind: 'ultimate',
    board: [],
    boards: ultimate.boards,
    subs: ultimate.subs,
    active: ultimate.active,
    turn: ultimate.turn,
    moves: ultimate.moves,
    result: {
      status: ultimate.result.status,
      winner: ultimate.result.winner,
      line: null,
      boardsLine: ultimate.result.boards_line,
      forfeit: ultimate.result.forfeit,
    },
    last: ultimate.last ?? null,
  };
}

export function isBoardPositionLegal(session: Session, move: MatchMove): boolean {
  if (session.result.status !== 'playing') return false;
  if (session.kind === 'connect4') {
    if (typeof move.index !== 'number') return false;
    return dropRow(session.board, move.index) >= 0;
  }
  if (session.kind === 'othello') {
    if (typeof move.index !== 'number') return false;
    if (move.index < 0 || move.index >= session.board.length) return false;
    return session.board[move.index] === null;
  }
  if (session.kind === 'classic') {
    if (typeof move.index !== 'number') return false;
    if (move.index < 0 || move.index >= session.board.length) return false;
    return session.board[move.index] === null;
  }
  if (typeof move.board !== 'number' || typeof move.cell !== 'number') return false;
  if (move.board < 0 || move.board > 8 || move.cell < 0 || move.cell > 8) return false;
  if (session.subs[move.board] !== 'playing') return false;
  if (session.active !== null && session.subs[session.active] === 'playing') {
    if (move.board !== session.active) return false;
  }
  return session.boards[move.board][move.cell] === null;
}

/** Re-export so pages can evaluate boards without importing the engine twice. */
export { evaluate as evaluateBoard, type Board };
