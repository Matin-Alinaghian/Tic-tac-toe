import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../app/Shell';
import { Avatar, EmptyState, Segmented, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import {
  ArenaSocket,
  type BoardType,
  type CupMatch,
  type CupSnapshot,
  type ServerMessage,
  type SocketState,
} from '../lib/socket';
import { audio } from '../lib/audio';
import { useAuth } from '../store/auth';

const BOARDS: Array<{ value: BoardType; label: string }> = [
  { value: 'classic3', label: '3×3' },
  { value: 'classic4', label: '4×4' },
  { value: 'classic5', label: '5×5' },
  { value: 'ultimate', label: 'Ultimate' },
  { value: 'othello', label: 'Othello' },
  { value: 'connect4', label: 'Connect 4' },
];

const SIZES = [
  { value: '2', label: '2 players' },
  { value: '4', label: '4 players' },
  { value: '8', label: '8 players' },
];

const CLOSE_REASONS: Record<string, string> = {
  left: 'You left the cup.',
  host: 'The host closed the lobby.',
};

export default function TournamentPage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const push = useToasts((s) => s.push);
  const [params] = useSearchParams();

  const [conn, setConn] = useState<SocketState>('idle');
  const [cup, setCup] = useState<CupSnapshot | null>(null);
  const [board, setBoard] = useState<BoardType>('classic3');
  const [size, setSize] = useState('4');
  const [joinCode, setJoinCode] = useState((params.get('code') ?? '').toUpperCase());

  const socketRef = useRef<ArenaSocket | null>(null);
  const cupRef = useRef<CupSnapshot | null>(null);
  cupRef.current = cup;
  const connRef = useRef<SocketState>('idle');
  connRef.current = conn;

  const handleMessage = useCallback(
    (message: ServerMessage) => {
      switch (message.type) {
        case 'TOURNAMENT':
          setCup(message);
          break;
        case 'TOURNAMENT_CLOSED':
          setCup(null);
          push({
            title: 'Cup closed',
            body: CLOSE_REASONS[message.reason] ?? message.reason,
            tone: 'info',
          });
          break;
        case 'ERROR':
          audio.play('error');
          push({ title: 'Cup', body: message.message, tone: 'error' });
          break;
        default:
          break;
      }
    },
    [push],
  );

  useEffect(() => {
    if (!token) return;
    const socket = new ArenaSocket(token);
    socketRef.current = socket;
    const offMessage = socket.on(handleMessage);
    const offState = socket.onState(setConn);
    socket.connect();
    return () => {
      offMessage();
      offState();
      socket.close();
      socketRef.current = null;
    };
  }, [token, handleMessage]);

  // Join a cup from a shared link once the socket is ready. Joining again
  // just returns the bracket, so this can safely re-run.
  useEffect(() => {
    const invite = (params.get('code') ?? '').toUpperCase();
    if (!invite || conn !== 'open' || cupRef.current) return;
    socketRef.current?.send({ type: 'JOIN_TOURNAMENT', code: invite });
  }, [conn, params]);

  const copyLink = async () => {
    if (!cup) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tournament?code=${cup.code}`);
      push({ title: 'Link copied', body: 'Send it to the players you want.', tone: 'success' });
    } catch {
      push({ title: 'Copy failed', body: `Share this code: ${cup.code}`, tone: 'error' });
    }
  };

  if (!token) {
    return (
      <div>
        <PageHeader title="Cups" subtitle="Knockout brackets for 2, 4 or 8 players" />
        <EmptyState
          icon="trophy"
          title="Sign in to enter a cup"
          body="A cup pairs real accounts and advances the winners. The server keeps the bracket."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/signin" className="tta-btn tta-btn-primary">
                Sign in
              </Link>
              <Link to="/signup" className="tta-btn tta-btn-ghost">
                Create account
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const remaining = cup ? cup.size - cup.members.length : 0;
  const youReady = cup?.your_match?.ready.includes(user?.id ?? -1) ?? false;

  const roundLabel = (index: number) => {
    if (!cup) return '';
    const total = cup.rounds.length;
    if (index === total - 1) return 'Final';
    if (index === total - 2) return 'Semi-finals';
    return `Round ${index + 1}`;
  };

  return (
    <div>
      <PageHeader
        title="Cups"
        subtitle={cup ? `${cup.size - cup.members.length === 0 ? 'Full bracket' : 'Lobby'} · ${cup.code}` : 'Win your bracket, take the cup'}
        action={
          <span className="tta-chip" style={{ color: conn === 'open' ? 'var(--win)' : 'var(--textDim)' }}>
            <Icon name={conn === 'open' ? 'wifi' : 'wifiOff'} size={12} />
            {conn === 'open' ? 'Connected' : conn === 'connecting' ? 'Connecting' : 'Offline'}
          </span>
        }
      />

      {!cup && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="tta-panel p-4">
            <h2 className="font-display text-base font-semibold">Open a cup</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
              Players join with the code. The bracket starts when the last seat fills.
            </p>

            <div className="mt-3">
              <Segmented value={board} options={BOARDS} onChange={setBoard} ariaLabel="Cup board" />
            </div>
            <div className="mt-2">
              <Segmented value={size} options={SIZES} onChange={setSize} ariaLabel="Cup size" />
            </div>

            <button
              type="button"
              className="tta-btn tta-btn-primary mt-4 w-full"
              disabled={conn !== 'open'}
              onClick={() =>
                socketRef.current?.send({
                  type: 'CREATE_TOURNAMENT',
                  board,
                  size: Number(size),
                })
              }
            >
              <Icon name="trophy" size={15} /> Create cup
            </button>
          </div>

          <div className="tta-panel p-4">
            <h2 className="font-display text-base font-semibold">Join a cup</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
              Enter the code the host gave you.
            </p>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const code = joinCode.trim().toUpperCase();
                if (code.length !== 6) {
                  push({ title: 'Check the code', body: 'A cup code has 6 characters.', tone: 'error' });
                  return;
                }
                socketRef.current?.send({ type: 'JOIN_TOURNAMENT', code });
              }}
            >
              <input
                className="tta-input text-center font-display text-lg uppercase tracking-[0.35em]"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase().slice(0, 6))}
                placeholder="ABC123"
                aria-label="Cup code"
                maxLength={6}
              />
              <button type="submit" className="tta-btn tta-btn-primary shrink-0" disabled={conn !== 'open'}>
                Join
              </button>
            </form>

            <div
              className="mt-4 rounded-lg p-3 text-[0.72rem] leading-relaxed"
              style={{ background: 'var(--panel2)', color: 'var(--textDim)' }}
            >
              <p className="mb-1 font-semibold" style={{ color: 'var(--text)' }}>
                How a cup runs
              </p>
              <p>Lose once and you are out. Both players press Ready before a match opens.</p>
              <p className="mt-1">Each match is a normal ranked room. The champion earns 150 extra XP.</p>
            </div>
          </div>
        </div>
      )}

      {cup && cup.status === 'open' && (
        <div className="tta-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                Cup code
              </p>
              <p className="font-display text-2xl font-semibold tracking-[0.3em]">{cup.code}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="tta-btn tta-btn-ghost !py-1.5 text-xs" onClick={copyLink}>
                <Icon name="copy" size={13} /> Copy link
              </button>
              <button
                type="button"
                className="tta-btn tta-btn-ghost !py-1.5 text-xs"
                onClick={() => socketRef.current?.send({ type: 'LEAVE_TOURNAMENT' })}
              >
                {cup.host_id === user?.id ? 'Close lobby' : 'Leave'}
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                Players {cup.members.length}/{cup.size}
              </p>
              <ul className="space-y-1.5">
                {cup.members.map((person) => (
                  <li key={person.id} className="flex items-center gap-2">
                    <Avatar name={person.display_name} size={26} />
                    <span className="min-w-0 flex-1 truncate text-xs">{person.display_name}</span>
                    <span className="text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
                      {person.rating}
                    </span>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: person.online ? 'var(--win)' : 'var(--textDim)' }}
                      aria-label={person.online ? 'online' : 'offline'}
                    />
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid place-items-center rounded-lg p-4 text-center" style={{ background: 'var(--panel2)' }}>
              {remaining > 0 ? (
                <>
                  <Spinner label={`Waiting for ${remaining} more`} />
                  <p className="mt-2 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
                    The bracket opens when every seat is full.
                  </p>
                </>
              ) : (
                <p className="text-xs">Full. The bracket is starting…</p>
              )}
            </div>
          </div>
        </div>
      )}

      {cup && cup.status !== 'open' && (
        <div className="space-y-3">
          {cup.status === 'finished' && cup.champion && (
            <div
              className="tta-panel flex flex-wrap items-center justify-between gap-3 p-4"
              style={{ borderColor: 'var(--accent)' }}
            >
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: 'var(--panel2)', color: 'var(--accent)' }}>
                  <Icon name="trophy" size={22} />
                </span>
                <div>
                  <p className="font-display text-lg font-semibold">{cup.champion.name}</p>
                  <p className="text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
                    Cup champion · 150 XP bonus
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="tta-btn tta-btn-ghost !py-1.5 text-xs"
                onClick={() => socketRef.current?.send({ type: 'LEAVE_TOURNAMENT' })}
              >
                Done
              </button>
            </div>
          )}

          {cup.status === 'playing' && (
            <div className="tta-panel p-4">
              {cup.your_match?.room ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-base font-semibold">Your match is live</p>
                    <p className="text-[0.72rem]" style={{ color: 'var(--textDim)' }}>
                      {cup.your_match.opponent?.display_name ?? 'Your rival'} is waiting on the board.
                    </p>
                  </div>
                  <Link
                    to={`/online?room=${cup.your_match.room}`}
                    className="tta-btn tta-btn-primary"
                  >
                    <Icon name="play" size={14} /> Play now
                  </Link>
                </div>
              ) : cup.your_match ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-base font-semibold">
                      Next: {cup.your_match.opponent?.display_name ?? 'TBD'}
                    </p>
                    <p className="text-[0.72rem]" style={{ color: 'var(--textDim)' }}>
                      {cup.your_match.opponent && !cup.your_match.opponent.online
                        ? 'Your rival is offline. The match waits for them.'
                        : youReady
                          ? 'You are ready. The board opens when your rival is ready.'
                          : 'Both players must press Ready to open the room.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="tta-btn tta-btn-primary"
                    disabled={youReady || (cup.your_match.opponent ? !cup.your_match.opponent.online : false)}
                    onClick={() => socketRef.current?.send({ type: 'TOURNAMENT_READY' })}
                  >
                    <Icon name="check" size={14} /> {youReady ? 'Ready' : 'I am ready'}
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Spinner label="Waiting for the other matches" />
                  <button
                    type="button"
                    className="ml-auto text-xs underline"
                    onClick={() => socketRef.current?.send({ type: 'LEAVE_TOURNAMENT' })}
                  >
                    Leave cup
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="tta-panel overflow-x-auto p-3">
            <div className="flex min-w-max gap-3">
              {cup.rounds.map((round, roundIndex) => (
                <div key={roundIndex} className="w-52 shrink-0">
                  <p className="mb-2 text-[0.65rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                    {roundLabel(roundIndex)}
                  </p>
                  <div className="flex h-full flex-col justify-around gap-2">
                    {round.map((match) => (
                      <CupMatchCard key={`${match.round}-${match.index}`} match={match} you={user?.id ?? -1} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CupMatchCard({ match, you }: { match: CupMatch; you: number }) {
  const slot = (side: 'a' | 'b') => {
    const player = match[side];
    if (!player) return null;
    const won = match.winner?.id === player.id;
    const lost = match.winner !== null && !won;
    return (
      <div className="flex items-center gap-1.5">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: match.ready.includes(player.id) ? 'var(--win)' : 'var(--border)' }}
          aria-hidden
        />
        <span
          className={`min-w-0 flex-1 truncate text-[0.72rem] ${player.id === you ? 'font-semibold' : ''}`}
          style={{ color: lost ? 'var(--textDim)' : 'var(--text)' }}
        >
          {player.name}
          {player.id === you ? ' (you)' : ''}
        </span>
        {won && <Icon name="check" size={11} />}
      </div>
    );
  };

  return (
    <div className="rounded-lg p-2" style={{ background: 'var(--panel2)', opacity: match.winner ? 0.92 : 1 }}>
      {slot('a')}
      <div className="my-1 h-px" style={{ background: 'var(--border)' }} />
      {slot('b')}
      {match.room && (
        <p className="mt-1.5 flex items-center gap-1 text-[0.58rem]" style={{ color: 'var(--accent)' }}>
          <Icon name="wifi" size={9} /> Live · {match.room}
        </p>
      )}
    </div>
  );
}
