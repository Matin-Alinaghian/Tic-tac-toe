import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { PageHeader } from '../app/Shell';
import { EmptyState, LevelBar, Spinner } from '../ui/components';
import { Icon } from '../ui/icons';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';
import { useProgress, levelProgress } from '../store/progress';

export default function AchievementsPage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const localXp = useProgress((s) => s.xp);
  const localMatches = useProgress((s) => s.matches.length);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['achievements', user?.id],
    queryFn: () => api.achievements(token as string),
    enabled: Boolean(token),
  });

  const level = levelProgress(user?.xp ?? localXp);

  if (!token) {
    return (
      <div>
        <PageHeader title="Awards" subtitle="Milestones on the way up" />
        <EmptyState
          icon="medal"
          title="Awards need an account"
          body={
            localMatches > 0
              ? `You have ${localMatches} local matches. Sign in and later results count for awards.`
              : 'Create an account or continue as a guest to collect awards.'
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/signup" className="tta-btn tta-btn-primary">
                Create account
              </Link>
              <Link to="/signin" className="tta-btn tta-btn-ghost">
                Sign in
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Awards"
        subtitle={data ? `${data.unlocked_count} of ${data.total_count} unlocked` : 'Milestones on the way up'}
      />

      <div className="tta-panel mb-3 p-4">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-lg font-semibold">Level {level.level}</span>
          <span className="text-xs" style={{ color: 'var(--textDim)' }}>
            {level.current} / {level.needed} XP
          </span>
        </div>
        <div className="mt-2">
          <LevelBar value={level.pct} />
        </div>
      </div>

      {isLoading && (
        <div className="tta-panel grid place-items-center p-8">
          <Spinner label="Loading awards" />
        </div>
      )}

      {isError && (
        <EmptyState
          icon="wifiOff"
          title="Cannot load awards"
          body={(error as Error).message || 'Check the connection and retry.'}
          action={
            <button type="button" className="tta-btn tta-btn-ghost" onClick={() => void refetch()}>
              Try again
            </button>
          }
        />
      )}

      {data && (
        <div className="grid gap-2 sm:grid-cols-2">
          {data.achievements.map((item, index) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className="tta-panel flex items-start gap-3 p-3.5"
              style={
                item.unlocked
                  ? { borderColor: 'color-mix(in srgb, var(--accent) 45%, var(--border))' }
                  : { opacity: 0.72 }
              }
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                style={{
                  background: item.unlocked
                    ? 'color-mix(in srgb, var(--accent) 16%, transparent)'
                    : 'var(--panel2)',
                  color: item.unlocked ? 'var(--accent)' : 'var(--textDim)',
                }}
              >
                <Icon name={item.icon} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  {item.unlocked ? (
                    <span className="tta-chip !py-0 text-[0.6rem]" style={{ color: 'var(--win)' }}>
                      <Icon name="check" size={10} /> unlocked
                    </span>
                  ) : (
                    <span className="tta-chip !py-0 text-[0.6rem]">
                      <Icon name="lock" size={10} /> locked
                    </span>
                  )}
                </div>
                <p className="text-[0.75rem] leading-snug" style={{ color: 'var(--textDim)' }}>
                  {item.description}
                </p>
                <p className="mt-1 text-[0.65rem]" style={{ color: 'var(--accent)' }}>
                  +{item.xp_reward} XP
                  {item.unlocked_at && (
                    <span style={{ color: 'var(--textDim)' }}>
                      {' '}
                      · {new Date(item.unlocked_at).toLocaleDateString()}
                    </span>
                  )}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
