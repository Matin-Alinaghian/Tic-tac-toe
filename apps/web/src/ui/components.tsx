import { AnimatePresence, motion } from 'framer-motion';
import { create } from 'zustand';
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { clsx } from 'clsx';
import { Icon } from './icons';

/* ------------------------------------------------------------------ brand */

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id="tta-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--accent)" />
          <stop offset="100%" stopColor="var(--accent2)" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="var(--panel2)" stroke="var(--border)" />
      <path d="M17 14 L31 34 M31 14 L17 34" stroke="url(#tta-mark)" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="34" cy="34" r="4.5" fill="none" stroke="var(--win)" strokeWidth="3.2" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="font-display text-[1.05rem] font-semibold tracking-tight">
      TicTac <span style={{ color: 'var(--accent)' }}>Arena</span>
    </span>
  );
}

/* ------------------------------------------------------------ primitives */

export function Avatar({
  name,
  size = 40,
  ring,
}: {
  name: string;
  size?: number;
  ring?: boolean;
}) {
  const initials = name
    .split(/\s+/)
    .filter((part) => /[A-Za-z0-9]/.test(part[0] ?? ''))
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const hue = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 360;
  return (
    <span
      className={clsx('inline-grid place-items-center rounded-full font-semibold', ring && 'ring-2')}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(140deg, hsl(${hue} 70% 45%), hsl(${(hue + 60) % 360} 70% 32%))`,
        color: '#fff',
        ...(ring ? { boxShadow: `0 0 0 2px var(--accent)` } : null),
      }}
    >
      {initials || '?'}
    </span>
  );
}

export function LevelBar({
  value,
  current,
  needed,
  compact,
}: {
  value: number;
  current?: number;
  needed?: number;
  compact?: boolean;
}) {
  return (
    <div className="w-full">
      <div
        className="h-1.5 w-full overflow-hidden rounded-full"
        style={{ background: 'color-mix(in srgb, var(--border) 80%, transparent)' }}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${Math.round(value * 100)}%` }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="h-full rounded-full"
          style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent2))' }}
        />
      </div>
      {!compact && current !== undefined && needed !== undefined && (
        <p className="mt-1 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
          {current} / {needed} XP to next level
        </p>
      )}
    </div>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: string;
}) {
  return (
    <div className="tta-panel p-3.5">
      <div className="flex items-center justify-between">
        <span className="text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
          {label}
        </span>
        {icon && <Icon name={icon} size={15} style={{ color: 'var(--accent)' }} />}
      </div>
      <p className="mt-1 font-display text-xl font-semibold tabular-nums">{value}</p>
      {hint && (
        <p className="text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2.5" role="status" aria-live="polite">
      <span
        className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-t-transparent"
        style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
      />
      {label && (
        <span className="text-sm" style={{ color: 'var(--textDim)' }}>
          {label}
        </span>
      )}
    </div>
  );
}

export function EmptyState({
  icon = 'sparkles',
  title,
  body,
  action,
}: {
  icon?: string;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="tta-panel flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span
        className="grid h-11 w-11 place-items-center rounded-full"
        style={{ background: 'color-mix(in srgb, var(--accent) 12%, transparent)', color: 'var(--accent)' }}
      >
        <Icon name={icon} size={20} />
      </span>
      <h3 className="font-display text-base font-semibold">{title}</h3>
      <p className="max-w-sm text-sm" style={{ color: 'var(--textDim)' }}>
        {body}
      </p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1 rounded-full p-1"
      style={{ background: 'color-mix(in srgb, var(--panel2) 80%, transparent)' }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className="relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors"
            style={{ color: active ? 'var(--bg)' : 'var(--textDim)' }}
          >
            {active && (
              <motion.span
                layoutId={`seg-${ariaLabel}`}
                className="absolute inset-0 rounded-full"
                style={{ background: 'var(--accent)' }}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              />
            )}
            <span className="relative flex items-center gap-1.5">
              {option.icon && <Icon name={option.icon} size={13} />}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2.5">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && (
          <span className="block text-xs" style={{ color: 'var(--textDim)' }}>
            {hint}
          </span>
        )}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
        style={{ background: checked ? 'var(--accent)' : 'var(--border)' }}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 34 }}
          className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow"
          style={{ left: checked ? 22 : 2 }}
        />
      </button>
    </label>
  );
}

export function Slider({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block py-2">
      <span className="flex items-center justify-between text-sm font-medium">
        {label}
        <span className="tabular-nums text-xs" style={{ color: 'var(--textDim)' }}>
          {Math.round(value * 100)}%
        </span>
      </span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label}
        className="mt-2 w-full accent-[var(--accent)]"
        style={{ accentColor: 'var(--accent)' }}
      />
    </label>
  );
}

/* ---------------------------------------------------------------- toasts */

interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'success' | 'error';
}

interface ToastState {
  toasts: Toast[];
  push: (toast: Omit<Toast, 'id'>) => void;
  dismiss: (id: number) => void;
}

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = Date.now() + Math.random();
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }].slice(-3) }));
    window.setTimeout(() => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })), 4200);
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function Toaster() {
  const { toasts, dismiss } = useToasts();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            onClick={() => dismiss(toast.id)}
            className="tta-panel pointer-events-auto flex w-full max-w-sm items-start gap-3 px-4 py-3"
          >
            <span
              className="mt-0.5"
              style={{
                color:
                  toast.tone === 'error'
                    ? 'var(--accent2)'
                    : toast.tone === 'success'
                      ? 'var(--win)'
                      : 'var(--accent)',
              }}
            >
              <Icon
                name={toast.tone === 'error' ? 'alert' : toast.tone === 'success' ? 'check' : 'sparkles'}
                size={17}
              />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{toast.title}</span>
              {toast.body && (
                <span className="block text-xs" style={{ color: 'var(--textDim)' }}>
                  {toast.body}
                </span>
              )}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ----------------------------------------------------------------- modal */

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            className="tta-panel w-full max-w-md p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-1.5 transition-colors hover:bg-white/10"
              >
                <Icon name="close" size={17} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
