import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../app/Shell';
import { Board } from '../ui/Board';
import { ResultOverlay } from '../ui/ResultOverlay';
import { Avatar, Segmented, Toggle, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { useLocalMatch } from '../game/useLocalMatch';
import { bestMove } from '../game/hint';
import { BOARD_LABELS, type BoardType, type MatchMove, type Session } from '../game/session';
import type { Difficulty } from '../game/ai';
import { useAuth } from '../store/auth';
import { useProgress, XP_RULES } from '../store/progress';
import { useReducedMotion, useSettings } from '../store/settings';
import { THEME_MAP } from '../ui/themes';
import { useGameLook } from '../ui/gameLook';
import { audio } from '../lib/audio';
import { api } from '../lib/api';

const BOARD_OPTIONS = [
  { value: 'classic3' as BoardType, label: '3×3' },
  { value: 'classic4' as BoardType, label: '4×4' },
  { value: 'classic5' as BoardType, label: '5×5' },
  { value: 'ultimate' as BoardType, label: 'Ultimate' },
  { value: 'othello' as BoardType, label: 'Othello' },
  { value: 'connect4' as BoardType, label: 'Connect 4' },
];

const DIFFICULTIES: Array<{
  value: Difficulty;
  label: string;
  hint: string;
  othelloHint: string;
  connectHint: string;
}> = [
  {
    value: 'easy',
    label: 'Easy',
    hint: 'Plays at random',
    othelloHint: 'Plays at random',
    connectHint: 'Plays at random',
  },
  {
    value: 'medium',
    label: 'Medium',
    hint: 'Takes wins, blocks threats',
    othelloHint: 'Takes corners and edges',
    connectHint: 'Takes wins, blocks threats',
  },
  {
    value: 'hard',
    label: 'Hard',
    hint: 'Perfect play on 3×3',
    othelloHint: 'Searches 3 moves ahead',
    connectHint: 'Searches 5 moves ahead',
  },
  {
    value: 'expert',
    label: 'Expert',
    hint: 'Perfect, deeper search',
    othelloHint: 'Searches 5 moves ahead',
    connectHint: 'Searches 7 moves ahead',
  },
];

export default function GamePage() {
  const { mode: routeMode } = useParams<{ mode: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode: 'ai' | 'local' = routeMode === 'local' ? 'local' : 'ai';

  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const refresh = useAuth((s) => s.refresh);
  const recordMatch = useProgress((s) => s.recordMatch);
  const displayName = useProgress((s) => s.displayName);
  const push = useToasts((s) => s.push);

  const customMarks = useSettings((s) => s.customMarks);
  const reduced = useReducedMotion();

  const [boardType, setBoardType] = useState<BoardType>(() => {
    const requested = searchParams.get('board');
    return requested === 'othello' || requested === 'connect4' ? requested : 'classic3';
  });
  // Theme and pieces follow the board that is on the table.
  const look = useGameLook(boardType);
  const theme = look.theme;
  const myPieces = look.pieceSet;
  const rivalPieces = look.opponentPieceSet;
  const [difficulty, setDifficulty] = useState<Difficulty>('hard');
  const [humanMark, setHumanMark] = useState<'X' | 'O'>('X');
  const [timed, setTimed] = useState(false);
  const [starter, setStarter] = useState<'X' | 'O'>('X');
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [xpShown, setXpShown] = useState(0);
  const [hint, setHint] = useState<MatchMove | null>(null);

  const overlayTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (overlayTimer.current) window.clearTimeout(overlayTimer.current);
    },
    [],
  );

  const xpFor = useCallback(
    (outcome: 'win' | 'loss' | 'draw') => {
      const base = XP_RULES[outcome];
      return mode === 'local' ? Math.round(base * 0.6) : base;
    },
    [mode],
  );

  const onFinish = useCallback(
    (ended: Session) => {
      const draw = ended.result.status === 'draw';
      const outcome: 'win' | 'loss' | 'draw' =
        mode === 'ai' ? (draw ? 'draw' : ended.result.winner === humanMark ? 'win' : 'loss') : draw ? 'draw' : 'win';
      const xp = xpFor(outcome);

      recordMatch(
        {
          mode,
          board: boardType,
          difficulty: mode === 'ai' ? difficulty : undefined,
          result: outcome,
          moves: ended.moves,
          opponent: mode === 'ai' ? `AI · ${difficulty}` : `Local · ${ended.result.winner ?? 'draw'}`,
        },
        xp,
      );
      setXpShown(xp);
      if (overlayTimer.current) window.clearTimeout(overlayTimer.current);
      overlayTimer.current = window.setTimeout(() => setOverlayOpen(true), 950);

      if (token) {
        void api
          .reportResult(
            {
              board_type: boardType,
              mode,
              result: outcome,
              move_count: Math.max(1, ended.moves),
              difficulty: mode === 'ai' ? difficulty : undefined,
            },
            token,
          )
          .then((report) => {
            setXpShown(report.xp_awarded);
            if (report.unlocked.length > 0) {
              push({
                title: 'Achievement unlocked',
                body: `${report.unlocked.length} new award${report.unlocked.length > 1 ? 's' : ''} added.`,
                tone: 'success',
              });
              audio.play('achievement');
            }
            void refresh();
          })
          .catch(() => {
            push({ title: 'Saved offline', body: 'The server did not confirm this match yet.', tone: 'info' });
          });
      }
    },
    [boardType, difficulty, humanMark, mode, push, recordMatch, refresh, token, xpFor],
  );

  const { session, thinking, timeLeft, play, undo, canUndo, reset, canPlay } = useLocalMatch(
    { boardType, mode, difficulty, humanMark, timed },
    onFinish,
  );

  // A hint belongs to one position only.
  useEffect(() => setHint(null), [session.moves, boardType]);

  const rivalName = mode === 'ai' ? `AI · ${difficulty}` : 'Player 2';
  const myName = mode === 'ai' ? user?.display_name ?? displayName : user?.display_name ?? displayName;
  const rivalMark = humanMark === 'X' ? 'O' : 'X';
  const themeMeta = THEME_MAP[theme];
  const isOthello = boardType === 'othello';
  const isConnect = boardType === 'connect4';
  const markName = (mark: 'X' | 'O') =>
    isOthello ? (mark === 'X' ? 'Black' : 'White') : isConnect ? (mark === 'X' ? 'Red' : 'Yellow') : mark;

  const requestHint = () => {
    if (session.result.status !== 'playing' || thinking) return;
    if (mode === 'ai' && session.turn !== humanMark) return;
    setHint(bestMove(session));
  };

  const rematch = () => {
    const nextStarter = session.result.winner === 'O' ? 'O' : 'X';
    setStarter(nextStarter);
    setOverlayOpen(false);
    reset(nextStarter);
  };

  const restart = () => {
    setOverlayOpen(false);
    reset(starter);
  };

  const turnLabel =
    session.result.status !== 'playing'
      ? session.result.status === 'draw'
        ? 'Draw'
        : `${markName(session.result.winner ?? 'X')} wins`
      : session.turn === humanMark
        ? mode === 'ai'
          ? 'Your turn'
          : `${session.turn} to play`
        : mode === 'ai'
          ? 'AI is thinking'
          : `${session.turn} to play`;

  const myTurnActive = session.turn === humanMark && session.result.status === 'playing';

  return (
    <div>
      <PageHeader
        title={mode === 'ai' ? 'Solo arena' : 'Same device'}
        subtitle={BOARD_LABELS[boardType]}
        action={
          <button type="button" onClick={() => navigate('/home')} className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="arrowLeft" size={13} /> Home
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="relative">
          <div className="mb-2 flex items-center justify-between gap-2">
            <PlayerPill
              name={mode === 'ai' ? myName : 'Player 1'}
              mark={humanMark}
              markLabel={markName(humanMark)}
              active={myTurnActive}
              label="You"
            />
            <div className="text-center">
              <p className="text-[0.68rem] uppercase tracking-widest" style={{ color: 'var(--textDim)' }}>
                {thinking ? 'thinking' : 'turn'}
              </p>
              <p className="font-display text-sm font-semibold" style={{ color: 'var(--accent)' }}>
                {turnLabel}
              </p>
              {timed && timeLeft !== null && session.result.status === 'playing' && (
                <p className="flex items-center justify-center gap-1 text-[0.68rem]" style={{ color: timeLeft <= 5 ? 'var(--accent2)' : 'var(--textDim)' }}>
                  <Icon name="clock" size={11} /> {timeLeft}s
                </p>
              )}
            </div>
            <PlayerPill
              name={rivalName}
              mark={rivalMark}
              markLabel={markName(rivalMark)}
              active={session.turn === rivalMark && session.result.status === 'playing'}
              align="right"
              label={mode === 'ai' ? 'AI' : 'Player 2'}
            />
          </div>

          <div className="tta-panel relative p-3 sm:p-4">
            <Board
              session={session}
              myMark={humanMark}
              myPieces={myPieces}
              rivalPieces={rivalPieces}
              customMarks={customMarks}
              reduced={reduced}
              interactive={mode === 'local' || myTurnActive}
              onPlay={play}
              canPlay={canPlay}
              lastMove={session.last}
              hintMove={hint}
            />
            <ResultOverlay
              open={overlayOpen && session.result.status !== 'playing'}
              result={session.result}
              myMark={humanMark}
              mode={mode}
              scores={isOthello ? session.scores : undefined}
              winnerLabel={
                (isOthello || isConnect) && session.result.winner
                  ? markName(session.result.winner)
                  : undefined
              }
              xp={xpShown}
              particles={themeMeta.particles}
              reduced={reduced}
              onRematch={rematch}
              onExit={() => navigate('/home')}
              rematchNote="Next round"
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-xs" style={{ color: 'var(--textDim)' }}>
            <span>
              {isOthello && session.scores
                ? `Black ${session.scores.X} · White ${session.scores.O} · ${
                    64 - session.scores.X - session.scores.O
                  } empty · move ${session.moves}${session.passed ? ' · pass' : ''}`
                : `Move ${session.moves} · ${BOARD_LABELS[boardType]}`}
              {session.passed && session.result.status === 'playing' && (
                <span style={{ color: 'var(--accent2)' }}>
                  {' '}
                  · {markName(rivalMark)} has no move
                </span>
              )}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
                onClick={requestHint}
                disabled={session.result.status !== 'playing' || thinking || (mode === 'ai' && session.turn !== humanMark)}
              >
                <Icon name="sparkles" size={13} /> Hint
              </button>
              <button
                type="button"
                className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
                onClick={undo}
                disabled={!canUndo}
              >
                <Icon name="arrowLeft" size={13} /> Undo
              </button>
              <button type="button" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs" onClick={restart}>
                <Icon name="refresh" size={13} /> Restart
              </button>
              <Link to="/settings" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
                <Icon name="palette" size={13} /> Look
              </Link>
            </div>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="tta-panel p-3.5">
            <h2 className="mb-2 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Board
            </h2>
            <Segmented value={boardType} options={BOARD_OPTIONS} onChange={(value) => setBoardType(value)} ariaLabel="Board size" />
            <p className="mt-2 text-[0.7rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
              {boardType === 'othello'
                ? 'Trap rival discs between yours to flip them. Most discs at the end wins.'
                : boardType === 'connect4'
                  ? 'Drop a disc in a column. Line up four in a row, column or diagonal.'
                  : boardType === 'classic3'
                  ? 'Three in a row. The classic.'
                  : boardType === 'ultimate'
                    ? 'Win small boards to win the big one.'
                    : 'Four in a row wins. The board grows, so does the search.'}
            </p>
          </div>

          {mode === 'ai' && (
            <div className="tta-panel p-3.5">
              <h2 className="mb-2 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                Difficulty
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                {DIFFICULTIES.map((option) => {
                  const active = option.value === difficulty;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setDifficulty(option.value)}
                      aria-pressed={active}
                      className="rounded-lg border px-2 py-1.5 text-left text-xs transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        background: active ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : 'transparent',
                      }}
                    >
                      <span className="block font-semibold">{option.label}</span>
                      <span className="block text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
                        {isOthello ? option.othelloHint : isConnect ? option.connectHint : option.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3">
                <h3 className="mb-1 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                  Your mark
                </h3>
                <Segmented
                  value={humanMark}
                  options={
                    isOthello
                      ? [
                          { value: 'X' as const, label: 'Play Black (first)' },
                          { value: 'O' as const, label: 'Play White' },
                        ]
                      : isConnect
                        ? [
                            { value: 'X' as const, label: 'Play Red (first)' },
                            { value: 'O' as const, label: 'Play Yellow' },
                          ]
                        : [
                            { value: 'X' as const, label: 'Play X (first)' },
                            { value: 'O' as const, label: 'Play O' },
                          ]
                  }
                  onChange={(value) => setHumanMark(value)}
                  ariaLabel="Your mark"
                />
              </div>
            </div>
          )}

          <div className="tta-panel px-3.5 py-1.5">
            <Toggle
              checked={timed}
              onChange={(value) => setTimed(value)}
              label="Turn clock"
              hint="25 seconds per move, timeout loses"
            />
            <div className="tta-hairline" />
            <Toggle
              checked={!reduced}
              onChange={(value) => useSettings.getState().set('motion', value ? 'full' : 'reduced')}
              label="Animations"
              hint="Turn off for a calm board"
            />
          </div>

          <p className="text-[0.7rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
            Every result is saved on this device. Signed-in players also send it to the server for
            XP, awards and rating.
          </p>
        </aside>
      </div>
    </div>
  );
}

function PlayerPill({
  name,
  mark,
  markLabel,
  active,
  align = 'left',
  label,
}: {
  name: string;
  mark: 'X' | 'O';
  markLabel?: string;
  active: boolean;
  align?: 'left' | 'right';
  label: string;
}) {
  return (
    <div
      className={`flex min-w-0 items-center gap-2 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}
    >
      <span className="relative">
        <Avatar name={name} size={34} />
        {active && (
          <span
            className="absolute -inset-1 -z-10 rounded-full"
            style={{ boxShadow: '0 0 16px 2px var(--accent)', opacity: 0.55 }}
          />
        )}
      </span>
      <span className="min-w-0">
        <span className="block max-w-[7.5rem] truncate text-xs font-semibold">{name}</span>
        <span className="block text-[0.62rem]" style={{ color: active ? 'var(--accent)' : 'var(--textDim)' }}>
          {label} · {markLabel ?? mark}
        </span>
      </span>
    </div>
  );
}
