import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Logo, Wordmark } from '../ui/components';
import { Icon } from '../ui/icons';
import { Glyph } from '../ui/pieces';
import { THEMES } from '../ui/themes';
import { useSettings, useReducedMotion } from '../store/settings';
import { useIsSignedIn } from '../store/auth';
import type { Player } from '../game/engine';

const DEMO_MOVES: Array<{ index: number; mark: Player }> = [
  { index: 4, mark: 'X' },
  { index: 0, mark: 'O' },
  { index: 2, mark: 'X' },
  { index: 6, mark: 'O' },
  { index: 8, mark: 'X' },
  { index: 1, mark: 'O' },
  { index: 5, mark: 'X' },
];

function DemoBoard() {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const delay = reduced ? 2400 : 850;
    const timer = window.setInterval(() => {
      setShown((current) => (current >= DEMO_MOVES.length ? 0 : current + 1));
    }, delay);
    return () => window.clearInterval(timer);
  }, [reduced]);

  const cells: (Player | null)[] = Array<Player | null>(9).fill(null);
  DEMO_MOVES.slice(0, shown).forEach(({ index, mark }) => {
    cells[index] = mark;
  });

  return (
    <div className="relative mx-auto w-full max-w-[19rem] sm:max-w-[21rem]">
      <div
        className="absolute -inset-6 -z-10 rounded-full opacity-50 blur-3xl"
        style={{ background: 'radial-gradient(circle, var(--accent), transparent 65%)' }}
      />
      <div className="tta-panel grid grid-cols-3 gap-2 p-3.5">
        {cells.map((cell, index) => (
          <div
            key={index}
            className="grid aspect-square place-items-center rounded-[calc(var(--radius)*0.7)] p-[15%]"
            style={{
              background: 'var(--cell)',
              border: '1px solid var(--border)',
              boxShadow: cell ? '0 8px 24px -18px var(--accent)' : undefined,
            }}
          >
            {cell && (
              <motion.span
                initial={reduced ? false : { scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="h-full w-full"
              >
                <Glyph mark={cell} set="neon" color={cell === 'X' ? 'var(--markX)' : 'var(--markO)'} />
              </motion.span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: 'bot',
    title: 'A rival that never slips',
    body: 'Hard and Expert use a full alpha-beta search on 3×3. They do not lose.',
  },
  {
    icon: 'wifi',
    title: 'Server-ruled online play',
    body: 'The server checks every move, so a modified client cannot cheat the board.',
  },
  {
    icon: 'palette',
    title: 'Eight themes, nine piece sets',
    body: 'Your look is yours alone. Your rival keeps theirs.',
  },
  {
    icon: 'sparkles',
    title: 'Motion with a reason',
    body: 'Marks land, turns glow, the winning line draws itself. Reduced motion is one switch away.',
  },
];

export default function Landing() {
  const setSetting = useSettings((s) => s.set);
  const theme = useSettings((s) => s.theme);
  const signedIn = useIsSignedIn();

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex w-full max-w-5xl items-center gap-2 px-4 py-4">
        <Logo size={30} />
        <Wordmark />
        <nav className="ml-auto flex items-center gap-2">
          <Link to="/leaderboard" className="hidden px-3 text-sm sm:block" style={{ color: 'var(--textDim)' }}>
            Leaderboard
          </Link>
          {!signedIn && (
            <Link to="/signin" className="tta-btn tta-btn-ghost !py-1.5 text-xs">
              Sign in
            </Link>
          )}
          <Link to="/home" className="tta-btn tta-btn-primary !py-1.5 text-xs">
            {signedIn ? 'Continue' : 'Play now'}
          </Link>
        </nav>
      </header>

      <section className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 pb-14 pt-6 sm:pt-12 md:grid-cols-2">
        <div>
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="tta-chip"
            style={{ color: 'var(--accent)' }}
          >
            <Icon name="bolt" size={12} /> Tic-tac-toe, rebuilt
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="text-balance mt-3 font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl"
          >
            Three in a row,
            <br />
            <span
              style={{
                background: 'linear-gradient(100deg, var(--accent), var(--accent2))',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
              }}
            >
              nine boards deep.
            </span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="mt-4 max-w-md text-[0.95rem] leading-relaxed"
            style={{ color: 'var(--textDim)' }}
          >
            Classic, 4×4, 5×5 and Ultimate Tic-Tac-Toe. Play the perfect AI offline, share a
            device, or meet a real rival in a live room.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="mt-6 flex flex-wrap gap-2.5"
          >
            <Link to="/play/ai" className="tta-btn tta-btn-primary">
              <Icon name="play" size={15} filled /> Play the AI
            </Link>
            <Link to="/online" className="tta-btn tta-btn-ghost">
              <Icon name="wifi" size={15} /> Online arena
            </Link>
          </motion.div>

          <p className="mt-3 text-xs" style={{ color: 'var(--textDim)' }}>
            No account needed to play offline.
          </p>
        </div>

        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 }}>
          <DemoBoard />
        </motion.div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-12">
        <div className="grid gap-3 sm:grid-cols-2">
          {FEATURES.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ delay: index * 0.05 }}
              className="tta-panel p-4"
            >
              <span
                className="mb-2 grid h-9 w-9 place-items-center rounded-lg"
                style={{ background: 'color-mix(in srgb, var(--accent) 13%, transparent)', color: 'var(--accent)' }}
              >
                <Icon name={feature.icon} size={17} />
              </span>
              <h3 className="font-display text-[0.95rem] font-semibold">{feature.title}</h3>
              <p className="mt-1 text-[0.82rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
                {feature.body}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-16">
        <div className="tta-panel p-4 sm:p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-lg font-semibold">Pick a skin now</h2>
            <span className="text-xs" style={{ color: 'var(--textDim)' }}>
              Live preview · saved on this device
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {THEMES.map((item) => {
              const active = item.id === theme;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSetting('theme', item.id)}
                  aria-pressed={active}
                  className="rounded-[calc(var(--radius)*0.8)] border p-2.5 text-left transition-transform hover:-translate-y-0.5"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    background: item.tokens.panel,
                  }}
                >
                  <span className="flex gap-1">
                    {[item.tokens.bg, item.tokens.accent, item.tokens.accent2, item.tokens.markX].map(
                      (color, swatch) => (
                        <span
                          key={`${item.id}-${swatch}`}
                          className="h-4 w-4 rounded-full border"
                          style={{ background: color, borderColor: 'rgba(255,255,255,0.15)' }}
                        />
                      ),
                    )}
                  </span>
                  <span className="mt-2 block text-[0.78rem] font-semibold" style={{ color: item.tokens.text }}>
                    {item.name}
                  </span>
                  <span className="block text-[0.66rem]" style={{ color: item.tokens.textDim }}>
                    {item.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <footer
        className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 border-t px-4 py-6 text-xs sm:flex-row"
        style={{ borderColor: 'var(--border)', color: 'var(--textDim)' }}
      >
        <span>© {new Date().getFullYear()} TicTac Arena</span>
        <span className="flex gap-4">
          <Link to="/home">Home</Link>
          <Link to="/leaderboard">Leaderboard</Link>
          <Link to="/settings">Settings</Link>
        </span>
      </footer>
    </div>
  );
}
