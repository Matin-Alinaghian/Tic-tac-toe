import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PageHeader } from '../app/Shell';
import { Avatar, LevelBar, Stat } from '../ui/components';
import { Icon } from '../ui/icons';
import { useAuth } from '../store/auth';
import { levelProgress, useProgress } from '../store/progress';
import { useSettings } from '../store/settings';
import { orderedGames } from '../game/catalog';

const EXTRAS = [
  {
    to: '/online',
    icon: 'wifi',
    title: 'Online arena',
    body: 'Private room, invite code or a quick random rival.',
    badge: 'Live',
  },
  {
    to: '/daily',
    icon: 'sparkles',
    title: 'Daily challenge',
    body: 'One puzzle a day. Find the winning plan for XP.',
    badge: 'Daily',
  },
  {
    to: '/tournament',
    icon: 'trophy',
    title: 'Cups',
    body: 'A knockout bracket for 2, 4 or 8 players. Lose once and you are out.',
    badge: 'Bracket',
  },
];

export default function Home() {
  const user = useAuth((s) => s.user);
  const progress = useProgress();
  const name = user?.display_name ?? progress.displayName;

  const gameOrder = useSettings((s) => s.gameOrder);
  const hiddenGames = useSettings((s) => s.hiddenGames);
  const playableGames = orderedGames(gameOrder, hiddenGames);
  const cards = [
    ...playableGames.map((game) => ({
      to: `/games/${game.id}`,
      icon: game.icon,
      title: game.title,
      body: game.body,
      badge: game.tag,
    })),
    ...EXTRAS,
  ];

  const xp = user?.xp ?? progress.xp;
  const wins = user?.wins ?? progress.wins;
  const losses = user?.losses ?? progress.losses;
  const draws = user?.draws ?? progress.draws;
  const games = wins + losses + draws;
  const level = levelProgress(xp);

  return (
    <div>
      <PageHeader
        title={`Ready, ${name.split(' ')[0]}`}
        subtitle={user ? (user.is_guest ? 'Guest session · progress stays on this device' : 'Your account is in sync') : 'Playing offline on this device'}
        action={
          <Link to="/profile" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="user" size={14} /> Profile
          </Link>
        }
      />

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="tta-panel mb-4 p-4"
      >
        <div className="flex items-center gap-3">
          <Avatar name={name} size={52} ring />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate font-display text-lg font-semibold">{name}</p>
              <span className="tta-chip shrink-0">
                <Icon name="star" size={11} /> Level {level.level}
              </span>
            </div>
            <div className="mt-1.5">
              <LevelBar value={level.pct} current={level.current} needed={level.needed} />
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Rating" value={user?.rating ?? 1000} icon="trophy" />
          <Stat label="Wins" value={wins} hint={games ? `${Math.round((wins / games) * 100)}% of ${games} matches` : 'No matches yet'} icon="check" />
          <Stat label="Streak" value={progress.streak} hint={user ? `${user.best_streak} best` : 'Local streak'} icon="flame" />
          <Stat label="Draws" value={draws} hint={`${losses} losses`} icon="scale" />
        </div>

        {!user && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--textDim)' }}>
            <Icon name="alert" size={13} />
            Sign in to keep these numbers on every device.
            <Link to="/signin" className="tta-link">
              Sign in
            </Link>
            <span aria-hidden>·</span>
            <Link to="/signup" className="tta-link">
              Create account
            </Link>
          </div>
        )}
      </motion.section>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((mode, index) => (
          <motion.div
            key={mode.to}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * index }}
          >
            <Link
              to={mode.to}
              className="tta-panel group flex h-full flex-col p-4 transition-transform hover:-translate-y-0.5"
            >
              <span className="flex items-center justify-between">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl"
                  style={{
                    background: 'color-mix(in srgb, var(--accent) 13%, transparent)',
                    color: 'var(--accent)',
                  }}
                >
                  <Icon name={mode.icon} size={19} />
                </span>
                <span className="tta-chip">{mode.badge}</span>
              </span>
              <span className="mt-3 font-display text-base font-semibold">{mode.title}</span>
              <span className="mt-1 text-[0.82rem] leading-relaxed" style={{ color: 'var(--textDim)' }}>
                {mode.body}
              </span>
              <span
                className="mt-3 flex items-center gap-1 text-xs font-semibold"
                style={{ color: 'var(--accent)' }}
              >
                Start <Icon name="arrowRight" size={13} />
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      <section className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="tta-panel p-4">
          <h2 className="mb-2 flex items-center gap-1.5 font-display text-sm font-semibold">
            <Icon name="clock" size={14} style={{ color: 'var(--accent)' }} /> Recent matches
          </h2>
          {progress.matches.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--textDim)' }}>
              Your offline matches will appear here.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {progress.matches.slice(0, 4).map((match) => (
                <li key={match.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2">
                    <span
                      className="grid h-6 w-6 place-items-center rounded-md"
                      style={{
                        background:
                          match.result === 'win'
                            ? 'color-mix(in srgb, var(--win) 16%, transparent)'
                            : 'color-mix(in srgb, var(--accent2) 14%, transparent)',
                        color: match.result === 'win' ? 'var(--win)' : 'var(--accent2)',
                      }}
                    >
                      <Icon name={match.result === 'win' ? 'check' : match.result === 'draw' ? 'scale' : 'close'} size={12} />
                    </span>
                    <span className="capitalize">{match.result}</span>
                    <span style={{ color: 'var(--textDim)' }}>· {match.opponent}</span>
                  </span>
                  <span className="tabular-nums" style={{ color: 'var(--textDim)' }}>
                    +{match.xp} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="tta-panel p-4">
          <h2 className="mb-2 flex items-center gap-1.5 font-display text-sm font-semibold">
            <Icon name="sparkles" size={14} style={{ color: 'var(--accent)' }} /> Next up
          </h2>
          <ul className="space-y-2 text-xs">
            <li className="flex items-center justify-between gap-2">
              <span>Add a friend and play a real rival</span>
              <Link to="/friends" className="tta-link">
                Friends
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Climb the weekly board</span>
              <Link to="/leaderboard" className="tta-link">
                View ranks
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Unlock your next award</span>
              <Link to="/achievements" className="tta-link">
                Awards
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Change theme and pieces</span>
              <Link to="/settings" className="tta-link">
                Customize
              </Link>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span>Unlock a new look with XP</span>
              <Link to="/store" className="tta-link">
                Store
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
