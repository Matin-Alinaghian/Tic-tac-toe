import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Board } from '../ui/Board';
import { Avatar, EmptyState, Spinner } from '../ui/components';
import { Icon } from '../ui/icons';
import { BOARD_LABELS, createSession, playMove, type Session } from '../game/session';
import { api, type ReplayData } from '../lib/api';
import { useAuth } from '../store/auth';
import { useReducedMotion, useSettings } from '../store/settings';
import type { Player } from '../game/engine';
import { useGameLook } from '../ui/gameLook';

/** Apply the stored moves to fresh sessions, so every step can be shown. */
function buildFrames(data: ReplayData): Session[] {
  let session = createSession(data.board_type, data.starter);
  const frames: Session[] = [session];
  for (const move of data.moves) {
    const played = playMove(session, {
      index: move.index ?? undefined,
      board: move.board ?? undefined,
      cell: move.cell,
    });
    if (!played.ok) break;
    session = played.session;
    frames.push(session);
  }
  return frames;
}

export default function ReplayPage() {
  const { id } = useParams<{ id: string }>();
  const token = useAuth((s) => s.token);
  const reduced = useReducedMotion();
  const customMarks = useSettings((s) => s.customMarks);

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  const replayQuery = useQuery({
    queryKey: ['replay', id],
    queryFn: () => api.replay(Number(id), token as string),
    enabled: Boolean(token) && Boolean(id),
    retry: false,
  });

  const data = replayQuery.data;
  // Theme and pieces follow the game that was played.
  const look = useGameLook(data?.board_type);
  const myPieces = look.pieceSet;
  const rivalPieces = look.opponentPieceSet;
  const frames = useMemo(() => (data ? buildFrames(data) : []), [data]);
  const last = Math.max(0, frames.length - 1);

  useEffect(() => {
    setStep(0);
    setPlaying(false);
  }, [data?.id]);

  useEffect(() => {
    if (!playing) return;
    if (step >= last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep((value) => Math.min(last, value + 1)), 800);
    return () => window.clearTimeout(timer);
  }, [playing, step, last]);

  if (!token) {
    return (
      <div>
        <PageHeader title="Replay" subtitle="Watch a finished match again" />
        <EmptyState
          icon="play"
          title="Sign in to watch replays"
          body="Replays belong to the two players of an online match."
          action={
            <Link to="/signin" className="tta-btn tta-btn-primary">
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  if (replayQuery.isLoading) {
    return (
      <div>
        <PageHeader title="Replay" subtitle="Loading the moves" />
        <div className="tta-panel grid min-h-[18rem] place-items-center p-6">
          <Spinner label="Loading replay" />
        </div>
      </div>
    );
  }

  if (replayQuery.isError || !data) {
    return (
      <div>
        <PageHeader title="Replay" subtitle="Watch a finished match again" />
        <EmptyState
          icon="lock"
          title="Replay not available"
          body={
            replayQuery.isError
              ? (replayQuery.error as Error).message
              : 'This match cannot be shown.'
          }
          action={
            <Link to="/profile" className="tta-btn tta-btn-ghost">
              Back to profile
            </Link>
          }
        />
      </div>
    );
  }

  const session = frames[Math.min(step, last)];
  const you = data.you ?? 'X';
  const nameFor = (mark: Player) => {
    const seat = mark === 'X' ? data.x : data.o;
    return seat?.display_name ?? mark;
  };
  const statusText =
    step >= last
      ? data.status === 'draw'
        ? 'Draw'
        : `${nameFor(data.winner ?? 'X')} won`
      : `${nameFor(session.turn)} to move`;

  return (
    <div>
      <PageHeader
        title="Replay"
        subtitle={`${BOARD_LABELS[data.board_type]} · ${new Date(data.finished_at).toLocaleString()}`}
        action={
          <Link to="/profile" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="arrowLeft" size={13} /> Profile
          </Link>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <Seat name={nameFor('X')} mark="X" highlight={session.turn === 'X' && step < last} />
            <div className="text-center">
              <p className="font-display text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                {statusText}
              </p>
              <p className="text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
                Move {step} of {data.moves.length}
                {data.board_type === 'othello' && session.scores
                  ? ` · Black ${session.scores.X} · White ${session.scores.O}`
                  : ''}
              </p>
            </div>
            <Seat name={nameFor('O')} mark="O" highlight={session.turn === 'O' && step < last} align="right" />
          </div>

          <div className="tta-panel p-3 sm:p-4">
            <Board
              session={session}
              myMark={you}
              myPieces={myPieces}
              rivalPieces={rivalPieces}
              customMarks={customMarks}
              reduced={reduced}
              interactive={false}
              onPlay={() => undefined}
              canPlay={() => false}
              lastMove={session.last}
            />
          </div>

          <div className="tta-panel mt-2 p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="tta-btn tta-btn-ghost !px-2.5 !py-1.5"
                disabled={step === 0}
                onClick={() => {
                  setPlaying(false);
                  setStep(0);
                }}
              >
                Start
              </button>
              <button
                type="button"
                className="tta-btn tta-btn-ghost !px-2.5 !py-1.5"
                aria-label="Previous move"
                disabled={step === 0}
                onClick={() => {
                  setPlaying(false);
                  setStep((value) => Math.max(0, value - 1));
                }}
              >
                <Icon name="arrowLeft" size={14} />
              </button>
              <button
                type="button"
                className="tta-btn tta-btn-primary !px-3 !py-1.5 text-xs"
                onClick={() => {
                  if (step >= last) setStep(0);
                  setPlaying((value) => !value);
                }}
              >
                <Icon name={playing ? 'mute' : 'play'} size={13} /> {playing ? 'Pause' : 'Play'}
              </button>
              <button
                type="button"
                className="tta-btn tta-btn-ghost !px-2.5 !py-1.5"
                aria-label="Next move"
                disabled={step >= last}
                onClick={() => {
                  setPlaying(false);
                  setStep((value) => Math.min(last, value + 1));
                }}
              >
                <Icon name="arrowRight" size={14} />
              </button>
              <input
                type="range"
                min={0}
                max={last}
                value={step}
                aria-label="Move position"
                className="ml-auto w-32"
                onChange={(event) => {
                  setPlaying(false);
                  setStep(Number(event.target.value));
                }}
              />
            </div>

            <ol className="mt-3 flex flex-wrap gap-1">
              {data.moves.map((move, index) => (
                <li key={`${move.mark}-${index}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setStep(index + 1);
                    }}
                    aria-label={`Go to move ${index + 1}, ${move.mark}`}
                    className="rounded-md px-1.5 py-0.5 text-[0.62rem] tabular-nums"
                    style={{
                      background:
                        step === index + 1
                          ? 'color-mix(in srgb, var(--accent) 22%, transparent)'
                          : 'var(--panel2)',
                      color: move.mark === 'X' ? 'var(--markX)' : 'var(--markO)',
                    }}
                  >
                    {index + 1}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="tta-panel p-3.5 text-[0.72rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
            <p className="mb-1 font-semibold" style={{ color: 'var(--text)' }}>
              Server record
            </p>
            <p>Every move here comes from the saved match, not from the local browser.</p>
            <p className="mt-1">
              {data.room_code ? `Room ${data.room_code}` : 'Quick match'} ·{' '}
              {data.status === 'draw' ? 'Draw' : `${nameFor(data.winner ?? 'X')} won`}
            </p>
          </div>
          <div className="tta-panel p-3.5 text-[0.72rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
            <p className="font-semibold" style={{ color: 'var(--text)' }}>
              Your view
            </p>
            <p>Your theme and piece sets apply here. The replay changes nothing on your account.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Seat({
  name,
  mark,
  highlight,
  align = 'left',
}: {
  name: string;
  mark: Player;
  highlight: boolean;
  align?: 'left' | 'right';
}) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <Avatar name={name} size={32} />
      <span className="min-w-0">
        <span className="block max-w-[7rem] truncate text-xs font-semibold">{name}</span>
        <span className="block text-[0.62rem]" style={{ color: highlight ? 'var(--accent)' : 'var(--textDim)' }}>
          {mark}
        </span>
      </span>
    </div>
  );
}
