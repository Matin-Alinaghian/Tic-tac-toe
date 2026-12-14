import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Board } from '../ui/Board';
import { EmptyState, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { api, type DailyPuzzle } from '../lib/api';
import { useAuth } from '../store/auth';
import { useReducedMotion, useSettings } from '../store/settings';
import { useGameLook } from '../ui/gameLook';
import {
  CLASSIC_RULES,
  applyMove,
  evaluate,
  type Cell,
  type GameResult,
  type Player,
} from '../game/engine';
import { chooseMove } from '../game/ai';
import type { Session } from '../game/session';

type Phase = 'playing' | 'waiting' | 'submitting' | 'solved' | 'failed';

export default function DailyPage() {
  const token = useAuth((s) => s.token);

  const daily = useQuery({
    queryKey: ['daily'],
    queryFn: () => api.daily(token as string),
    enabled: Boolean(token),
    staleTime: 60_000,
  });

  if (!token) {
    return (
      <div>
        <PageHeader title="Daily challenge" subtitle="One puzzle every day" />
        <EmptyState
          icon="sparkles"
          title="Sign in to play"
          body="The daily puzzle is checked on the server and pays XP once per day."
          action={
            <Link to="/signin" className="tta-btn tta-btn-primary">
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Daily challenge"
        subtitle="Find the winning plan against the strongest defence"
        action={
          <Link to="/play/ai" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="bot" size={13} /> Free play
          </Link>
        }
      />

      {daily.isLoading && <Spinner label="Building today's puzzle" />}
      {daily.isError && (
        <p className="text-sm" style={{ color: 'var(--accent2)' }}>
          {(daily.error as Error).message}
        </p>
      )}
      {daily.data && <Puzzle key={daily.data.day} puzzle={daily.data} />}
    </div>
  );
}

function Puzzle({ puzzle }: { puzzle: DailyPuzzle }) {
  const token = useAuth((s) => s.token) as string;
  const refresh = useAuth((s) => s.refresh);
  const push = useToasts((s) => s.push);
  const look = useGameLook('classic3');
  const myPieces = look.pieceSet;
  const rivalPieces = look.opponentPieceSet;
  const customMarks = useSettings((s) => s.customMarks);
  const reduced = useReducedMotion();

  const [board, setBoard] = useState<Cell[]>(puzzle.board);
  const [turn, setTurn] = useState<Player>(puzzle.turn);
  const [result, setResult] = useState<GameResult>(evaluate(puzzle.board, CLASSIC_RULES));
  const [moves, setMoves] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>(puzzle.solved ? 'solved' : 'playing');
  const [awarded, setAwarded] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const reset = () => {
    if (timer.current) window.clearTimeout(timer.current);
    setBoard(puzzle.board);
    setTurn(puzzle.turn);
    setResult(evaluate(puzzle.board, CLASSIC_RULES));
    setMoves([]);
    setNotice(null);
    setPhase(puzzle.solved ? 'solved' : 'playing');
    setAwarded(null);
  };

  const submit = (line: number[]) => {
    setPhase('submitting');
    api
      .solveDaily(line, token)
      .then((report) => {
        setPhase('solved');
        setAwarded(report.xp_awarded);
        void refresh();
        push({
          title: `Solved · +${report.xp_awarded} XP`,
          body: report.unlocked.length ? `${report.unlocked.length} award unlocked` : undefined,
          tone: 'success',
        });
      })
      .catch((error: Error) => {
        setPhase('failed');
        setNotice(error.message);
      });
  };

  const play = (index: number) => {
    if (phase !== 'playing' || turn !== 'X') return;

    const mine = applyMove(board, index, 'X', CLASSIC_RULES);
    if (!mine.ok) return;

    const line = [...moves, index];
    setMoves(line);

    if (mine.result.status === 'won') {
      setBoard(mine.board);
      setResult(mine.result);
      setTurn('O');
      submit(line);
      return;
    }
    if (mine.result.status === 'draw') {
      setBoard(mine.board);
      setResult(mine.result);
      setPhase('failed');
      setNotice('Draw. Reset and look for a stronger first move.');
      return;
    }

    setBoard(mine.board);
    setResult(mine.result);
    setTurn('O');
    setPhase('waiting');

    timer.current = window.setTimeout(() => {
      const reply = chooseMove(mine.board, 'O', CLASSIC_RULES, { difficulty: 'hard' });
      if (reply === null) {
        setPhase('failed');
        setNotice('The rival has no move left.');
        return;
      }
      const theirs = applyMove(mine.board, reply, 'O', CLASSIC_RULES);
      if (!theirs.ok) return;

      setBoard(theirs.board);
      setResult(theirs.result);
      setMoves([...line, reply]);

      if (theirs.result.status === 'won') {
        setPhase('failed');
        setNotice('The rival won. Reset and try another plan.');
        return;
      }
      if (theirs.result.status === 'draw') {
        setPhase('failed');
        setNotice('Draw. Reset and look for a stronger first move.');
        return;
      }

      setTurn('X');
      setPhase('playing');
    }, 420);
  };

  const session: Session = {
    boardType: 'classic3',
    kind: 'classic',
    board,
    boards: [],
    subs: [],
    active: null,
    turn,
    moves: moves.length,
    result: { ...result, boardsLine: null },
    last: moves.length ? { index: moves[moves.length - 1] } : null,
  };

  const solved = phase === 'solved';
  const live = phase === 'playing' || phase === 'waiting';

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem]">
      <section className="tta-panel p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="tta-chip">
            <Icon name="clock" size={11} /> {puzzle.day}
          </span>
          <span className="tta-chip" style={{ color: 'var(--accent)' }}>
            <Icon name="trophy" size={11} /> Win in {puzzle.win_in}{' '}
            {puzzle.win_in === 1 ? 'move' : 'moves'}
          </span>
          <span className="tta-chip" style={{ color: 'var(--win)' }}>
            <Icon name="star" size={11} /> {puzzle.xp_reward} XP
          </span>
        </div>

        <div className="mx-auto max-w-sm">
          <Board
            session={session}
            myMark="X"
            myPieces={myPieces}
            rivalPieces={rivalPieces}
            customMarks={customMarks}
            reduced={reduced}
            interactive={phase === 'playing' && turn === 'X'}
            onPlay={(move) => move.index !== undefined && play(move.index)}
            canPlay={() => phase === 'playing' && turn === 'X'}
            lastMove={session.last}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {!solved && (
            <button type="button" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs" onClick={reset}>
              <Icon name="refresh" size={13} /> Reset
            </button>
          )}
          <span className="text-xs" style={{ color: 'var(--textDim)' }}>
            {phase === 'waiting' ? 'Rival is thinking…' : `Your moves: ${moves.filter((_, i) => i % 2 === 0).length}`}
          </span>
        </div>
      </section>

      <aside className="space-y-3">
        {solved && (
          <div
            className="tta-panel p-4"
            style={{ borderColor: 'color-mix(in srgb, var(--win) 45%, var(--border))' }}
          >
            <h2 className="flex items-center gap-1.5 font-display text-sm font-semibold">
              <Icon name="check" size={15} style={{ color: 'var(--win)' }} /> Solved
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
              {awarded !== null
                ? `You earned ${awarded} XP.`
                : 'You already solved this puzzle.'}{' '}
              A new one arrives after midnight UTC.
            </p>
            <Link to="/play/ai" className="tta-btn tta-btn-primary mt-3 w-full !py-2 text-xs">
              Play the AI
            </Link>
          </div>
        )}

        {!solved && (
          <div className="tta-panel p-4">
            <h2 className="flex items-center gap-1.5 font-display text-sm font-semibold">
              <Icon name="sparkles" size={14} style={{ color: 'var(--accent)' }} /> How it works
            </h2>
            <ul className="mt-2 space-y-1.5 text-xs" style={{ color: 'var(--textDim)' }}>
              <li>You play X and move first.</li>
              <li>The rival answers with its best defence.</li>
              <li>Win within {puzzle.win_in} of your turns.</li>
              <li>The server replays your line and pays the XP once a day.</li>
            </ul>
          </div>
        )}

        {notice && (
          <div
            className="tta-panel p-3 text-xs"
            style={{ borderColor: 'color-mix(in srgb, var(--accent2) 45%, var(--border))' }}
            role="status"
          >
            <span className="flex items-start gap-1.5">
              <Icon name="alert" size={14} style={{ color: 'var(--accent2)' }} />
              <span>{notice}</span>
            </span>
          </div>
        )}

        {live && (
          <p className="text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
            <Icon name="bot" size={11} /> Hard defence: it takes a win and blocks a threat when it can.
          </p>
        )}
      </aside>
    </div>
  );
}
