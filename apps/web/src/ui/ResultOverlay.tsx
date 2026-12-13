import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from './icons';
import type { SessionResult } from '../game/session';
import type { Player } from '../game/engine';

function useCountUp(target: number, duration = 750): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target <= 0) {
      setValue(0);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

function Particles({ colors, reduced }: { colors: string[]; reduced: boolean }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, index) => ({
        id: index,
        left: 8 + Math.random() * 84,
        delay: Math.random() * 0.35,
        size: 4 + Math.random() * 7,
        drift: (Math.random() - 0.5) * 90,
        color: colors[index % colors.length],
        spin: Math.random() * 220 - 110,
        round: Math.random() > 0.6,
      })),
    [colors],
  );

  if (reduced) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {pieces.map((piece) => (
        <motion.span
          key={piece.id}
          initial={{ y: -20, opacity: 0, rotate: 0 }}
          animate={{
            y: ['-10%', '115%'],
            x: [0, piece.drift],
            opacity: [0, 1, 1, 0],
            rotate: piece.spin,
          }}
          transition={{ duration: 2.4 + Math.random(), delay: piece.delay, ease: 'easeOut' }}
          className="absolute block"
          style={{
            left: `${piece.left}%`,
            width: piece.size,
            height: piece.size * (piece.round ? 1 : 0.45),
            background: piece.color,
            borderRadius: piece.round ? '50%' : 2,
          }}
        />
      ))}
    </div>
  );
}

export interface ResultOverlayProps {
  open: boolean;
  result: SessionResult | null;
  myMark: Player;
  mode: 'ai' | 'local' | 'online';
  /** Override the computed outcome label (e.g. rival left). */
  outcomeOverride?: 'win' | 'loss' | 'draw' | null;
  /** Final Othello disc totals. */
  scores?: { X: number; O: number } | null;
  /** Board-aware winner name, such as Black or White. */
  winnerLabel?: string;
  xp?: number;
  particles: string[];
  reduced: boolean;
  onRematch: () => void;
  onExit: () => void;
  rematchNote?: string;
  pending?: boolean;
}

export function ResultOverlay({
  open,
  result,
  myMark,
  mode,
  outcomeOverride,
  scores,
  winnerLabel,
  xp = 0,
  particles,
  reduced,
  onRematch,
  onExit,
  rematchNote,
  pending,
}: ResultOverlayProps) {
  const outcome = useMemo<'win' | 'loss' | 'draw'>(() => {
    if (outcomeOverride) return outcomeOverride;
    if (!result || result.status === 'playing') return 'draw';
    if (result.status === 'draw') return 'draw';
    if (mode === 'local') return 'win'; // the device won; the board shows who
    return result.winner === myMark ? 'win' : 'loss';
  }, [result, myMark, mode, outcomeOverride]);

  const gained = useCountUp(xp);

  const title =
    mode === 'local' && result?.status === 'won'
      ? `${winnerLabel ?? result.winner} wins`
      : outcome === 'win'
        ? 'Victory'
        : outcome === 'loss'
          ? 'Defeat'
          : 'Draw';

  const subtitle =
    result?.forfeit && outcome === 'win'
      ? 'Your rival left the arena.'
      : mode === 'local'
        ? 'Match finished. Swap seats and go again.'
        : outcome === 'win'
          ? 'Clean play. The board bends to you.'
          : outcome === 'loss'
            ? 'Close one. Study the board and take the next game.'
            : 'Neither side blinked. One more round?';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-20 grid place-items-center rounded-[var(--radius)] p-4"
          style={{ background: 'color-mix(in srgb, var(--bg) 72%, transparent)', backdropFilter: 'blur(8px)' }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {outcome === 'win' && <Particles colors={particles} reduced={reduced} />}

          <motion.div
            initial={reduced ? false : { scale: 0.9, y: 16, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="relative w-full max-w-sm text-center"
          >
            <motion.div
              initial={reduced ? false : { rotate: -8, scale: 0.6, opacity: 0 }}
              animate={{ rotate: 0, scale: 1, opacity: 1 }}
              transition={{ delay: 0.08, type: 'spring', stiffness: 300, damping: 20 }}
              className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-full"
              style={{
                background:
                  outcome === 'win'
                    ? 'color-mix(in srgb, var(--win) 20%, transparent)'
                    : outcome === 'loss'
                      ? 'color-mix(in srgb, var(--accent2) 18%, transparent)'
                      : 'color-mix(in srgb, var(--textDim) 18%, transparent)',
                color:
                  outcome === 'win' ? 'var(--win)' : outcome === 'loss' ? 'var(--accent2)' : 'var(--textDim)',
              }}
            >
              <Icon name={outcome === 'win' ? 'trophy' : outcome === 'loss' ? 'flag' : 'scale'} size={26} />
            </motion.div>

            <h2 className="font-display text-3xl font-semibold tracking-tight">{title}</h2>
            <p className="mx-auto mt-1 max-w-[18rem] text-sm" style={{ color: 'var(--textDim)' }}>
              {subtitle}
            </p>

            {scores && (
              <p className="mt-2 text-xs font-semibold tabular-nums" style={{ color: 'var(--textDim)' }}>
                Black {scores.X} · White {scores.O}
              </p>
            )}

            {xp > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="tta-chip mx-auto mt-3 text-sm"
                style={{ color: 'var(--accent)', borderColor: 'color-mix(in srgb, var(--accent) 40%, var(--border))' }}
              >
                <Icon name="bolt" size={13} /> +{gained} XP
              </motion.div>
            )}

            <div className="mt-5 flex flex-col gap-2">
              <button type="button" className="tta-btn tta-btn-primary w-full" onClick={onRematch} disabled={pending}>
                <Icon name="refresh" size={16} />
                {rematchNote ?? 'Play again'}
              </button>
              <button type="button" className="tta-btn tta-btn-ghost w-full" onClick={onExit}>
                <Icon name="home" size={16} />
                Back to home
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
