/**
 * Local match state: AI and two-player-on-one-device. No network involved.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chooseMove, chooseUltimateMove, type Difficulty } from './ai';
import { chooseOthelloMove, flipsFor } from './othello';
import { chooseConnect4Move, dropRow } from './connect4';
import {
  createSession,
  forfeit,
  playMove,
  rulesFor,
  type BoardType,
  type MatchMove,
  type Session,
} from './session';
import { audio } from '../lib/audio';
import type { Player } from './engine';

export interface LocalOptions {
  boardType: BoardType;
  mode: 'ai' | 'local';
  difficulty: Difficulty;
  /** Which mark the human plays against the AI. */
  humanMark: Player;
  timed: boolean;
  secondsPerMove?: number;
}

export interface LocalMatch {
  session: Session;
  thinking: boolean;
  timeLeft: number | null;
  play: (move: MatchMove) => void;
  /** Take back the last move (and the AI reply in AI mode). */
  undo: () => void;
  canUndo: boolean;
  reset: (starter?: Player) => void;
  canPlay: (move: MatchMove) => boolean;
}

export function useLocalMatch(
  options: LocalOptions,
  onFinish?: (session: Session) => void,
): LocalMatch {
  const { boardType, mode, difficulty, humanMark, timed, secondsPerMove = 25 } = options;
  const [session, setSession] = useState<Session>(() => createSession(boardType, 'X'));
  const [thinking, setThinking] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(timed ? secondsPerMove : null);
  const reported = useRef(false);
  const history = useRef<Session[]>([]);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const reset = useCallback(
    (starter: Player = 'X') => {
      reported.current = false;
      history.current = [];
      setThinking(false);
      setTimeLeft(timed ? secondsPerMove : null);
      setSession(createSession(boardType, starter));
    },
    [boardType, timed, secondsPerMove],
  );

  // New board, seat or mode starts a clean match.
  useEffect(() => {
    reported.current = false;
    history.current = [];
    setThinking(false);
    setTimeLeft(timed ? secondsPerMove : null);
    setSession(createSession(boardType, 'X'));
  }, [boardType, mode, difficulty, humanMark, timed, secondsPerMove]);

  /** Apply a move for whoever is on turn. Used by the AI and by human input. */
  const applyMove = useCallback(
    (move: MatchMove) => {
      let rejected = false;
      setSession((current) => {
        if (current.result.status !== 'playing') return current;
        const played = playMove(current, move);
        if (!played.ok) {
          rejected = true;
          return current;
        }
        // Keep the pre-move state so Undo can step back. Strict mode may run
        // the updater twice with the same value; identity keeps it to one entry.
        if (history.current[history.current.length - 1] !== current) {
          history.current.push(current);
        }
        audio.play(current.turn === 'X' ? 'placeX' : 'placeO');
        if (current.kind === 'othello') audio.play('flip');
        return played.session;
      });
      if (rejected) audio.play('error');
    },
    [],
  );

  const play = useCallback(
    (move: MatchMove) => {
      if (mode === 'ai' && session.turn !== humanMark) return;
      applyMove(move);
      if (timed) setTimeLeft(secondsPerMove);
    },
    [applyMove, humanMark, mode, session.turn, timed, secondsPerMove],
  );

  const undo = useCallback(() => {
    if (session.result.status !== 'playing') return;
    if (mode === 'ai' && session.turn !== humanMark) return;

    const stack = history.current;
    let target: Session | null = null;
    while (stack.length > 0) {
      const previous = stack.pop() as Session;
      target = previous;
      if (mode === 'local') break;
      if (previous.result.status === 'playing' && previous.turn === humanMark) break;
    }
    if (!target) return;

    reported.current = false;
    setThinking(false);
    if (timed) setTimeLeft(secondsPerMove);
    setSession(target);
  }, [humanMark, mode, secondsPerMove, session.result.status, session.turn, timed]);

  const canPlay = useCallback(
    (move: MatchMove) => {
      if (session.result.status !== 'playing') return false;
      if (mode === 'ai' && session.turn !== humanMark) return false;
      if (session.kind === 'connect4') {
        if (typeof move.index !== 'number') return false;
        return dropRow(session.board, move.index) >= 0;
      }
      if (session.kind === 'othello') {
        if (typeof move.index !== 'number') return false;
        return flipsFor(session.board, move.index, session.turn).length > 0;
      }
      if (session.kind === 'classic') {
        return typeof move.index === 'number' && session.board[move.index] === null;
      }
      if (typeof move.board !== 'number' || typeof move.cell !== 'number') return false;
      if (session.subs[move.board] !== 'playing') return false;
      if (
        session.active !== null &&
        session.subs[session.active] === 'playing' &&
        move.board !== session.active
      ) {
        return false;
      }
      return session.boards[move.board][move.cell] === null;
    },
    [session, mode, humanMark],
  );

  // AI turn.
  useEffect(() => {
    if (mode !== 'ai' || session.result.status !== 'playing') return;
    if (session.turn === humanMark) {
      setThinking(false);
      return;
    }

    let cancelled = false;
    setThinking(true);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setThinking(false);
      if (session.kind === 'connect4') {
        const column = chooseConnect4Move(session.board, session.turn, difficulty);
        if (column !== null) applyMove({ index: column });
      } else if (session.kind === 'othello') {
        const move = chooseOthelloMove(session.board, session.turn, difficulty);
        if (move !== null) applyMove({ index: move });
      } else if (session.kind === 'classic') {
        const move = chooseMove(session.board, session.turn, rulesFor(boardType), { difficulty });
        if (move !== null) applyMove({ index: move });
      } else {
        const move = chooseUltimateMove(
          {
            boards: session.boards,
            subResults: session.subs,
            activeBoard: session.active,
            turn: session.turn,
            moveCount: session.moves,
          },
          { difficulty },
        );
        if (move) applyMove(move);
      }
    }, 380 + Math.random() * 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setThinking(false);
    };
  }, [applyMove, boardType, difficulty, humanMark, mode, session]);

  // Per-move clock.
  useEffect(() => {
    if (!timed || session.result.status !== 'playing') return;
    if (mode === 'ai' && session.turn !== humanMark) return;
    const interval = window.setInterval(() => {
      setTimeLeft((value) => (value === null ? null : Math.max(0, value - 1)));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timed, session.turn, session.result.status, session.moves, mode, humanMark]);

  useEffect(() => {
    if (!timed || timeLeft !== 0 || session.result.status !== 'playing') return;
    setSession((current) =>
      current.result.status === 'playing' ? forfeit(current, current.turn) : current,
    );
  }, [timeLeft, timed, session.result.status]);

  // Report and voice the finish exactly once.
  useEffect(() => {
    if (session.result.status === 'playing' || reported.current) return;
    reported.current = true;
    const draw = session.result.status === 'draw';
    audio.play(draw ? 'draw' : session.result.winner === humanMark && mode === 'ai' ? 'win' : 'win');
    if (mode === 'ai' && !draw) {
      audio.play(session.result.winner === humanMark ? 'win' : 'lose');
    }
    finishRef.current?.(session);
  }, [session, humanMark, mode]);

  const canUndo = session.result.status === 'playing' && session.moves > 0 && !thinking;

  return useMemo(
    () => ({ session, thinking, timeLeft, play, undo, canUndo, reset, canPlay }),
    [session, thinking, timeLeft, play, undo, canUndo, reset, canPlay],
  );
}
