import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Logo, Modal, Segmented, Slider, Toggle, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { Glyph, PIECE_SETS, type PieceSetId } from '../ui/pieces';
import { THEMES } from '../ui/themes';
import { useSettings } from '../store/settings';
import { useAuth } from '../store/auth';
import { useProgress } from '../store/progress';
import { audio } from '../lib/audio';
import { api } from '../lib/api';

export default function SettingsPage() {
  const settings = useSettings();
  const set = settings.set;
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.token);
  const updateSettings = useAuth((s) => s.updateSettings);
  const convert = useAuth((s) => s.convert);
  const push = useToasts((s) => s.push);
  const navigate = useNavigate();
  const resetProgress = useProgress((s) => s.reset);
  const setDisplayName = useProgress((s) => s.setDisplayName);
  const localName = useProgress((s) => s.displayName);

  const [guestName, setGuestName] = useState('');
  const [guestPassword, setGuestPassword] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [converting, setConverting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const storeQuery = useQuery({
    queryKey: ['store'],
    queryFn: () => api.store(token as string),
    enabled: Boolean(token),
  });

  /** A look can be worn when it is free, owned, or unknown to the local catalogue. */
  const canUse = (kind: 'theme' | 'piece', id: string) => {
    const item = storeQuery.data?.items.find((entry) => entry.kind === kind && entry.id === id);
    return !item || item.price === 0 || item.owned;
  };

  const lockedLook = (kind: 'theme' | 'piece', id: string) => {
    const item = storeQuery.data?.items.find((entry) => entry.kind === kind && entry.id === id);
    return Boolean(item && !item.owned && item.price > 0);
  };

  const explainLock = (name: string) => {
    push({
      title: 'Locked look',
      body: `Unlock ${name} in the store with XP.`,
      tone: 'info',
    });
    navigate('/store');
  };

  // Push appearance changes to the account, debounced.
  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void updateSettings({
        theme: settings.theme,
        piece_set: settings.pieceSet,
        opponent_piece_set: settings.opponentPieceSet,
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [settings.theme, settings.pieceSet, settings.opponentPieceSet, user, updateSettings]);

  const submitConvert = async (event: React.FormEvent) => {
    event.preventDefault();
    setConverting(true);
    const ok = await convert(guestName.trim(), guestPassword, guestEmail.trim() || undefined);
    setConverting(false);
    if (ok) {
      push({ title: 'Account created', body: 'Your progress is now saved to the server.', tone: 'success' });
      setGuestPassword('');
    }
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Look, sound and account" />

      <div className="grid gap-3 lg:grid-cols-2">
        <section className="tta-panel p-4 lg:col-span-2">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
              <Icon name="palette" size={16} style={{ color: 'var(--accent)' }} /> Theme
            </h2>
            <Link to="/store" className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-[0.7rem]">
              <Icon name="star" size={12} /> Store
            </Link>
          </div>
          <p className="mb-3 text-xs" style={{ color: 'var(--textDim)' }}>
            Applies to your screen only. Your rival keeps their own theme. Open a game and use
            “Look for this game” to give it a theme and pieces of its own.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {THEMES.map((item) => {
              const active = settings.theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => (canUse('theme', item.id) ? set('theme', item.id) : explainLock(item.name))}
                  aria-pressed={active}
                  className="relative rounded-[calc(var(--radius)*0.8)] border p-2.5 text-left transition-transform hover:-translate-y-0.5"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    background: item.tokens.panel,
                  }}
                >
                  {active && (
                    <span className="absolute right-2 top-2" style={{ color: item.tokens.accent }}>
                      <Icon name="check" size={13} />
                    </span>
                  )}
                  {lockedLook('theme', item.id) && (
                    <span
                      className="absolute right-2 top-2"
                      style={{ color: item.tokens.textDim }}
                      aria-label="Locked, open the store"
                    >
                      <Icon name="lock" size={12} />
                    </span>
                  )}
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
                  <span className="block text-[0.64rem]" style={{ color: item.tokens.textDim }}>
                    {item.tagline}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="tta-panel p-4">
          <h2 className="mb-1 flex items-center gap-1.5 font-display text-base font-semibold">
            <Icon name="grid" size={16} style={{ color: 'var(--accent)' }} /> Your pieces
          </h2>
          <p className="mb-3 text-xs" style={{ color: 'var(--textDim)' }}>
            Pick the set you place and how your rival's marks look to you.
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {PIECE_SETS.map((piece) => {
              const active = settings.pieceSet === piece.id;
              return (
                <button
                  key={piece.id}
                  type="button"
                  onClick={() => (canUse('piece', piece.id) ? set('pieceSet', piece.id) : explainLock(piece.name))}
                  aria-pressed={active}
                  aria-label={`Use ${piece.name} pieces`}
                  className="rounded-lg border p-2 transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    background: active ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : 'transparent',
                  }}
                >
                  <span className="flex items-center justify-center gap-1">
                    <span className="h-5 w-5">
                      <Glyph mark="X" set={piece.id} color="var(--markX)" custom={settings.customMarks} />
                    </span>
                    <span className="h-5 w-5">
                      <Glyph mark="O" set={piece.id} color="var(--markO)" custom={settings.customMarks} />
                    </span>
                  </span>
                  <span className="mt-1 flex items-center justify-center gap-1 text-[0.62rem] font-medium">
                    {piece.name}
                    {lockedLook('piece', piece.id) && <Icon name="lock" size={9} />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <p className="mb-1 text-[0.7rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
              Rival's pieces on your screen
            </p>
            <select
              className="tta-input !py-1.5 text-xs"
              value={settings.opponentPieceSet}
              onChange={(event) => set('opponentPieceSet', event.target.value as PieceSetId)}
              aria-label="Rival piece set"
            >
              {PIECE_SETS.filter((piece) => canUse('piece', piece.id)).map((piece) => (
                <option key={piece.id} value={piece.id}>
                  {piece.name} — {piece.hint}
                </option>
              ))}
            </select>
          </div>

          {settings.pieceSet === 'custom' && (
            <div className="mt-3 flex gap-2">
              <label className="flex-1 text-[0.7rem]">
                X mark
                <input
                  className="tta-input mt-1 text-center"
                  maxLength={2}
                  value={settings.customMarks.X}
                  onChange={(event) =>
                    set('customMarks', { ...settings.customMarks, X: event.target.value || '★' })
                  }
                />
              </label>
              <label className="flex-1 text-[0.7rem]">
                O mark
                <input
                  className="tta-input mt-1 text-center"
                  maxLength={2}
                  value={settings.customMarks.O}
                  onChange={(event) =>
                    set('customMarks', { ...settings.customMarks, O: event.target.value || '●' })
                  }
                />
              </label>
            </div>
          )}
        </section>

        <section className="tta-panel p-4">
          <h2 className="mb-1 flex items-center gap-1.5 font-display text-base font-semibold">
            <Icon name="sound" size={16} style={{ color: 'var(--accent)' }} /> Sound and motion
          </h2>
          <Toggle
            checked={settings.soundEnabled}
            onChange={(value) => {
              set('soundEnabled', value);
              if (value) {
                audio.unlock();
                audio.play('click');
              }
            }}
            label="Sound effects"
            hint="Marks, turns and results"
          />
          <Slider
            label="Effects volume"
            value={settings.sfxVolume}
            disabled={!settings.soundEnabled}
            onChange={(value) => set('sfxVolume', value)}
          />
          <div className="tta-hairline my-1" />
          <Toggle
            checked={settings.musicEnabled}
            onChange={(value) => set('musicEnabled', value)}
            label="Ambient music"
            hint="Generated live, never loops a file"
          />
          <Slider
            label="Music volume"
            value={settings.musicVolume}
            disabled={!settings.musicEnabled}
            onChange={(value) => set('musicVolume', value)}
          />
          <div className="tta-hairline my-1" />
          <p className="mb-1 text-sm font-medium">Animations</p>
          <Segmented
            value={settings.motion}
            options={[
              { value: 'full' as const, label: 'Full' },
              { value: 'reduced' as const, label: 'Reduced' },
            ]}
            onChange={(value) => set('motion', value)}
            ariaLabel="Animation level"
          />
          <p className="mt-1.5 text-[0.68rem]" style={{ color: 'var(--textDim)' }}>
            {settings.reducedMotionSystem
              ? 'Your system asks for reduced motion, so animations are limited too.'
              : 'Reduced motion removes particles, layout shifts and spring motion.'}
          </p>
        </section>

        <section className="tta-panel p-4 lg:col-span-2">
          <h2 className="mb-1 flex items-center gap-1.5 font-display text-base font-semibold">
            <Icon name="user" size={16} style={{ color: 'var(--accent)' }} /> Account
          </h2>

          {user ? (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-semibold">{user.display_name}</p>
                <p className="text-xs" style={{ color: 'var(--textDim)' }}>
                  @{user.username} {user.is_guest ? '· guest account' : `· joined ${new Date(user.created_at).toLocaleDateString()}`}
                </p>
              </div>
              <Link to="/profile" className="tta-btn tta-btn-ghost !py-1.5 text-xs">
                Open profile
              </Link>
            </div>
          ) : (
            <p className="text-xs" style={{ color: 'var(--textDim)' }}>
              You are playing offline. Create an account to sync stats and join ranked play.
            </p>
          )}

          {user?.is_guest && (
            <form onSubmit={submitConvert} className="mt-3 grid gap-2 sm:grid-cols-3">
              <input
                className="tta-input"
                placeholder="Choose a username"
                value={guestName}
                onChange={(event) => setGuestName(event.target.value)}
                minLength={3}
                maxLength={20}
                required
                aria-label="Username"
              />
              <input
                className="tta-input"
                type="email"
                placeholder="Email (optional)"
                value={guestEmail}
                onChange={(event) => setGuestEmail(event.target.value)}
                aria-label="Email"
              />
              <input
                className="tta-input"
                type="password"
                placeholder="Password"
                value={guestPassword}
                onChange={(event) => setGuestPassword(event.target.value)}
                minLength={8}
                required
                aria-label="Password"
              />
              <button type="submit" className="tta-btn tta-btn-primary sm:col-span-3" disabled={converting}>
                <Icon name="lock" size={14} /> Save this guest as a permanent account
              </button>
            </form>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-2">
              <Logo size={22} />
              <span className="text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
                Local name: {localName}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                className="tta-input !w-36 !py-1.5 text-xs"
                value={localName}
                onChange={(event) => setDisplayName(event.target.value)}
                aria-label="Local display name"
              />
              <button type="button" className="tta-btn tta-btn-ghost !py-1.5 text-xs" onClick={() => setConfirmReset(true)}>
                <Icon name="refresh" size={13} /> Reset device data
              </button>
            </div>
          </div>
        </section>
      </div>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset device progress?">
        <p className="text-sm" style={{ color: 'var(--textDim)' }}>
          This clears local stats, history and unlocks on this device only. Server data for a signed-in
          account stays untouched.
        </p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="tta-btn tta-btn-ghost flex-1"
            onClick={() => setConfirmReset(false)}
          >
            Keep data
          </button>
          <button
            type="button"
            className="tta-btn tta-btn-primary flex-1"
            onClick={() => {
              resetProgress();
              setConfirmReset(false);
              push({ title: 'Local data cleared', tone: 'info' });
            }}
          >
            Reset
          </button>
        </div>
      </Modal>
    </div>
  );
}
