import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { PageHeader } from '../app/Shell';
import { Board } from '../ui/Board';
import { ResultOverlay } from '../ui/ResultOverlay';
import { Avatar, EmptyState, Segmented, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { ArenaSocket, type BoardType, type RoomSnapshot, type ServerMessage, type SocketState } from '../lib/socket';
import { api } from '../lib/api';
import { ReportDialog } from '../ui/ReportDialog';
import { BOARD_LABELS, sessionFromServer } from '../game/session';
import { audio } from '../lib/audio';
import { useAuth } from '../store/auth';
import { useReducedMotion, useSettings } from '../store/settings';
import { THEME_MAP } from '../ui/themes';
import { useGameLook } from '../ui/gameLook';
import type { Player } from '../game/engine';

const BOARDS: Array<{ value: BoardType; label: string }> = [
  { value: 'classic3', label: '3×3' },
  { value: 'classic4', label: '4×4' },
  { value: 'classic5', label: '5×5' },
  { value: 'ultimate', label: 'Ultimate' },
  { value: 'othello', label: 'Othello' },
  { value: 'connect4', label: 'Connect 4' },
];

const EMOTES = ['😂', '😮', '👏', '😢', '🎉', '🔥', '🤝', '😎'];

export default function OnlinePage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const refresh = useAuth((s) => s.refresh);
  const push = useToasts((s) => s.push);
  const reduced = useReducedMotion();
  const customMarks = useSettings((s) => s.customMarks);
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [conn, setConn] = useState<SocketState>('idle');
  const [board, setBoard] = useState<BoardType>(() => {
    const requested = params.get('board');
    return BOARDS.some((option) => option.value === requested)
      ? (requested as BoardType)
      : 'classic3';
  });
  // Theme and pieces follow the board in the room.
  const look = useGameLook(board);
  const theme = look.theme;
  const myPieces = look.pieceSet;
  const rivalPieces = look.opponentPieceSet;
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [queueing, setQueueing] = useState(false);
  const [joinCode, setJoinCode] = useState((params.get('room') ?? '').toUpperCase());
  const [emote, setEmote] = useState<{ emoji: string; from: string; id: number } | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [invited, setInvited] = useState<string[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);

  const socketRef = useRef<ArenaSocket | null>(null);
  const cupRef = useRef<string | null>(null);
  const roomRef = useRef<RoomSnapshot | null>(null);
  roomRef.current = room;
  const resultTimer = useRef<number | null>(null);

  const handleMessage = useCallback(
    (message: ServerMessage) => {
      switch (message.type) {
        case 'ROOM':
          cupRef.current = message.tournament;
          setRoom(message);
          setQueueing(false);
          break;
        case 'QUEUED':
          setQueueing(true);
          break;
        case 'QUEUE_CANCELLED':
          setQueueing(false);
          break;
        case 'ERROR':
          setQueueing(false);
          audio.play('error');
          push({ title: 'Arena', body: message.message, tone: 'error' });
          break;
        case 'EMOTE':
          audio.play('notify');
          setEmote({ emoji: message.emoji, from: message.from, id: Date.now() });
          break;
        case 'ROOM_CLOSED': {
          setRoom(null);
          setQueueing(false);
          setShowResult(false);
          const cupCode = cupRef.current;
          cupRef.current = null;
          if (cupCode) navigate(`/tournament?code=${cupCode}`);
          break;
        }
        case 'GAME_START':
          audio.play('start');
          setShowResult(false);
          break;
        case 'RIVAL_OFFLINE':
          push({ title: 'Rival disconnected', body: `${message.name} may reconnect shortly.`, tone: 'info' });
          break;
        case 'RIVAL_BACK':
          push({ title: 'Rival is back', body: `${message.name} reconnected.`, tone: 'success' });
          break;
        default:
          break;
      }
    },
    [push, navigate],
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

  // Join a room from an invite link once the socket is ready. The server
  // treats a repeated join as a seat restore, so this can safely re-run.
  useEffect(() => {
    const invite = (params.get('room') ?? '').toUpperCase();
    if (!invite || conn !== 'open' || roomRef.current) return;
    socketRef.current?.send({ type: 'JOIN_ROOM', code: invite });
  }, [conn, params]);

  useEffect(() => {
    if (!emote) return;
    const timer = window.setTimeout(() => setEmote(null), 2600);
    return () => window.clearTimeout(timer);
  }, [emote]);

  // Othello: sound when discs change hands. Offline play does this in the match
  // hook; online snapshots are the only signal the client gets.
  const lastDiscs = useRef<{ X: number; O: number } | null>(null);
  useEffect(() => {
    const state = room?.state;
    if (!state || state.kind !== 'othello') {
      lastDiscs.current = null;
      return;
    }
    const counts = {
      X: state.board.filter((cell) => cell === 'X').length,
      O: state.board.filter((cell) => cell === 'O').length,
    };
    if (
      lastDiscs.current &&
      (lastDiscs.current.X !== counts.X || lastDiscs.current.O !== counts.O)
    ) {
      audio.play('flip');
    }
    lastDiscs.current = counts;
  }, [room?.state]);

  const friendsQuery = useQuery({
    queryKey: ['friends', 'list'],
    queryFn: () => api.friends(token as string),
    enabled: Boolean(token) && room?.status === 'waiting',
  });

  const finished = room?.status === 'finished';

  useEffect(() => {
    if (resultTimer.current) window.clearTimeout(resultTimer.current);
    if (!finished) {
      setShowResult(false);
      return;
    }
    const mine = room?.players.find((p) => p.mark === room.you.mark);
    const status = room?.state?.result;
    if (status && status.status !== 'playing') {
      audio.play(
        status.status === 'draw' ? 'draw' : status.winner === mine?.mark ? 'win' : 'lose',
      );
    }
    resultTimer.current = window.setTimeout(() => setShowResult(true), 900);
    if (user) void refresh();
    return () => {
      if (resultTimer.current) window.clearTimeout(resultTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, room?.code]);

  if (!token) {
    return (
      <div>
        <PageHeader title="Online arena" subtitle="Live rooms against real people" />
        <EmptyState
          icon="wifi"
          title="Sign in to play online"
          body="Online matches need an account so the server can guard the board and keep your rating. It takes one click as a guest."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/signin" className="tta-btn tta-btn-primary">
                Sign in
              </Link>
              <Link to="/signup" className="tta-btn tta-btn-ghost">
                Create account
              </Link>
              <Link to="/play/ai" className="tta-btn tta-btn-ghost">
                Play offline
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const inviteFriend = async (username: string) => {
    if (!room) return;
    setInviteBusy(username);
    try {
      await api.sendRoomInvite(username, room.code, token as string);
      setInvited((list) => [...list, username]);
      push({ title: 'Invite sent', body: 'Your friend gets it at once.', tone: 'success' });
    } catch (error) {
      push({
        title: 'Invite not sent',
        body: error instanceof Error ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setInviteBusy(null);
    }
  };

  const session = room?.state ? sessionFromServer(room.state) : null;
  const isSpectator = room?.you.slot === 'spectator';
  const myMark = (room?.you.mark ?? 'X') as Player;
  const me = isSpectator ? undefined : room?.players.find((p) => p.mark === room.you.mark);
  const rival = isSpectator ? undefined : room?.players.find((p) => p.mark !== room.you.mark);
  const seatX = room?.players.find((p) => p.mark === 'X');
  const seatO = room?.players.find((p) => p.mark === 'O');
  const myTurn = Boolean(
    !isSpectator && session && session.result.status === 'playing' && session.turn === myMark,
  );
  const themeMeta = THEME_MAP[theme];
  const onlineBoard = session?.boardType ?? room?.board_type;
  const markLabel = (mark: 'X' | 'O') =>
    onlineBoard === 'othello'
      ? mark === 'X'
        ? 'Black'
        : 'White'
      : onlineBoard === 'connect4'
        ? mark === 'X'
          ? 'Red'
          : 'Yellow'
        : mark;

  const sendMove = (move: { index?: number; board?: number; cell?: number }) => {
    if (!socketRef.current || !session || !myTurn) return;
    socketRef.current.send({ type: 'MAKE_MOVE', ...move });
  };

  const copyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}/online?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      push({ title: 'Invite copied', body: 'Send the link to a friend.', tone: 'success' });
    } catch {
      push({ title: 'Copy failed', body: `Share this code: ${room.code}`, tone: 'error' });
    }
  };

  const statusChip = (status: SocketState) => {
    const map: Record<SocketState, { text: string; color: string; icon: string }> = {
      idle: { text: 'Offline', color: 'var(--textDim)', icon: 'wifiOff' },
      connecting: { text: 'Connecting', color: 'var(--accent)', icon: 'wifi' },
      open: { text: 'Connected', color: 'var(--win)', icon: 'wifi' },
      closed: { text: 'Reconnecting', color: 'var(--accent2)', icon: 'wifiOff' },
    };
    const item = map[status];
    return (
      <span className="tta-chip" style={{ color: item.color }}>
        <Icon name={item.icon} size={12} /> {item.text}
      </span>
    );
  };

  return (
    <div>
      <PageHeader
        title="Online arena"
        subtitle={
          room
            ? `${isSpectator ? 'Watching' : 'Room'} ${room.code}`
            : 'Private rooms and quick matches'
        }
        action={statusChip(conn)}
      />

      {!room && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="tta-panel p-4">
            <h2 className="font-display text-base font-semibold">Start a match</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
              Pick a board, then create a private room or ask the arena for a random rival.
            </p>

            <div className="mt-3">
              <Segmented value={board} options={BOARDS} onChange={setBoard} ariaLabel="Online board" />
            </div>

            <button
              type="button"
              className="tta-btn tta-btn-primary mt-4 w-full"
              disabled={conn !== 'open' || queueing}
              onClick={() => socketRef.current?.send({ type: 'CREATE_ROOM', board, starter: 'random' })}
            >
              <Icon name="link" size={15} /> Create private room
            </button>

            <button
              type="button"
              className="tta-btn tta-btn-ghost mt-2 w-full"
              disabled={conn !== 'open' || queueing}
              onClick={() => socketRef.current?.send({ type: 'QUICK_MATCH', board })}
            >
              <Icon name="bolt" size={15} /> Quick match
            </button>

            {queueing && (
              <div className="mt-3 flex items-center justify-between rounded-lg px-3 py-2" style={{ background: 'var(--panel2)' }}>
                <Spinner label="Looking for a rival" />
                <button
                  type="button"
                  className="text-xs underline"
                  onClick={() => socketRef.current?.send({ type: 'CANCEL_QUEUE' })}
                >
                  Cancel
                </button>
              </div>
            )}

            {conn !== 'open' && (
              <p className="mt-2 text-[0.7rem]" style={{ color: 'var(--accent2)' }}>
                Waiting for the server connection. Check that the API is running.
              </p>
            )}
          </div>

          <div className="tta-panel p-4">
            <h2 className="font-display text-base font-semibold">Join with a code</h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
              Six characters. Case does not matter.
            </p>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const code = joinCode.trim().toUpperCase();
                if (code.length !== 6) {
                  push({ title: 'Check the code', body: 'A room code has 6 characters.', tone: 'error' });
                  return;
                }
                socketRef.current?.send({ type: 'JOIN_ROOM', code });
              }}
            >
              <input
                className="tta-input text-center font-display text-lg tracking-[0.35em] uppercase"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase().slice(0, 6))}
                placeholder="ABC123"
                aria-label="Room code"
                maxLength={6}
              />
              <button type="submit" className="tta-btn tta-btn-primary shrink-0" disabled={conn !== 'open'}>
                Join
              </button>
              <button
                type="button"
                className="tta-btn tta-btn-ghost shrink-0 !px-2.5"
                disabled={conn !== 'open'}
                title="Watch this room without playing"
                aria-label="Watch the room"
                onClick={() => {
                  const code = joinCode.trim().toUpperCase();
                  if (code.length !== 6) {
                    push({ title: 'Check the code', body: 'A room code has 6 characters.', tone: 'error' });
                    return;
                  }
                  socketRef.current?.send({ type: 'WATCH_ROOM', code });
                }}
              >
                <Icon name="eye" size={15} />
              </button>
            </form>

            <div className="mt-4 rounded-lg p-3 text-[0.72rem] leading-relaxed" style={{ background: 'var(--panel2)', color: 'var(--textDim)' }}>
              <p className="mb-1 font-semibold" style={{ color: 'var(--text)' }}>
                How online play works
              </p>
              <p>The server owns the board. It rejects wrong turns, taken cells and moves after the end.</p>
              <p className="mt-1">If your rival drops, you have a short window to reconnect before the match is awarded.</p>
            </div>
          </div>
        </div>
      )}

      {room && (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <Seat
                name={
                  isSpectator
                    ? (seatX?.display_name ?? 'X')
                    : (me?.display_name ?? user?.display_name ?? 'You')
                }
                rating={isSpectator ? (seatX?.rating ?? 0) : (me?.rating ?? user?.rating ?? 1000)}
                mark={isSpectator ? 'X' : myMark}
                active={isSpectator ? session?.turn === 'X' && session?.result.status === 'playing' : myTurn}
                connected={isSpectator ? (seatX?.connected ?? false) : (me?.connected ?? true)}
                label={isSpectator ? 'X' : 'You'}
              />
              <div className="text-center">
                <p className="font-display text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                  {!session || room.status === 'waiting'
                    ? isSpectator
                      ? 'Waiting for players'
                      : 'Waiting for a rival'
                    : isSpectator
                      ? session.result.status === 'playing'
                        ? `${markLabel(session.turn)} to move`
                        : session.result.status === 'draw'
                          ? 'Draw'
                          : `${markLabel(session.result.winner ?? 'X')} wins`
                      : session.result.status === 'playing'
                        ? myTurn
                          ? 'Your move'
                          : 'Rival thinking'
                        : session.result.status === 'draw'
                          ? 'Draw'
                          : `${markLabel(session.result.winner ?? 'X')} wins`}
                </p>
                <p className="text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
                  Move {session?.moves ?? 0}
                  {onlineBoard === 'othello' && session?.scores
                    ? ` · Black ${session.scores.X} · White ${session.scores.O}`
                    : ''}
                  {session?.passed ? ' · pass' : ''}
                </p>
              </div>
              <Seat
                name={
                  isSpectator
                    ? (seatO?.display_name ?? 'Waiting…')
                    : (rival?.display_name ?? 'Waiting…')
                }
                rating={isSpectator ? (seatO?.rating ?? 0) : (rival?.rating ?? 0)}
                mark={isSpectator ? 'O' : (rival?.mark ?? (myMark === 'X' ? 'O' : 'X'))}
                active={
                  isSpectator
                    ? session?.turn === 'O' && session?.result.status === 'playing'
                    : !myTurn && session?.result.status === 'playing'
                }
                connected={isSpectator ? (seatO?.connected ?? false) : (rival?.connected ?? false)}
                align="right"
                label={isSpectator ? 'O' : 'Rival'}
              />
            </div>

            <div className="tta-panel relative p-3 sm:p-4">
              {room.status === 'waiting' ? (
                <div className="grid min-h-[16rem] place-items-center px-4 text-center">
                  <div>
                    <Spinner label={isSpectator ? 'Waiting for players' : 'Waiting for your rival'} />
                    <p className="mt-3 font-display text-3xl font-semibold tracking-[0.3em]">{room.code}</p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                      {!isSpectator && (
                        <button type="button" className="tta-btn tta-btn-ghost !py-1.5 text-xs" onClick={copyInvite}>
                          <Icon name="copy" size={13} /> Copy invite link
                        </button>
                      )}
                      <button
                        type="button"
                        className="tta-btn tta-btn-ghost !py-1.5 text-xs"
                        onClick={() => {
                          socketRef.current?.send({ type: 'LEAVE_ROOM' });
                          setRoom(null);
                        }}
                      >
                        {isSpectator ? 'Stop watching' : 'Cancel room'}
                      </button>
                    </div>

                    {!isSpectator && (
                    <div
                      className="mx-auto mt-4 w-full max-w-xs border-t pt-3 text-left"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <p className="mb-1.5 flex items-center gap-1 text-[0.7rem] font-semibold">
                        <Icon name="users" size={12} /> Invite a friend
                      </p>
                      {friendsQuery.isLoading && <Spinner label="Loading friends" />}
                      {friendsQuery.data && friendsQuery.data.people.length === 0 && (
                        <p className="text-[0.68rem]" style={{ color: 'var(--textDim)' }}>
                          Add friends to invite them here. You can still share the code.
                        </p>
                      )}
                      <ul className="max-h-40 space-y-1 overflow-y-auto">
                        {(friendsQuery.data?.people ?? []).map((person) => {
                          const sent = invited.includes(person.username);
                          return (
                            <li key={person.id} className="flex items-center gap-1.5">
                              <span className="min-w-0 flex-1 truncate text-[0.7rem]">
                                {person.display_name}
                                <span style={{ color: 'var(--textDim)' }}>
                                  {' '}
                                  · {person.online ? 'online' : 'offline'}
                                </span>
                              </span>
                              <button
                                type="button"
                                className="tta-btn tta-btn-primary !px-2 !py-0.5 text-[0.65rem]"
                                disabled={sent || inviteBusy === person.username}
                                onClick={() => void inviteFriend(person.username)}
                              >
                                {sent ? 'Sent' : inviteBusy === person.username ? 'Sending…' : 'Invite'}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    )}
                  </div>
                </div>
              ) : session ? (
                <Board
                  session={session}
                  myMark={myMark}
                  myPieces={myPieces}
                  rivalPieces={rivalPieces}
                  customMarks={customMarks}
                  reduced={reduced}
                  interactive={myTurn}
                  onPlay={sendMove}
                  canPlay={() => myTurn}
                  lastMove={session.last}
                />
              ) : null}

              {session && !isSpectator && (
                <ResultOverlay
                open={showResult && room.status === 'finished'}
                result={session.result}
                myMark={myMark}
                mode="online"
                scores={onlineBoard === 'othello' ? session.scores : undefined}
                particles={themeMeta.particles}
                reduced={reduced}
                pending={Boolean(me?.rematch) && !rival?.rematch}
                rematchNote={
                  me?.rematch && !rival?.rematch
                    ? 'Waiting for rival…'
                    : rival?.rematch && !me?.rematch
                      ? 'Accept rematch'
                      : 'Rematch'
                }
                onRematch={() => socketRef.current?.send({ type: 'REMATCH' })}
                onExit={() => {
                  const cupCode = cupRef.current;
                  socketRef.current?.send({ type: 'LEAVE_ROOM' });
                  cupRef.current = null;
                  setRoom(null);
                  if (cupCode) navigate(`/tournament?code=${cupCode}`);
                }}
                />
              )}
            </div>

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {isSpectator && (
                  <span className="tta-chip" style={{ color: 'var(--textDim)' }}>
                    <Icon name="eye" size={12} /> Watching
                  </span>
                )}
                {!isSpectator && EMOTES.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Send ${emoji}`}
                    onClick={() => socketRef.current?.send({ type: 'EMOTE', emoji })}
                    className="grid h-8 w-8 place-items-center rounded-lg text-base transition-transform hover:-translate-y-0.5"
                    style={{ background: 'var(--panel2)' }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
                onClick={() => {
                  socketRef.current?.send({ type: 'LEAVE_ROOM' });
                  setRoom(null);
                }}
              >
                <Icon name="logout" size={13} /> {isSpectator ? 'Stop watching' : 'Leave'}
              </button>
            </div>
          </div>

          <aside className="space-y-3">
            <div className="tta-panel p-3.5">
              <h2 className="text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                Room
              </h2>
              <div className="mt-1 flex items-center justify-between">
                <p className="font-display text-xl font-semibold tracking-[0.2em]">{room.code}</p>
                <button type="button" onClick={copyInvite} aria-label="Copy invite link" className="rounded-lg p-1.5" style={{ color: 'var(--accent)' }}>
                  <Icon name="copy" size={16} />
                </button>
              </div>
              <p className="mt-1 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
                {BOARD_LABELS[session?.boardType ?? room.board_type]} · {room.status}
              </p>
              {room.tournament && (
                <Link
                  to={`/tournament?code=${room.tournament}`}
                  className="mt-2 flex items-center gap-1 text-[0.68rem]"
                  style={{ color: 'var(--accent)' }}
                >
                  <Icon name="trophy" size={11} /> Cup match · back to bracket
                </Link>
              )}
            </div>

            <div className="tta-panel p-3.5 text-[0.72rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
              <p className="font-semibold" style={{ color: 'var(--text)' }}>
                Your skin stays yours
              </p>
              <p>Only you see this theme and these pieces. Your rival keeps their own look.</p>
            </div>

            {rival && (
              <button
                type="button"
                className="tta-btn tta-btn-ghost w-full !py-1.5 text-xs"
                onClick={() => setReportOpen(true)}
              >
                <Icon name="flag" size={12} /> Report {rival.display_name}
              </button>
            )}
          </aside>
        </div>
      )}

      {rival && (
        <ReportDialog
          open={reportOpen}
          username={rival.username}
          displayName={rival.display_name}
          token={token}
          onClose={() => setReportOpen(false)}
        />
      )}

      <AnimatePresence>
        {emote && (
          <motion.div
            key={emote.id}
            initial={{ opacity: 0, y: 20, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            className="pointer-events-none fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-full px-4 py-2 text-sm"
            style={{ background: 'var(--panel2)', border: '1px solid var(--border)' }}
          >
            <span className="mr-2 text-lg">{emote.emoji}</span>
            <span style={{ color: 'var(--textDim)' }}>{emote.from}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Seat({
  name,
  rating,
  mark,
  active,
  connected,
  align = 'left',
  label,
}: {
  name: string;
  rating: number;
  mark: Player;
  active: boolean;
  connected: boolean;
  align?: 'left' | 'right';
  label: string;
}) {
  return (
    <div className={`flex min-w-0 items-center gap-2 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <span className="relative">
        <Avatar name={name} size={34} />
        <span
          className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border"
          style={{ background: connected ? 'var(--win)' : 'var(--accent2)', borderColor: 'var(--bg)' }}
          aria-label={connected ? 'connected' : 'offline'}
        />
        {active && (
          <span className="absolute -inset-1 -z-10 rounded-full" style={{ boxShadow: '0 0 16px 2px var(--accent)', opacity: 0.55 }} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block max-w-[7rem] truncate text-xs font-semibold">{name}</span>
        <span className="block text-[0.62rem]" style={{ color: active ? 'var(--accent)' : 'var(--textDim)' }}>
          {label} · {mark} · {rating}
        </span>
      </span>
    </div>
  );
}
