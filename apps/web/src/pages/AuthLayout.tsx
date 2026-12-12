import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Logo, Wordmark } from '../ui/components';
import { Icon } from '../ui/icons';

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
  board,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  board: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden p-8 lg:flex" style={{ background: 'var(--bg2)' }}>
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--accent), transparent 65%)' }}
        />
        <Link to="/" className="relative flex items-center gap-2">
          <Logo size={30} />
          <Wordmark />
        </Link>
        <div className="relative">
          {board}
          <p className="mt-6 max-w-sm text-sm leading-relaxed" style={{ color: 'var(--textDim)' }}>
            Keep your wins, streaks and look across every device. Guests can create an account
            later without losing progress.
          </p>
        </div>
        <p className="relative text-xs" style={{ color: 'var(--textDim)' }}>
          TicTac Arena · web and server share one account
        </p>
      </div>

      <div className="flex flex-col px-4 py-6 sm:px-8">
        <div className="flex items-center justify-between lg:hidden">
          <Link to="/" aria-label="Back to landing">
            <Logo size={28} />
          </Link>
          <Link to="/home" className="tta-btn tta-btn-ghost !py-1.5 text-xs">
            Skip for now
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--textDim)' }}>
              {subtitle}
            </p>
            <div className="mt-5">{children}</div>
            <div className="mt-5 text-sm" style={{ color: 'var(--textDim)' }}>
              {footer}
            </div>
          </motion.div>
        </div>

        <Link
          to="/"
          className="mx-auto flex items-center gap-1 text-xs"
          style={{ color: 'var(--textDim)' }}
        >
          <Icon name="arrowLeft" size={13} /> Back to the arena front
        </Link>
      </div>
    </div>
  );
}

export function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      className="mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-xs"
      style={{ background: 'color-mix(in srgb, var(--accent2) 12%, transparent)', color: 'var(--accent2)' }}
      role="alert"
    >
      <Icon name="alert" size={14} /> {message}
    </p>
  );
}
