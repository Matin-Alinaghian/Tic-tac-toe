/**
 * Piece (mark) renderer. New piece sets only need an entry in PIECE_SETS plus a
 * branch in `Glyph` — the game rules never look at this file.
 */
import type { CSSProperties } from 'react';
import type { Player } from '../game/engine';

export type PieceSetId =
  | 'classic'
  | 'neon'
  | 'metallic'
  | 'cartoon'
  | 'pixel'
  | 'geometric'
  | 'fantasy'
  | 'animal'
  | 'custom';

export interface PieceSetMeta {
  id: PieceSetId;
  name: string;
  hint: string;
  /** Unlock level for the store. 0 = available from the start. */
  level: number;
}

export const PIECE_SETS: PieceSetMeta[] = [
  { id: 'classic', name: 'Classic', hint: 'Clean X and O', level: 0 },
  { id: 'neon', name: 'Neon', hint: 'Glowing strokes', level: 0 },
  { id: 'metallic', name: 'Metallic', hint: 'Brushed chrome', level: 0 },
  { id: 'cartoon', name: 'Cartoon', hint: 'Rounded and playful', level: 2 },
  { id: 'pixel', name: 'Pixel', hint: 'Blocky 8-bit marks', level: 3 },
  { id: 'geometric', name: 'Geometric', hint: 'Sharp triangles', level: 4 },
  { id: 'fantasy', name: 'Fantasy', hint: 'Gilded runes', level: 5 },
  { id: 'animal', name: 'Animal', hint: 'Paw and fish', level: 6 },
  { id: 'custom', name: 'Custom', hint: 'Your own symbols', level: 0 },
];

interface GlyphProps {
  mark: Player;
  set: PieceSetId;
  color: string;
  size?: number | string;
  custom?: { X: string; O: string };
  dim?: boolean;
  className?: string;
}

const strokeBase = {
  fill: 'none',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function Glyph({ mark, set, color, size = '100%', custom, dim, className }: GlyphProps) {
  const style: CSSProperties = {
    width: size,
    height: size,
    color,
    opacity: dim ? 0.35 : 1,
    filter: set === 'neon' ? `drop-shadow(0 0 9px ${color})` : undefined,
    overflow: 'visible',
  };

  if (set === 'custom') {
    return (
      <span
        className={className}
        style={{
          ...style,
          display: 'grid',
          placeItems: 'center',
          fontSize: 'min(56px, 62%)',
          lineHeight: 1,
          fontWeight: 700,
        }}
      >
        {custom?.[mark] ?? (mark === 'X' ? '★' : '●')}
      </span>
    );
  }

  if (set === 'pixel') {
    // 5x5 blocks: X pattern, O ring.
    const blocks =
      mark === 'X'
        ? [
            [0, 0], [4, 0], [1, 1], [3, 1], [2, 2], [1, 3], [3, 3], [0, 4], [4, 4],
          ]
        : [
            [1, 0], [2, 0], [3, 0], [0, 1], [4, 1], [0, 2], [4, 2], [0, 3], [4, 3], [1, 4], [2, 4], [3, 4],
          ];
    return (
      <svg viewBox="0 0 100 100" style={style} className={className} aria-hidden>
        {blocks.map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            x={x * 20 + 6}
            y={y * 20 + 6}
            width={16}
            height={16}
            fill={color}
            rx={set === 'pixel' ? 0 : 3}
          />
        ))}
      </svg>
    );
  }

  const width =
    set === 'cartoon' ? 18 : set === 'geometric' ? 9 : set === 'fantasy' ? 10 : 12;
  const pad = set === 'geometric' ? 18 : 20;
  const gradient =
    set === 'metallic'
      ? { stroke: `url(#metal-${mark})` }
      : set === 'fantasy'
        ? { stroke: `url(#rune-${mark})` }
        : { stroke: color };

  return (
    <svg viewBox="0 0 100 100" style={style} className={className} aria-hidden>
      <defs>
        <linearGradient id={`metal-${mark}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="38%" stopColor={color} />
          <stop offset="62%" stopColor="#00000066" />
          <stop offset="100%" stopColor={color} />
        </linearGradient>
        <linearGradient id={`rune-${mark}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor={color} />
          <stop offset="55%" stopColor="#ffffff" />
          <stop offset="100%" stopColor={color} />
        </linearGradient>
      </defs>

      {set === 'geometric' ? (
        mark === 'X' ? (
          <g {...strokeBase} stroke={color} strokeWidth={width}>
            <path d="M18 82 L82 18" />
            <path d="M18 18 L82 82" />
            <circle cx="50" cy="50" r="5" fill={color} stroke="none" />
          </g>
        ) : (
          <g>
            <polygon
              points="50,14 86,50 50,86 14,50"
              fill="none"
              stroke={color}
              strokeWidth={width}
              strokeLinejoin="miter"
            />
            <polygon points="50,38 62,50 50,62 38,50" fill={color} opacity={0.9} />
          </g>
        )
      ) : set === 'animal' ? (
        mark === 'X' ? (
          <g fill={color}>
            <ellipse cx="50" cy="58" rx="20" ry="17" />
            <ellipse cx="30" cy="33" rx="9" ry="11" />
            <ellipse cx="70" cy="33" rx="9" ry="11" />
            <ellipse cx="22" cy="53" rx="8" ry="10" />
            <ellipse cx="78" cy="53" rx="8" ry="10" />
          </g>
        ) : (
          <g>
            <path
              d="M18 50 C34 22, 74 22, 82 50 C74 76, 36 78, 18 50 Z"
              fill="none"
              stroke={color}
              strokeWidth={11}
              strokeLinejoin="round"
            />
            <circle cx="58" cy="45" r="4.5" fill={color} />
          </g>
        )
      ) : mark === 'X' ? (
        <g {...strokeBase} strokeWidth={width} {...gradient}>
          <path d={`M${pad} ${pad} L${100 - pad} ${100 - pad}`} />
          <path d={`M${100 - pad} ${pad} L${pad} ${100 - pad}`} />
        </g>
      ) : (
        <circle
          cx="50"
          cy="50"
          r={50 - pad}
          {...strokeBase}
          strokeWidth={width}
          {...gradient}
        />
      )}

      {set === 'fantasy' && (
        <circle
          cx="50"
          cy="50"
          r="9"
          fill="none"
          stroke={color}
          strokeWidth="3"
          opacity="0.75"
        />
      )}
      {set === 'cartoon' && mark === 'O' && (
        <circle cx="38" cy="36" r="6" fill="#ffffff" opacity="0.55" />
      )}
    </svg>
  );
}

/**
 * Othello disc. Same theme colours and piece-set styles as the marks, but it
 * keeps the round disc silhouette the game uses.
 */
export function Disc({
  mark,
  set,
  color,
  size = '100%',
  custom,
}: {
  mark: Player;
  set: PieceSetId;
  color: string;
  size?: number | string;
  custom?: { X: string; O: string };
}) {
  const style: CSSProperties = {
    width: size,
    height: size,
    overflow: 'visible',
    filter:
      set === 'neon'
        ? `drop-shadow(0 0 8px ${color})`
        : set === 'metallic'
          ? 'drop-shadow(0 3px 4px rgba(0,0,0,0.45))'
          : 'drop-shadow(0 2px 3px rgba(0,0,0,0.3))',
  };
  const gradientId = `disc-${mark}-${set}`;

  return (
    <svg viewBox="0 0 100 100" style={style} aria-hidden>
      <defs>
        <radialGradient id={gradientId} cx="34%" cy="28%" r="82%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={set === 'metallic' ? 0.85 : 0.55} />
          <stop offset="42%" stopColor={color} />
          <stop offset="100%" stopColor={color} stopOpacity={0.9} />
        </radialGradient>
      </defs>

      {set === 'pixel' ? (
        <rect x="7" y="7" width="86" height="86" fill={color} />
      ) : (
        <>
          <circle
            cx="50"
            cy="50"
            r="44"
            fill={`url(#${gradientId})`}
            stroke={set === 'fantasy' ? '#ffffff66' : color}
            strokeWidth={set === 'classic' ? 5 : set === 'cartoon' ? 7 : 3}
          />
          <circle
            cx="50"
            cy="50"
            r={set === 'geometric' ? 33 : 28}
            fill="none"
            stroke="#ffffff"
            strokeWidth={set === 'geometric' ? 3 : 2}
            opacity={0.16}
          />
          <ellipse
            cx="38"
            cy="31"
            rx="15"
            ry="9"
            fill="#ffffff"
            opacity={set === 'cartoon' ? 0.5 : 0.22}
          />
        </>
      )}

      {set === 'custom' && (
        <text
          x="50"
          y="59"
          textAnchor="middle"
          fontSize="36"
          fontWeight="700"
          fill="#ffffff"
          opacity="0.92"
        >
          {custom?.[mark] ?? (mark === 'X' ? '★' : '●')}
        </text>
      )}
    </svg>
  );
}

export function PiecePreview({
  set,
  mark,
  color,
  size = 34,
  custom,
}: {
  set: PieceSetId;
  mark: Player;
  color: string;
  size?: number;
  custom?: { X: string; O: string };
}) {
  return <Glyph mark={mark} set={set} color={color} size={size} custom={custom} />;
}
