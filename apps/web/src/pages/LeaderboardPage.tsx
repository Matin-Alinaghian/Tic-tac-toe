import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Avatar, EmptyState, Segmented, Spinner } from '../ui/components';
import { Icon } from '../ui/icons';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';

type Period = 'all' | 'weekly' | 'monthly';

export default function LeaderboardPage() {
  const [period, setPeriod] = useState<Period>('all');
  const username = useAuth((s) => s.user?.username);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['leaderboard', period],
    queryFn: () => api.leaderboard(period),
  });

  return (
    <div>
      <PageHeader
        title="Leaderboard"
        subtitle={period === 'all' ? 'Ranked by Elo rating' : 'Points from online matches only'}
        action={
          <button type="button" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs" onClick={() => void refetch()}>
            <Icon name="refresh" size={13} /> Refresh
          </button>
        }
      />

      <div className="mb-3">
        <Segmented
          value={period}
          options={[
            { value: 'all' as const, label: 'All time' },
            { value: 'weekly' as const, label: 'This week' },
            { value: 'monthly' as const, label: 'This month' },
          ]}
          onChange={setPeriod}
          ariaLabel="Leaderboard period"
        />
      </div>

      {isLoading && (
        <div className="tta-panel grid place-items-center p-8">
          <Spinner label="Loading ranks" />
        </div>
      )}

      {isError && (
        <EmptyState
          icon="wifiOff"
          title="Cannot reach the ranks"
          body={(error as Error).message || 'Check the server connection, then try again.'}
          action={
            <button type="button" className="tta-btn tta-btn-ghost" onClick={() => void refetch()}>
              Try again
            </button>
          }
        />
      )}

      {!isLoading && !isError && data && data.length === 0 && (
        <EmptyState
          icon="trophy"
          title={period === 'all' ? 'No ranked players yet' : 'No online matches in this window'}
          body={
            period === 'all'
              ? 'Be the first name on the board. Create an account and win a ranked match.'
              : 'Weekly and monthly boards count online matches only. Play one to appear here.'
          }
          action={
            <Link to="/online" className="tta-btn tta-btn-primary">
              Enter the online arena
            </Link>
          }
        />
      )}

      {!isLoading && !isError && data && data.length > 0 && (
        <div className="tta-panel overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-[0.65rem] uppercase tracking-wider" style={{ color: 'var(--textDim)' }}>
                <th className="px-3 py-2.5 font-medium">#</th>
                <th className="px-2 py-2.5 font-medium">Player</th>
                <th className="px-2 py-2.5 text-right font-medium">
                  {period === 'all' ? 'Rating' : 'Points'}
                </th>
                <th className="hidden px-2 py-2.5 text-right font-medium sm:table-cell">W / L / D</th>
                <th className="px-3 py-2.5 text-right font-medium">Level</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row) => {
                const isMe = row.username === username;
                return (
                  <tr
                    key={row.username}
                    style={{
                      background: isMe ? 'color-mix(in srgb, var(--accent) 9%, transparent)' : undefined,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <td className="px-3 py-2.5">
                      <span
                        className="grid h-6 w-6 place-items-center rounded-md text-[0.7rem] font-semibold tabular-nums"
                        style={{
                          background:
                            row.rank === 1
                              ? 'color-mix(in srgb, var(--accent) 22%, transparent)'
                              : 'transparent',
                          color: row.rank <= 3 ? 'var(--accent)' : 'var(--textDim)',
                        }}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <Link to="/profile" className="flex items-center gap-2">
                        <Avatar name={row.display_name} size={26} />
                        <span className="min-w-0">
                          <span className="block max-w-[10rem] truncate text-[0.82rem] font-medium">
                            {row.display_name}
                          </span>
                          <span className="block text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
                            @{row.username}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold tabular-nums">
                      {period === 'all' ? row.rating : row.points}
                    </td>
                    <td className="hidden px-2 py-2.5 text-right text-xs tabular-nums sm:table-cell" style={{ color: 'var(--textDim)' }}>
                      {row.wins} / {row.losses} / {row.draws}
                    </td>
                    <td className="px-3 py-2.5 text-right text-xs tabular-nums">{row.level}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        {period === 'all'
          ? 'Rating joins the board only for permanent accounts. Guests stay unrated.'
          : 'Points = 3 per win, 1 per draw, from online matches in this window.'}
      </p>
    </div>
  );
}
