import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../app/Shell';
import { Icon } from '../ui/icons';
import { GAME_CATALOG } from '../game/catalog';
import { useSettings } from '../store/settings';

export default function GameDetailPage() {
  const { id } = useParams<{ id: string }>();
  const hidden = useSettings((s) => s.hiddenGames);
  const set = useSettings((s) => s.set);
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
