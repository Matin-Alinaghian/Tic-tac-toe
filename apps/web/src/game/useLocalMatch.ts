/**
 * Local match state: AI and two-player-on-one-device. No network involved.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chooseMove, chooseUltimateMove, type Difficulty } from './ai';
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
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  const reset = useCallback(
    (starter: Player = 'X') => {
      reported.current = false;
      setThinking(false);
      setTimeLeft(timed ? secondsPerMove : null);
      setSession(createSession(boardType, starter));
    },
    [boardType, timed, secondsPerMove],
  );

  // New board, seat or mode starts a clean match.
  useEffect(() => {
    reported.current = false;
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
        audio.play(current.turn === 'X' ? 'placeX' : 'placeO');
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

  const canPlay = useCallback(
    (move: MatchMove) => {
      if (session.result.status !== 'playing') return false;
      if (mode === 'ai' && session.turn !== humanMark) return false;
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
      if (session.kind === 'classic') {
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

  return useMemo(
    () => ({ session, thinking, timeLeft, play, reset, canPlay }),
    [session, thinking, timeLeft, play, reset, canPlay],
  );
}
