import { Link } from 'react-router-dom';
import { PageHeader } from '../app/Shell';
import { Icon } from '../ui/icons';
import { gameHref, orderedGames } from '../game/catalog';
import { useSettings } from '../store/settings';

export default function GamesPage() {
  const order = useSettings((s) => s.gameOrder);
  const hidden = useSettings((s) => s.hiddenGames);
  const games = orderedGames(order, hidden);

  return (
    <div>
      <PageHeader
        title="Play"
        subtitle="Pick one of your games. Open it to choose a mode."
        action={
          <Link to="/games/manage" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="settings" size={13} /> Choose games
          </Link>
        }
      />

      {games.length === 0 ? (
        <section className="tta-panel p-6 text-center">
          <p className="font-display text-lg font-semibold">No games selected</p>
          <p className="mt-1 text-sm" style={{ color: 'var(--textDim)' }}>
            Turn games on to see them here.
          </p>
          <Link to="/games/manage" className="tta-btn tta-btn-primary mt-4">
            <Icon name="grid" size={14} /> Choose games
          </Link>
        </section>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <Link
              key={game.id}
              to={gameHref(game)}
              className="tta-panel group flex h-full flex-col p-4 transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 13%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <Icon name={game.icon} size={19} />
                </span>
                <span className="tta-chip">{game.tag}</span>
              </div>
              <h2 className="mt-3 font-display text-base font-semibold">{game.title}</h2>
              <p className="mt-1 flex-1 text-[0.82rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
                {game.body}
              </p>
              <span
                className="mt-3 flex items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                Open <Icon name="arrowRight" size={13} />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
