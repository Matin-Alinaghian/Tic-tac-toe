import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../app/Shell';
import { Icon } from '../ui/icons';
import { Segmented, useToasts } from '../ui/components';
import { audio } from '../lib/audio';
import { useProgress, XP_RULES } from '../store/progress';
import { useSettings, type DiceSkin, type LudoPawn } from '../store/settings';
import {
  chooseLudoPiece,
  createLudo,
  HOME_PROGRESS,
  legalPieces,
  LUDO_COLOURS,
  LUDO_TRACK,
  movePiece,
  nextTurn,
  pieceCell,
  rollDie,
  rollForTurn,
  type LudoColor,
  type LudoState,
} from '../game/ludo';

const DICE_SKINS: Array<{ id: DiceSkin; name: string }> = [
  { id: 'classic', name: 'Classic' },
  { id: 'gold', name: 'Gold' },
  { id: 'neon', name: 'Neon' },
];

const PAWNS: Array<{ id: LudoPawn; name: string }> = [
  { id: 'round', name: 'Classic' },
  { id: 'block', name: 'Block' },
  { id: 'gem', name: 'Gem' },
];

const SKIN_STYLE: Record<DiceSkin, { face: string; pip: string; edge: string; glow?: string }> = {
  classic: { face: '#fbf5e6', pip: '#232323', edge: '#c9b99a' },
  gold: {
    face: 'linear-gradient(145deg,#ffe9a8,#e0b040 55%,#a97a12)',
    pip: '#40300a',
    edge: '#8a6410',
  },
  neon: {
    face: '#121826',
    pip: '#5ef2ff',
    edge: '#38d8ea',
    glow: '0 0 24px rgba(94,242,255,0.55)',
  },
};

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function cellPercent(row: number, col: number, dx = 0, dy = 0): { left: string; top: string } {
  return {
    left: `${((col + 0.5 + dx) / 15) * 100}%`,
    top: `${((row + 0.5 + dy) / 15) * 100}%`,
  };
}

function Die({ face, skin, rolling }: { face: number; skin: DiceSkin; rolling: boolean }) {
  const style = SKIN_STYLE[skin];
  return (
    <div
      className={rolling ? 'ludo-die ludo-die-roll' : 'ludo-die'}
      style={{
        background: style.face,
        borderColor: style.edge,
        boxShadow: `${style.glow ? `${style.glow}, ` : ''}inset 0 -6px 12px rgba(0,0,0,0.28), inset 0 4px 8px rgba(255,255,255,0.35), 0 10px 22px rgba(0,0,0,0.35)`,
      }}
      aria-label={`Dice shows ${face}`}
    >
      <div className="grid h-full w-full grid-cols-3 grid-rows-3 place-items-center p-[14%]">
        {Array.from({ length: 9 }, (_, index) => (
          <span
            key={index}
            className="ludo-pip"
            style={{
              background: PIPS[face]?.includes(index) ? style.pip : 'transparent',
              boxShadow:
                PIPS[face]?.includes(index) && skin === 'neon'
                  ? '0 0 6px rgba(94,242,255,0.9)'
                  : undefined,
            }}
          />
        ))}
      </div>
    </div>
  );
}

function starPoints(cx: number, cy: number, radius: number): string {
  const points: string[] = [];
  for (let index = 0; index < 10; index += 1) {
    const r = index % 2 === 0 ? radius : radius * 0.44;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    points.push(`${(cx + Math.cos(angle) * r).toFixed(3)},${(cy + Math.sin(angle) * r).toFixed(3)}`);
  }
  return points.join(' ');
}

/** Painted Ludo board: bases, 52-cell track, home lanes and the centre home. */
function LudoBoardSvg({ active }: { active: LudoColor[] }) {
  const colours = Object.keys(LUDO_COLOURS) as LudoColor[];
  return (
    <svg viewBox="0 0 15 15" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        {colours.map((color) => {
          const info = LUDO_COLOURS[color];
          return (
            <linearGradient key={color} id={`lane-${color}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={info.light} />
              <stop offset="55%" stopColor={info.hex} />
              <stop offset="100%" stopColor={info.dark} />
            </linearGradient>
          );
        })}
        <radialGradient id="ludo-centre" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="100%" stopColor="#e9d9b6" />
        </radialGradient>
      </defs>

      {/* frame */}
      <rect x="0" y="0" width="15" height="15" rx="0.45" fill="#7c5836" />
      <rect x="0.14" y="0.14" width="14.72" height="14.72" rx="0.34" fill="#f6e9cd" />

      {/* bases */}
      {colours.map((color) => {
        const info = LUDO_COLOURS[color];
        const on = active.includes(color);
        const x = info.base.col - 1 + 0.24;
        const y = info.base.row - 1 + 0.24;
        return (
          <g key={`base-${color}`} opacity={on ? 1 : 0.42}>
            <rect
              x={x}
              y={y}
              width={5.52}
              height={5.52}
              rx={0.32}
              fill={info.hex}
              stroke={info.dark}
              strokeWidth="0.07"
            />
            <rect
              x={x + 0.12}
              y={y + 0.12}
              width={5.28}
              height={5.28}
              rx={0.26}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.35"
              strokeWidth="0.06"
            />
            <rect
              x={x + 0.66}
              y={y + 0.66}
              width={4.2}
              height={4.2}
              rx={0.26}
              fill="#fffaf0"
              fillOpacity="0.94"
              stroke={info.dark}
              strokeOpacity="0.35"
              strokeWidth="0.05"
            />
            <circle
              cx={x + 2.76}
              cy={y + 2.76}
              r={0.62}
              fill={info.hex}
              fillOpacity="0.12"
              stroke={info.hex}
              strokeOpacity="0.3"
              strokeWidth="0.04"
            />
            <polygon
              points={starPoints(x + 2.76, y + 2.76, 0.34)}
              fill={info.hex}
              fillOpacity="0.55"
            />
            {info.slots.map(([row, col], slot) => (
              <circle
                key={slot}
                cx={col + 0.5}
                cy={row + 0.5}
                r={0.36}
                fill={info.hex}
                fillOpacity="0.16"
                stroke={info.hex}
                strokeOpacity="0.6"
                strokeWidth="0.055"
              />
            ))}
          </g>
        );
      })}

      {/* shared track; start squares are painted on top at the end */}
      {LUDO_TRACK.map(([row, col], index) => (
        <rect
          key={`track-${index}`}
          x={col + 0.06}
          y={row + 0.06}
          width={0.88}
          height={0.88}
          rx={0.1}
          fill="#fffdf6"
          stroke="#b7a482"
          strokeWidth="0.04"
        />
      ))}

      {/* lane entry arrows, pointing toward the centre */}
      {colours.map((color) => {
        const angle = { red: 0, green: 90, yellow: 180, blue: 270 }[color];
        const cx = { red: 0.55, green: 7.5, yellow: 14.45, blue: 7.5 }[color];
        const cy = { red: 7.5, green: 0.55, yellow: 7.5, blue: 14.45 }[color];
        return (
          <g key={`arrow-${color}`} transform={`rotate(${angle} ${cx} ${cy})`} opacity="0.9">
            <polygon
              points={`${cx + 0.24},${cy} ${cx - 0.08},${cy - 0.16} ${cx - 0.08},${cy + 0.16}`}
              fill="#ffffff"
            />
          </g>
        );
      })}

      {/* home lanes */}
      {colours.map((color) => {
        const info = LUDO_COLOURS[color];
        return info.lane.map(([row, col], index) => (
          <rect
            key={`lane-${color}-${index}`}
            x={col + 0.05}
            y={row + 0.05}
            width={0.9}
            height={0.9}
            rx={0.08}
            fill={`url(#lane-${color})`}
            stroke="#ffffff"
            strokeOpacity="0.65"
            strokeWidth="0.04"
          />
        ));
      })}

      {/* start squares, last so no base or lane covers their colour */}
      {colours.map((color) => {
        const info = LUDO_COLOURS[color];
        const [row, col] = LUDO_TRACK[info.start];
        const on = active.includes(color);
        return (
          <g key={`start-${color}`} opacity={on ? 1 : 0.5}>
            <rect
              x={col + 0.04}
              y={row + 0.04}
              width={0.92}
              height={0.92}
              rx={0.11}
              fill={info.hex}
              stroke={info.dark}
              strokeWidth="0.055"
            />
            <rect
              x={col + 0.11}
              y={row + 0.11}
              width={0.78}
              height={0.78}
              rx={0.07}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="0.03"
            />
            <polygon
              points={starPoints(col + 0.5, row + 0.5, 0.22)}
              fill="#ffffff"
              fillOpacity="0.95"
            />
          </g>
        );
      })}

      {/* centre home */}
      <g>
        <polygon points="6,6 7.5,7.5 6,9" fill={LUDO_COLOURS.red.hex} stroke="#ffffff" strokeWidth="0.05" />
        <polygon points="6,6 9,6 7.5,7.5" fill={LUDO_COLOURS.green.hex} stroke="#ffffff" strokeWidth="0.05" />
        <polygon points="9,6 9,9 7.5,7.5" fill={LUDO_COLOURS.yellow.hex} stroke="#ffffff" strokeWidth="0.05" />
        <polygon points="6,9 9,9 7.5,7.5" fill={LUDO_COLOURS.blue.hex} stroke="#ffffff" strokeWidth="0.05" />
        <circle cx="7.5" cy="7.5" r="0.82" fill="url(#ludo-centre)" stroke="#7c5836" strokeWidth="0.075" />
        <circle cx="7.5" cy="7.5" r="0.62" fill="none" stroke="#b9a482" strokeWidth="0.03" strokeDasharray="0.1 0.08" />
        <path
          d="M7.12 7.72 L7.22 7.3 L7.4 7.52 L7.5 7.24 L7.6 7.52 L7.78 7.3 L7.88 7.72 Z"
          fill="#7c5836"
        />
      </g>

      {/* inner frame line */}
      <rect
        x="0.28"
        y="0.28"
        width="14.44"
        height="14.44"
        rx="0.26"
        fill="none"
        stroke="#d8c29a"
        strokeWidth="0.035"
      />
    </svg>
  );
}

function Pawn({
  color,
  pawn,
  selected,
  movable,
  onClick,
  label,
}: {
  color: LudoColor;
  pawn: LudoPawn;
  selected?: boolean;
  movable?: boolean;
  onClick?: () => void;
  label: string;
}) {
  const info = LUDO_COLOURS[color];
  const gradientId = `pawn-${color}-${pawn}`;
  const className = `ludo-pawn ${movable ? 'ludo-pawn-movable' : ''} ${
    selected ? 'ludo-pawn-selected' : ''
  }`;
  const style = { color: info.hex, filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.4))' };
  const svg = (
      <svg viewBox="0 0 100 120" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={info.light} />
            <stop offset="38%" stopColor={info.hex} />
            <stop offset="100%" stopColor={info.dark} />
          </linearGradient>
          <radialGradient id={`${gradientId}-shine`} cx="35%" cy="28%" r="62%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.75" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="50" cy="109" rx="29" ry="7" fill="#000000" opacity="0.2" />

        {pawn === 'block' ? (
          <g>
            <rect x="22" y="94" width="56" height="16" rx="7" fill={info.dark} stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.2" />
            <rect x="28" y="40" width="44" height="58" rx="10" fill={`url(#${gradientId})`} stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" />
            <rect x="32" y="10" width="36" height="30" rx="9" fill={`url(#${gradientId})`} stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" />
            <rect x="38" y="20" width="24" height="9" rx="4.5" fill="#10141c" opacity="0.55" />
            <circle cx="44" cy="24.5" r="2.6" fill="#fff" opacity="0.9" />
            <circle cx="56" cy="24.5" r="2.6" fill="#fff" opacity="0.9" />
            <rect x="38" y="52" width="24" height="8" rx="4" fill="#ffffff" opacity="0.18" />
            <circle cx="50" cy="72" r="4" fill="#ffffff" opacity="0.25" />
          </g>
        ) : pawn === 'gem' ? (
          <g>
            <rect x="17" y="96" width="66" height="13" rx="6.5" fill={info.dark} stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2" />
            <polygon points="34,58 66,58 78,98 22,98" fill={`url(#${gradientId})`} stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" />
            <polygon points="50,6 82,32 66,58 34,58 18,32" fill={`url(#${gradientId})`} stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" />
            <polygon points="50,13 66,32 50,50 34,32" fill={`url(#${gradientId}-shine)`} />
            <polygon points="34,58 50,50 66,58 50,66" fill="#ffffff" opacity="0.18" />
            <polygon points="50,6 50,50 34,32" fill="#ffffff" opacity="0.12" />
          </g>
        ) : (
          <g>
            <rect x="16" y="98" width="68" height="14" rx="7" fill={info.dark} stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.2" />
            <path
              d="M33 52 C36 76 26 91 21 98 L79 98 C74 91 64 76 67 52 Z"
              fill={`url(#${gradientId})`}
              stroke="#ffffff"
              strokeOpacity="0.9"
              strokeWidth="2.2"
            />
            <ellipse cx="50" cy="52" rx="17" ry="6" fill={info.light} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.6" />
            <circle cx="50" cy="28" r="18" fill={`url(#${gradientId})`} stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" />
            <ellipse cx="42" cy="21" rx="7.5" ry="5" fill="#ffffff" opacity="0.5" />
            <circle cx="50" cy="28" r="11" fill={`url(#${gradientId}-shine)`} />
          </g>
        )}
      </svg>
  );
  if (movable && onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={selected}
        className={className}
        style={style}
      >
        {svg}
      </button>
    );
  }
  return (
    <span className={className} style={style} aria-hidden>
      {svg}
    </span>
  );
}

export default function LudoPage() {
  const diceSkin = useSettings((s) => s.ludoDice);
  const pawn = useSettings((s) => s.ludoPawn);
  const setSetting = useSettings((s) => s.set);
  const recordMatch = useProgress((s) => s.recordMatch);
  const push = useToasts((s) => s.push);

  const [players, setPlayers] = useState<2 | 3 | 4>(4);
  const [passPlay, setPassPlay] = useState(false);
  const [state, setState] = useState<LudoState | null>(null);
  const [face, setFace] = useState(6);
  const [rolling, setRolling] = useState(false);
  const stateRef = useRef<LudoState | null>(null);
  stateRef.current = state;
  const timers = useRef<number[]>([]);
  const recorded = useRef<string | null>(null);

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const over = state ? state.finished.length >= state.players.length : false;
  const current = state?.players[state.turn];
  const humanTurn = Boolean(current && !current.ai && !over);
  const movable = useMemo(
    () => (state && state.dice !== null && humanTurn ? legalPieces(state) : []),
    [state, humanTurn],
  );

  const start = (count: 2 | 3 | 4, pass: boolean) => {
    clearTimers();
    const next = createLudo(count, pass ? count : 1);
    setPlayers(count);
    setPassPlay(pass);
    setState(next);
    setFace(6);
    setRolling(false);
    recorded.current = null;
    audio.unlock();
    audio.play('start');
  };

  // Save the result once, in the same history the other offline games use.
  useEffect(() => {
    if (!state || state.finished.length < state.players.length) return;
    const key = `${state.players.map((player) => player.color).join()}|${state.finished.join()}`;
    if (recorded.current === key) return;
    recorded.current = key;
    const myColor = state.players[0].color;
    const won = state.finished[0] === myColor;
    const result = won ? 'win' : 'loss';
    const xp = XP_RULES[result];
    recordMatch(
      {
        mode: passPlay ? 'local' : 'ai',
        board: 'ludo',
        result,
        moves: state.moves,
        opponent: passPlay ? 'Local players' : 'AI players',
      },
      xp,
    );
    push({ title: 'Match saved', body: `+${xp} XP added to your progress.`, tone: 'success' });
  }, [state, passPlay, recordMatch, push]);

  const roll = useCallback(() => {
    const before = stateRef.current;
    if (!before || before.dice !== null || rolling) return;
    if (before.finished.length >= before.players.length) return;
    const rolled = rollDie();
    setRolling(true);
    audio.unlock();
    let ticks = 0;
    const spin = window.setInterval(() => {
      ticks += 1;
      setFace(1 + Math.floor(Math.random() * 6));
      if (ticks > 8) window.clearInterval(spin);
    }, 70);
    timers.current.push(
      window.setTimeout(() => {
        window.clearInterval(spin);
        const latest = stateRef.current;
        if (!latest || latest.dice !== null) {
          setRolling(false);
          return;
        }
        const outcome = rollForTurn(latest, rolled);
        setFace(rolled);
        setRolling(false);
        setState(outcome.state);
        audio.play('flip');
        if (outcome.autoPass) {
          if (outcome.state.dice === null) {
            audio.play('turn');
          } else {
            timers.current.push(
              window.setTimeout(() => {
                const currentState = stateRef.current;
                if (!currentState || currentState.dice === null) return;
                setState(nextTurn(currentState));
                audio.play('turn');
              }, 950),
            );
          }
        }
      }, 620),
    );
  }, [rolling]);

  const play = (piece: number) => {
    const before = stateRef.current;
    if (!before || before.dice === null) return;
    const after = movePiece(before, piece);
    if (after === before) {
      audio.play('error');
      return;
    }
    const finishedNow = after.finished.length > before.finished.length;
    audio.play(finishedNow ? 'reward' : 'placeO');
    setState(after);
    if (after.finished.length >= after.players.length) audio.play('win');
  };

  // AI turns: roll, then pick a piece.
  useEffect(() => {
    if (!state || over) return;
    const active = state.players[state.turn];
    if (!active?.ai || rolling) return;
    if (state.dice === null) {
      const id = window.setTimeout(() => roll(), 650);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      const live = stateRef.current;
      if (!live || live.dice === null) return;
      const piece = chooseLudoPiece(live);
      if (piece === null) {
        setState(nextTurn(live));
        audio.play('turn');
      } else {
        play(piece);
      }
    }, 700);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, over, rolling, roll]);

  const ranking = state
    ? state.finished.map((color) => state.players.find((entry) => entry.color === color)?.color ?? color)
    : [];

  /* --------------------------------------------------------- setup screen */
  if (!state) {
    return (
      <div>
        <PageHeader
          title="Ludo"
          subtitle="Roll the dice, race four pieces home and knock rivals back"
          action={
            <Link to="/games" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
              <Icon name="grid" size={13} /> All games
            </Link>
          }
        />
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <section className="tta-panel p-5">
            <h2 className="font-display text-lg font-semibold">Start a match</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--textDim)' }}>
              Roll a six to leave the base. Land on a rival to send it home. First to bring all
              four pieces home wins.
            </p>

            <p className="mb-1.5 mt-4 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Players
            </p>
            <Segmented
              ariaLabel="Player count"
              options={[
                { value: '2', label: '2 players' },
                { value: '3', label: '3 players' },
                { value: '4', label: '4 players' },
              ]}
              value={String(players)}
              onChange={(value) => setPlayers(Number(value) as 2 | 3 | 4)}
            />

            <p className="mb-1.5 mt-4 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Opponents
            </p>
            <Segmented
              ariaLabel="Opponents"
              options={[
                { value: 'ai', label: 'Me vs AI' },
                { value: 'local', label: 'Pass and play' },
              ]}
              value={passPlay ? 'local' : 'ai'}
              onChange={(value) => setPassPlay(value === 'local')}
            />

            <p className="mb-1.5 mt-4 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Your pawn
            </p>
            <div className="flex flex-wrap gap-2">
              {PAWNS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSetting('ludoPawn', option.id)}
                  aria-pressed={pawn === option.id}
                  className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: pawn === option.id ? 'var(--accent)' : 'var(--border)',
                    background:
                      pawn === option.id ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
                  }}
                >
                  <span className="h-7 w-6">
                    <Pawn color="red" pawn={option.id} label="" />
                  </span>
                  {option.name}
                </button>
              ))}
            </div>

            <p className="mb-1.5 mt-4 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Dice style
            </p>
            <div className="flex flex-wrap gap-2">
              {DICE_SKINS.map((skin) => (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => setSetting('ludoDice', skin.id)}
                  aria-pressed={diceSkin === skin.id}
                  className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs"
                  style={{
                    borderColor: diceSkin === skin.id ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  <span className="h-7 w-7">
                    <Die face={6} skin={skin.id} rolling={false} />
                  </span>
                  {skin.name}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => start(players, passPlay)}
              className="tta-btn tta-btn-primary mt-5 w-full"
            >
              <Icon name="play" size={15} /> Start game
            </button>
          </section>

          <aside className="tta-panel p-4">
            <h2 className="font-display text-base font-semibold">Rules</h2>
            <ul className="mt-2 space-y-2 text-[0.82rem]" style={{ color: 'var(--textDim)' }}>
              <li>• Roll a 6 to move a piece out of its base.</li>
              <li>• A 6, a capture or a piece reaching home gives another roll.</li>
              <li>• Three sixes in a row pass the turn.</li>
              <li>• You need the exact roll to enter home.</li>
              <li>• Coloured start squares are safe; other squares are not.</li>
              <li>• A start square holds one piece; while it is taken, a six cannot bring another out.</li>
              <li>• Two players sit opposite each other.</li>
            </ul>
            <p className="mt-3 rounded-lg p-2 text-[0.75rem]" style={{ background: 'var(--panel2)', color: 'var(--textDim)' }}>
              Online rooms for Ludo are not ready yet. Local and AI play are complete.
            </p>
          </aside>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------ game view */
  const activeColor = current?.color;
  const pieceGroups = new Map<string, Array<{ color: LudoColor; piece: number }>>();
  for (const player of state.players) {
    player.pieces.forEach((progress, piece) => {
      if (progress < 0) return;
      const cell = progress === HOME_PROGRESS ? [7, 7] : pieceCell(player.color, progress);
      if (!cell) return;
      const key = `${cell[0]}-${cell[1]}`;
      const list = pieceGroups.get(key) ?? [];
      list.push({ color: player.color, piece });
      pieceGroups.set(key, list);
    });
  }

  return (
    <div>
      <PageHeader
        title="Ludo"
        subtitle={
          over
            ? 'Match finished'
            : current
              ? `${LUDO_COLOURS[current.color].name}${current.ai ? ' (AI)' : ''} to play`
              : ''
        }
        action={
          <div className="flex gap-1.5">
            <button type="button" onClick={() => start(players, passPlay)} className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
              <Icon name="refresh" size={13} /> New game
            </button>
            <button type="button" onClick={() => setState(null)} className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
              <Icon name="settings" size={13} /> Setup
            </button>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="tta-panel p-2 sm:p-3">
          <div
            className="relative mx-auto aspect-square w-full max-w-[640px] overflow-hidden rounded-2xl"
            style={{ boxShadow: '0 18px 40px rgba(0,0,0,0.38)' }}
          >
            <LudoBoardSvg active={state.players.map((player) => player.color)} />

            {/* pieces */}
            {state.players.flatMap((player) =>
              player.pieces.map((progress, piece) => {
                const info = LUDO_COLOURS[player.color];
                let row = 7;
                let col = 7;
                let dx = 0;
                let dy = 0;
                if (progress === -1) {
                  [row, col] = info.slots[piece];
                } else if (progress === HOME_PROGRESS) {
                  // Finished pieces sit in a small fan inside their own triangle.
                  const spread = (piece - 1.5) * 0.16;
                  if (player.color === 'red') {
                    dx = -0.36;
                    dy = spread;
                  } else if (player.color === 'green') {
                    dx = spread;
                    dy = -0.36;
                  } else if (player.color === 'yellow') {
                    dx = 0.36;
                    dy = spread;
                  } else {
                    dx = spread;
                    dy = 0.36;
                  }
                } else {
                  const cell = pieceCell(player.color, progress);
                  if (!cell) return null;
                  [row, col] = cell;
                  const group = pieceGroups.get(`${row}-${col}`) ?? [];
                  if (group.length > 1) {
                    const order = group.findIndex(
                      (entry) => entry.color === player.color && entry.piece === piece,
                    );
                    dx = (order - (group.length - 1) / 2) * 0.22;
                    dy = (order - (group.length - 1) / 2) * 0.1;
                  }
                }
                const isTurn = state.turn === state.players.indexOf(player);
                const canMove = humanTurn && isTurn && movable.includes(piece);
                const size =
                  progress === HOME_PROGRESS ? 0.5 : progress === -1 ? 0.86 : 0.94;
                return (
                  <div
                    key={`piece-${player.color}-${piece}`}
                    className="absolute z-10"
                    style={{
                      ...cellPercent(row, col, dx, dy),
                      width: `${(size / 15) * 100}%`,
                      height: `${(size / 15) * 100}%`,
                      transform: 'translate(-50%, -50%)',
                      opacity: progress === HOME_PROGRESS ? 0.95 : 1,
                    }}
                  >
                    <Pawn
                      color={player.color}
                      pawn={pawn}
                      movable={canMove}
                      selected={isTurn && canMove}
                      onClick={canMove ? () => play(piece) : undefined}
                      label={`${info.name} piece ${piece + 1}${
                        progress === -1 ? ' in base' : progress === HOME_PROGRESS ? ' home' : ''
                      }`}
                    />
                  </div>
                );
              }),
            )}
          </div>
        </section>

        <aside className="space-y-3">
          <section className="tta-panel p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[0.68rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                  {over ? 'Winner' : 'Now playing'}
                </p>
                <p className="font-display text-lg font-semibold" style={{ color: activeColor ? LUDO_COLOURS[activeColor].hex : undefined }}>
                  {over && ranking[0]
                    ? `${LUDO_COLOURS[ranking[0]].name} wins!`
                    : current
                      ? `${LUDO_COLOURS[current.color].name}${
                          current.ai ? ' · AI' : passPlay ? ` · Player ${state.turn + 1}` : ''
                        }`
                      : ''}
                </p>
              </div>
              <div className="h-16 w-16">
                <Die face={face} skin={diceSkin} rolling={rolling} />
              </div>
            </div>

            {over ? (
              <ol className="mt-3 space-y-1 text-sm">
                {ranking.map((color, index) => (
                  <li key={color} className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ background: LUDO_COLOURS[color].hex }} />
                      {LUDO_COLOURS[color].name}
                    </span>
                    <span style={{ color: 'var(--textDim)' }}>#{index + 1}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <button
                type="button"
                onClick={roll}
                disabled={!humanTurn || state.dice !== null || rolling}
                className="tta-btn tta-btn-primary mt-3 w-full disabled:opacity-40"
              >
                <Icon name="bolt" size={15} />
                {rolling ? 'Rolling…' : current?.ai ? 'AI is playing…' : state.dice === null ? 'Roll the dice' : 'Pick a piece'}
              </button>
            )}

            {state.message && (
              <p className="mt-2 text-center text-xs font-medium" style={{ color: 'var(--accent2)' }}>
                {state.message}
              </p>
            )}
            {!state.message && humanTurn && state.dice !== null && movable.length === 0 && (
              <p className="mt-2 text-center text-xs" style={{ color: 'var(--textDim)' }}>
                No piece can move. The turn passes.
              </p>
            )}
            {!state.message && humanTurn && state.dice !== null && movable.length > 0 && (
              <p className="mt-2 text-center text-xs" style={{ color: 'var(--textDim)' }}>
                Tap a glowing piece to move it {state.dice} steps.
              </p>
            )}
          </section>

          <section className="tta-panel p-3">
            <h2 className="mb-2 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Players
            </h2>
            <ul className="space-y-1.5">
              {state.players.map((player, index) => {
                const home = player.pieces.filter((p) => p === HOME_PROGRESS).length;
                const inBase = player.pieces.filter((p) => p === -1).length;
                const done = state.finished.includes(player.color);
                return (
                  <li
                    key={player.color}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5"
                    style={{
                      background:
                        state.turn === index && !over
                          ? `color-mix(in srgb, ${LUDO_COLOURS[player.color].hex} 18%, transparent)`
                          : 'transparent',
                    }}
                  >
                    <span className="h-4 w-4 rounded-full border border-white/30" style={{ background: LUDO_COLOURS[player.color].hex }} />
                    <span className="flex-1 text-sm font-medium">
                      {LUDO_COLOURS[player.color].name}
                      <span className="ml-1 text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                        {player.ai ? 'AI' : passPlay ? `Player ${index + 1}` : 'You'}
                      </span>
                    </span>
                    <span className="text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                      {done ? 'finished' : `home ${home}/4 · base ${inBase}`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="tta-panel p-3">
            <h2 className="mb-2 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Look
            </h2>
            <div className="flex gap-1.5">
              {PAWNS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSetting('ludoPawn', option.id)}
                  aria-pressed={pawn === option.id}
                  className="flex flex-1 flex-col items-center gap-1 rounded-lg border px-1 py-1.5 text-[0.62rem]"
                  style={{
                    borderColor: pawn === option.id ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  <span className="h-7 w-6">
                    <Pawn color="red" pawn={option.id} label="" />
                  </span>
                  {option.name}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-1.5">
              {DICE_SKINS.map((skin) => (
                <button
                  key={skin.id}
                  type="button"
                  onClick={() => setSetting('ludoDice', skin.id)}
                  aria-pressed={diceSkin === skin.id}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg border px-1 py-1.5 text-[0.62rem]"
                  style={{
                    borderColor: diceSkin === skin.id ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  <span className="h-6 w-6">
                    <Die face={5} skin={skin.id} rolling={false} />
                  </span>
                  {skin.name}
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
