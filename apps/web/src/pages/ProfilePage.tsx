import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Avatar, EmptyState, LevelBar, Spinner, Stat } from '../ui/components';
import { Icon } from '../ui/icons';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { levelProgress, useProgress } from '../store/progress';

const OUTCOME_STYLE: Record<string, { color: string; icon: string; label: string }> = {
  win: { color: 'var(--win)', icon: 'check', label: 'Win' },
  loss: { color: 'var(--accent2)', icon: 'close', label: 'Loss' },
  draw: { color: 'var(--textDim)', icon: 'scale', label: 'Draw' },
};

export default function ProfilePage() {
  const navigate = useNavigate();
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.token);
  const logout = useAuth((s) => s.logout);
  const progress = useProgress();

  const historyQuery = useQuery({
    queryKey: ['history', user?.id],
    queryFn: () => api.history(token as string, 20),
    enabled: Boolean(token),
  });

  if (!user) {
    const localGames = progress.wins + progress.losses + progress.draws;
    const level = levelProgress(progress.xp);
    return (
      <div>
        <PageHeader title="Profile" subtitle="Local guest profile" />
        <div className="tta-panel mb-3 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={progress.displayName} size={52} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold">{progress.displayName}</p>
              <p className="text-xs" style={{ color: 'var(--textDim)' }}>
                Level {level.level} · {localGames} matches on this device
              </p>
            </div>
            <Link to="/signup" className="tta-btn tta-btn-primary !py-1.5 text-xs">
              Create account
            </Link>
          </div>
          <div className="mt-3">
            <LevelBar value={level.pct} current={level.current} needed={level.needed} />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Stat label="Wins" value={progress.wins} />
            <Stat label="Losses" value={progress.losses} />
            <Stat label="Draws" value={progress.draws} />
          </div>
        </div>

        <h2 className="mb-2 font-display text-sm font-semibold">Local matches</h2>
        {progress.matches.length === 0 ? (
          <EmptyState
            icon="play"
            title="No matches yet"
            body="Play the AI or a friend on this device. Results land here straight away."
            action={
              <Link to="/play/ai" className="tta-btn tta-btn-primary">
                Start a match
              </Link>
            }
          />
        ) : (
          <ul className="tta-panel divide-y divide-[var(--border)]">
            {progress.matches.map((match) => {
              const style = OUTCOME_STYLE[match.result];
              return (
                <li key={match.id} className="flex items-center gap-3 px-3.5 py-2.5">
                  <span
                    className="grid h-7 w-7 place-items-center rounded-lg"
                    style={{ background: 'var(--panel2)', color: style.color }}
                  >
                    <Icon name={style.icon} size={13} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">
                      {style.label} · {match.opponent}
                    </span>
                    <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                      {new Date(match.playedAt).toLocaleString()} · {match.moves} moves
                    </span>
                  </span>
                  <span className="text-xs tabular-nums" style={{ color: 'var(--accent)' }}>
                    +{match.xp}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  }

  const level = levelProgress(user.xp);

  return (
    <div>
      <PageHeader
        title="Profile"
        subtitle={user.is_guest ? 'Guest session' : `Member since ${new Date(user.created_at).toLocaleDateString()}`}
        action={
          <button
            type="button"
            className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
            onClick={() => {
              logout();
              navigate('/');
            }}
          >
            <Icon name="logout" size={13} /> Sign out
          </button>
        }
      />

      <div className="tta-panel mb-3 p-4">
        <div className="flex items-center gap-3">
          <Avatar name={user.display_name} size={58} ring />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-display text-xl font-semibold">{user.display_name}</p>
              <span className="tta-chip">@{user.username}</span>
              {user.is_guest && (
                <span className="tta-chip" style={{ color: 'var(--accent2)' }}>
                  guest
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className="tta-chip">
                <Icon name="star" size={11} /> Level {level.level}
              </span>
              <span className="tta-chip">
                <Icon name="trophy" size={11} /> {user.rating}
              </span>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <LevelBar value={level.pct} current={level.current} needed={level.needed} />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Matches" value={user.total_games} icon="layers" />
          <Stat label="Wins" value={user.wins} hint={`${user.win_rate}% win rate`} icon="check" />
          <Stat label="Losses" value={user.losses} icon="close" />
          <Stat label="Best streak" value={user.best_streak} hint={`Current ${user.streak}`} icon="flame" />
        </div>

        {user.is_guest && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-xs" style={{ background: 'var(--panel2)' }}>
            <Icon name="lock" size={13} style={{ color: 'var(--accent)' }} />
            Guest progress is temporary. Save it as a permanent account.
            <Link to="/settings" className="tta-link ml-auto">
              Save account
            </Link>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link to="/achievements" className="tta-panel flex items-center gap-3 p-3.5">
          <Icon name="medal" size={18} style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-medium">Awards</span>
          <Icon name="arrowRight" size={14} className="ml-auto" />
        </Link>
        <Link to="/leaderboard" className="tta-panel flex items-center gap-3 p-3.5">
          <Icon name="trophy" size={18} style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-medium">Leaderboard</span>
          <Icon name="arrowRight" size={14} className="ml-auto" />
        </Link>
        <Link to="/settings" className="tta-panel flex items-center gap-3 p-3.5">
          <Icon name="palette" size={18} style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-medium">Customize</span>
          <Icon name="arrowRight" size={14} className="ml-auto" />
        </Link>
      </div>

      {user.is_admin && (
        <Link to="/admin/reports" className="tta-panel mt-3 flex items-center gap-3 p-3.5">
          <Icon name="flag" size={18} style={{ color: 'var(--accent)' }} />
          <span className="text-sm font-medium">Moderation queue</span>
          <span className="text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
            Review player reports
          </span>
          <Icon name="arrowRight" size={14} className="ml-auto" />
        </Link>
      )}

      <h2 className="mb-2 mt-5 font-display text-sm font-semibold">Match history</h2>
      {historyQuery.isLoading && (
        <div className="tta-panel grid place-items-center p-6">
          <Spinner label="Loading matches" />
        </div>
      )}
      {historyQuery.isError && (
        <EmptyState
          icon="wifiOff"
          title="History unavailable"
          body="The server did not answer. Local matches are still saved on this device."
        />
      )}
      {historyQuery.data && historyQuery.data.length === 0 && (
        <EmptyState
          icon="clock"
          title="No server matches yet"
          body="Play online or report an offline match while signed in to build your history."
          action={
            <Link to="/online" className="tta-btn tta-btn-primary">
              Play online
            </Link>
          }
        />
      )}
      {historyQuery.data && historyQuery.data.length > 0 && (
        <ul className="tta-panel divide-y" style={{ borderColor: 'var(--border)' }}>
          {historyQuery.data.map((item) => {
            const style = OUTCOME_STYLE[item.outcome];
            return (
              <li key={item.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <span
                  className="grid h-7 w-7 place-items-center rounded-lg"
                  style={{ background: 'var(--panel2)', color: style.color }}
                >
                  <Icon name={style.icon} size={13} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">
                    {style.label} vs {item.opponent}
                    {item.difficulty ? ` · ${item.difficulty}` : ''}
                  </span>
                  <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                    {item.board_type} · {item.move_count} moves ·{' '}
                    {new Date(item.finished_at).toLocaleDateString()}
                  </span>
                </span>
                <span className="text-right text-[0.68rem] tabular-nums">
                  <span className="block" style={{ color: 'var(--accent)' }}>
                    +{item.xp} XP
                  </span>
                  {item.rating_delta !== 0 && (
                    <span className="block" style={{ color: item.rating_delta > 0 ? 'var(--win)' : 'var(--accent2)' }}>
                      {item.rating_delta > 0 ? '+' : ''}
                      {item.rating_delta} rating
                    </span>
                  )}
                </span>
                {item.mode === 'online' && item.move_count > 0 ? (
                  <Link
                    to={`/replay/${item.id}`}
                    className="tta-btn tta-btn-ghost shrink-0 !px-2.5 !py-1 text-[0.65rem]"
                    aria-label={`Watch the replay against ${item.opponent}`}
                  >
                    <Icon name="play" size={11} /> Replay
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
