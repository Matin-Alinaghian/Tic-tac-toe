import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Icon } from '../ui/icons';
import { GAME_CATALOG } from '../game/catalog';
import { useSettings } from '../store/settings';
import { useAuth } from '../store/auth';
import { PIECE_SETS, type PieceSetId } from '../ui/pieces';
import { THEMES } from '../ui/themes';
import { useGameLook } from '../ui/gameLook';
import { api } from '../lib/api';

export default function GameDetailPage() {
  const { id } = useParams<{ id: string }>();
  const hidden = useSettings((s) => s.hiddenGames);
  const set = useSettings((s) => s.set);
  const setLook = useSettings((s) => s.setLook);
  const clearLook = useSettings((s) => s.clearLook);
  const token = useAuth((s) => s.token);
  const look = useGameLook(id);
  const storeQuery = useQuery({
    queryKey: ['store'],
    queryFn: () => api.store(token as string),
    enabled: Boolean(token),
  });
  /** A look is free, owned, or unknown to the local catalogue. */
  const canUse = (kind: 'theme' | 'piece', lookId: string) => {
    const item = storeQuery.data?.items.find((entry) => entry.kind === kind && entry.id === lookId);
    return !item || item.price === 0 || item.owned;
  };
  const locked = (kind: 'theme' | 'piece', lookId: string) => {
    const item = storeQuery.data?.items.find((entry) => entry.kind === kind && entry.id === lookId);
    return Boolean(item && !item.owned && item.price > 0);
  };
  const game = GAME_CATALOG.find((entry) => entry.id === id);

  if (!game) {
    return (
      <div>
        <PageHeader title="Game not found" subtitle="This game is not in the list." />
        <Link to="/games" className="tta-btn tta-btn-primary">
          <Icon name="arrowLeft" size={14} /> Back to Play
        </Link>
      </div>
    );
  }

  const isHidden = hidden.includes(game.id);
  const board = game.board;
  // Othello and Connect Four use their own discs, and Ludo uses pawns.
  const piecesApply = ['classic3', 'classic4', 'classic5', 'ultimate'].includes(game.id);

  const modes = [
    {
      key: 'ai',
      title: 'Play the AI',
      body: 'Four levels, from easy to expert.',
      icon: 'bot',
      to: board ? `/play/ai?board=${board}` : '/ludo',
    },
    {
      key: 'local',
      title: 'Two players',
      body: board ? 'One device, one board, two seats.' : 'Pass and play with 2–4 seats.',
      icon: 'users',
      to: board ? `/play/local?board=${board}` : '/ludo',
    },
    {
      key: 'online',
      title: 'Online',
      body: game.online ? 'Open a room or join a rival.' : 'Online rooms for this game are not ready.',
      icon: 'wifi',
      to: game.online ? `/online?board=${game.id}` : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title={game.title}
        subtitle={game.body}
        action={
          <Link to="/games" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="arrowLeft" size={13} /> Play
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        {modes.map((mode) =>
          mode.to ? (
            <Link
              key={mode.key}
              to={mode.to}
              className="tta-panel flex flex-col p-4 transition-transform hover:-translate-y-0.5"
            >
              <span
                className="grid h-10 w-10 place-items-center rounded-xl"
                style={{
                  background: 'color-mix(in srgb, var(--accent) 13%, transparent)',
                  color: 'var(--accent)',
                }}
              >
                <Icon name={mode.icon} size={19} />
              </span>
              <h2 className="mt-3 font-display text-base font-semibold">{mode.title}</h2>
              <p className="mt-1 flex-1 text-[0.82rem]" style={{ color: 'var(--textDim)' }}>
                {mode.body}
              </p>
              <span className="mt-3 flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                Start <Icon name="arrowRight" size={13} />
              </span>
            </Link>
          ) : (
            <div
              key={mode.key}
              aria-disabled
              className="tta-panel flex flex-col p-4"
              style={{ opacity: 0.55 }}
            >
              <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: 'var(--panel2)' }}>
                <Icon name="wifiOff" size={19} />
              </span>
              <h2 className="mt-3 font-display text-base font-semibold">{mode.title}</h2>
              <p className="mt-1 flex-1 text-[0.82rem]" style={{ color: 'var(--textDim)' }}>
                {mode.body}
              </p>
              <span className="mt-3 text-xs font-semibold" style={{ color: 'var(--textDim)' }}>
                Not ready
              </span>
            </div>
          ),
        )}
      </div>

      <section className="tta-panel mt-4 p-4">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-display text-base font-semibold">
            <Icon name="palette" size={16} style={{ color: 'var(--accent)' }} /> Look for this game
          </h2>
          {look.custom && (
            <button
              type="button"
              onClick={() => clearLook(game.id)}
              className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-[0.7rem]"
            >
              <Icon name="refresh" size={12} /> Use my main look
            </button>
          )}
        </div>
        <p className="mb-3 text-xs" style={{ color: 'var(--textDim)' }}>
          Theme and pieces chosen here apply to {game.title} only. Every other game keeps its own look.
        </p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {THEMES.map((item) => {
            const active = look.theme === item.id;
            const isLocked = locked('theme', item.id);
            return (
              <button
                key={item.id}
                type="button"
                disabled={isLocked}
                onClick={() => setLook(game.id, { theme: item.id })}
                aria-pressed={active}
                aria-label={`Use ${item.name} for ${game.title}`}
                className="relative rounded-lg border p-2 text-left transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  background: item.tokens.panel,
                }}
              >
                <span className="flex gap-1">
                  {[item.tokens.bg, item.tokens.accent, item.tokens.accent2].map((color, swatch) => (
                    <span
                      key={`${item.id}-${swatch}`}
                      className="h-4 w-4 rounded-full border"
                      style={{ background: color, borderColor: 'rgba(255,255,255,0.15)' }}
                    />
                  ))}
                </span>
                <span
                  className="mt-1.5 flex items-center gap-1 text-[0.74rem] font-semibold"
                  style={{ color: item.tokens.text }}
                >
                  {item.name}
                  {active && <Icon name="check" size={11} />}
                  {isLocked && <Icon name="lock" size={10} />}
                </span>
              </button>
            );
          })}
        </div>
        {piecesApply && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className="text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
            Your pieces
            <select
              className="tta-input mt-1 !py-1.5 text-xs"
              value={look.pieceSet}
              onChange={(event) => setLook(game.id, { pieceSet: event.target.value as PieceSetId })}
            >
              {PIECE_SETS.filter((piece) => canUse('piece', piece.id) || piece.id === look.pieceSet).map(
                (piece) => (
                  <option key={piece.id} value={piece.id}>
                    {piece.name} — {piece.hint}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
            Rival's pieces on your screen
            <select
              className="tta-input mt-1 !py-1.5 text-xs"
              value={look.opponentPieceSet}
              onChange={(event) => setLook(game.id, { opponentPieceSet: event.target.value as PieceSetId })}
            >
              {PIECE_SETS.filter(
                (piece) => canUse('piece', piece.id) || piece.id === look.opponentPieceSet,
              ).map((piece) => (
                <option key={piece.id} value={piece.id}>
                  {piece.name} — {piece.hint}
                </option>
              ))}
            </select>
          </label>
        </div>
        )}
      </section>

      <section className="tta-panel mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="text-sm font-semibold">Show this game on Play</h2>
          <p className="text-xs" style={{ color: 'var(--textDim)' }}>
            Turn it off to hide the card. You can change the order on the Play screen.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/settings" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="palette" size={13} /> Theme & pieces
          </Link>
          <Link to="/games/manage" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="grid" size={13} /> Choose games
          </Link>
          <button
            type="button"
            onClick={() =>
              set('hiddenGames', isHidden ? hidden.filter((entry) => entry !== game.id) : [...hidden, game.id])
            }
            className="tta-btn tta-btn-primary !px-3 !py-1.5 text-xs"
          >
            {isHidden ? 'Show on Play' : 'Hide from Play'}
          </button>
        </div>
      </section>
    </div>
  );
}
