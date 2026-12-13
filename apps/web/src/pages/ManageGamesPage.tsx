import { Link } from 'react-router-dom';
import { PageHeader } from '../app/Shell';
import { Icon } from '../ui/icons';
import { allGamesInOrder, GAME_CATALOG, gameHref } from '../game/catalog';
import { useSettings } from '../store/settings';

export default function ManageGamesPage() {
  const order = useSettings((s) => s.gameOrder);
  const hidden = useSettings((s) => s.hiddenGames);
  const set = useSettings((s) => s.set);
  const games = allGamesInOrder(order);

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= games.length) return;
    const ids = games.map((game) => game.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    set('gameOrder', ids);
  };

  const toggle = (id: string) => {
    set(
      'hiddenGames',
      hidden.includes(id) ? hidden.filter((entry) => entry !== id) : [...hidden, id],
    );
  };

  const shown = GAME_CATALOG.length - hidden.length;

  return (
    <div>
      <PageHeader
        title="Choose games"
        subtitle={`${shown} of ${GAME_CATALOG.length} games show on the Play screen`}
        action={
          <Link to="/games" className="tta-btn tta-btn-primary !px-3 !py-1.5 text-xs">
            <Icon name="check" size={13} /> Done
          </Link>
        }
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => set('hiddenGames', [])}
          className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
        >
          <Icon name="eye" size={13} /> Show all
        </button>
        <button
          type="button"
          onClick={() => set('gameOrder', GAME_CATALOG.map((game) => game.id))}
          className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
        >
          <Icon name="refresh" size={13} /> Reset order
        </button>
      </div>

      <ol className="space-y-2">
        {games.map((game, index) => {
          const isHidden = hidden.includes(game.id);
          return (
            <li
              key={game.id}
              className="tta-panel flex items-center gap-2 p-2.5 sm:gap-3 sm:p-3"
              style={{ opacity: isHidden ? 0.62 : 1 }}
            >
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
                style={{
                  background: 'color-mix(in srgb, var(--accent) 12%, transparent)',
                  color: 'var(--accent)',
                }}
              >
                <Icon name={game.icon} size={17} />
              </span>

              <div className="min-w-0 flex-1">
                <Link to={gameHref(game)} className="block truncate text-sm font-semibold hover:underline">
                  {game.title}
                </Link>
                <p className="truncate text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
                  {game.tag} · {isHidden ? 'Hidden from Play' : 'Shows on Play'}
                </p>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move ${game.title} up`}
                  className="rounded-lg p-1.5 disabled:opacity-25"
                  style={{ background: 'var(--panel2)' }}
                >
                  <Icon name="arrowLeft" size={14} style={{ transform: 'rotate(90deg)' }} />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === games.length - 1}
                  aria-label={`Move ${game.title} down`}
                  className="rounded-lg p-1.5 disabled:opacity-25"
                  style={{ background: 'var(--panel2)' }}
                >
                  <Icon name="arrowRight" size={14} style={{ transform: 'rotate(90deg)' }} />
                </button>
                <button
                  type="button"
                  onClick={() => toggle(game.id)}
                  aria-pressed={!isHidden}
                  aria-label={`${isHidden ? 'Show' : 'Hide'} ${game.title} on Play`}
                  className="rounded-lg px-2 py-1.5 text-[0.68rem] font-semibold"
                  style={{
                    background: isHidden
                      ? 'var(--panel2)'
                      : 'color-mix(in srgb, var(--accent) 16%, transparent)',
                    color: isHidden ? 'var(--textDim)' : 'var(--accent)',
                  }}
                >
                  {isHidden ? 'Show' : 'Showing'}
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-3 text-xs" style={{ color: 'var(--textDim)' }}>
        Use the arrows to change the order. The Play screen uses this order.
      </p>
    </div>
  );
}
