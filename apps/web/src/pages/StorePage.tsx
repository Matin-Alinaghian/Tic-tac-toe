import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { EmptyState, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { Glyph, type PieceSetId } from '../ui/pieces';
import { THEME_MAP, type ThemeId } from '../ui/themes';
import { api, type StoreItem } from '../lib/api';
import { useAuth } from '../store/auth';
import { useSettings } from '../store/settings';

export default function StorePage() {
  const token = useAuth((s) => s.token);
  const refresh = useAuth((s) => s.refresh);
  const updateSettings = useAuth((s) => s.updateSettings);
  const push = useToasts((s) => s.push);
  const queryClient = useQueryClient();
  const settings = useSettings();
  const [busy, setBusy] = useState<string | null>(null);

  const storeQuery = useQuery({
    queryKey: ['store'],
    queryFn: () => api.store(token as string),
    enabled: Boolean(token),
  });

  if (!token) {
    return (
      <div>
        <PageHeader title="Store" subtitle="Unlock themes and piece sets with XP" />
        <EmptyState
          icon="star"
          title="Sign in to use the store"
          body="Your XP and your unlocks live on your account. Guests can earn XP and unlock looks too."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/signin" className="tta-btn tta-btn-primary">
                Sign in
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

  const catalog = storeQuery.data;
  const items = catalog?.items ?? [];

  const run = async (
    key: string,
    action: () => Promise<void>,
    success: string,
    onDone?: () => void,
  ) => {
    setBusy(key);
    try {
      await action();
      push({ title: success, tone: 'success' });
      onDone?.();
    } catch (error) {
      push({
        title: 'Store',
        body: error instanceof Error ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const unlock = (item: StoreItem) =>
    run(
      `${item.kind}-${item.id}`,
      async () => {
        await api.unlockStoreItem(item.kind, item.id, token);
        await queryClient.invalidateQueries({ queryKey: ['store'] });
      },
      `${item.name} unlocked`,
    );

  const equip = (item: StoreItem) =>
    run(
      `${item.kind}-${item.id}`,
      async () => {
        await api.equipStoreItem(item.kind, item.id, token);
        if (item.kind === 'theme') {
          settings.set('theme', item.id as ThemeId);
          await updateSettings({ theme: item.id });
        } else {
          settings.set('pieceSet', item.id as PieceSetId);
          await updateSettings({ piece_set: item.id });
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['store'] }),
          refresh(),
        ]);
      },
      `${item.name} equipped`,
    );

  const buttonFor = (item: StoreItem) => {
    if (item.equipped) {
      return (
        <span className="tta-chip !py-1 text-[0.62rem]" style={{ color: 'var(--win)' }}>
          <Icon name="check" size={10} /> Equipped
        </span>
      );
    }
    if (item.owned) {
      return (
        <button
          type="button"
          className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
          disabled={busy === `${item.kind}-${item.id}`}
          onClick={() => void equip(item)}
        >
          Equip
        </button>
      );
    }
    const affordable = (catalog?.xp_available ?? 0) >= item.price;
    return (
      <button
        type="button"
        className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
        disabled={!affordable || busy === `${item.kind}-${item.id}`}
        title={affordable ? `Unlock for ${item.price} XP` : `You need ${item.price} XP`}
        onClick={() => void unlock(item)}
      >
        <Icon name="lock" size={11} /> {item.price} XP
      </button>
    );
  };

  return (
    <div>
      <PageHeader
        title="Store"
        subtitle="Spend earned XP on a new look"
        action={
          <Link to="/settings" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="palette" size={13} /> Appearance
          </Link>
        }
      />

      {storeQuery.isLoading && <Spinner label="Loading the store" />}
      {storeQuery.isError && (
        <p className="text-sm" style={{ color: 'var(--accent2)' }}>
          {(storeQuery.error as Error).message}
        </p>
      )}

      {catalog && (
        <>
          <div className="tta-panel mb-4 flex flex-wrap items-center justify-between gap-2 p-3.5">
            <div className="flex items-center gap-2">
              <span
                className="grid h-9 w-9 place-items-center rounded-xl"
                style={{ background: 'color-mix(in srgb, var(--accent) 14%, transparent)', color: 'var(--accent)' }}
              >
                <Icon name="star" size={17} />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  {catalog.xp_available.toLocaleString()} XP to spend
                </p>
                <p className="text-[0.66rem]" style={{ color: 'var(--textDim)' }}>
                  {catalog.xp.toLocaleString()} XP earned in total. Buying a look never lowers
                  your level.
                </p>
              </div>
            </div>
            <Link to="/play/ai" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
              Earn more XP
            </Link>
          </div>

          <section className="mb-4">
            <h2 className="mb-2 flex items-center gap-1.5 font-display text-base font-semibold">
              <Icon name="palette" size={15} style={{ color: 'var(--accent)' }} /> Themes
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items
                .filter((item) => item.kind === 'theme')
                .map((item) => {
                  const theme = THEME_MAP[item.id as ThemeId];
                  return (
                    <div
                      key={item.id}
                      className="rounded-[calc(var(--radius)*0.8)] border p-3"
                      style={{
                        borderColor: item.equipped ? 'var(--accent)' : 'var(--border)',
                        background: theme?.tokens.panel ?? 'var(--panel2)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p
                            className="text-sm font-semibold"
                            style={{ color: theme?.tokens.text ?? 'var(--text)' }}
                          >
                            {item.name}
                          </p>
                          <p
                            className="text-[0.66rem]"
                            style={{ color: theme?.tokens.textDim ?? 'var(--textDim)' }}
                          >
                            {item.hint}
                          </p>
                        </div>
                        {!item.owned && (
                          <span className="tta-chip !py-0 text-[0.6rem]">
                            <Icon name="lock" size={9} /> {item.price}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex gap-1">
                        {[theme?.tokens.bg, theme?.tokens.accent, theme?.tokens.accent2, theme?.tokens.markX]
                          .filter(Boolean)
                          .map((color, index) => (
                            <span
                              key={`${item.id}-${index}`}
                              className="h-4 w-4 rounded-full border"
                              style={{ background: color, borderColor: 'rgba(255,255,255,0.15)' }}
                            />
                          ))}
                      </div>
                      <div className="mt-3 flex justify-end">{buttonFor(item)}</div>
                    </div>
                  );
                })}
            </div>
          </section>

          <section>
            <h2 className="mb-2 flex items-center gap-1.5 font-display text-base font-semibold">
              <Icon name="grid" size={15} style={{ color: 'var(--accent)' }} /> Piece sets
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {items
                .filter((item) => item.kind === 'piece')
                .map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[calc(var(--radius)*0.8)] border p-3"
                    style={{
                      borderColor: item.equipped ? 'var(--accent)' : 'var(--border)',
                      background: item.equipped
                        ? 'color-mix(in srgb, var(--accent) 8%, transparent)'
                        : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1" style={{ color: 'var(--markX)' }}>
                        <span className="h-7 w-7">
                          <Glyph mark="X" set={item.id as PieceSetId} color="var(--markX)" custom={settings.customMarks} />
                        </span>
                        <span className="h-7 w-7" style={{ color: 'var(--markO)' }}>
                          <Glyph mark="O" set={item.id as PieceSetId} color="var(--markO)" custom={settings.customMarks} />
                        </span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">{item.name}</p>
                        <p className="text-[0.66rem]" style={{ color: 'var(--textDim)' }}>
                          {item.hint}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="tta-chip !py-0 text-[0.6rem]">
                        {item.price === 0 ? 'Free' : `${item.price} XP`}
                      </span>
                      {buttonFor(item)}
                    </div>
                  </div>
                ))}
            </div>
          </section>
        </>
      )}

      <p className="mt-4 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        You keep every look you unlock. XP already earned is not lost when you buy: the store
        keeps a separate balance. Unlocks stay on your account, on every device.
      </p>
    </div>
  );
}
