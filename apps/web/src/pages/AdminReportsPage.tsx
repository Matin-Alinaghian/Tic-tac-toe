import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { EmptyState, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { ApiError, api, type ReportStatus } from '../lib/api';
import { useAuth } from '../store/auth';

const STATES: Array<{ value: string; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'actioned', label: 'Actioned' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: 'all', label: 'All' },
];

const REASON_LABEL: Record<string, string> = {
  harassment: 'Harassment',
  cheating: 'Cheating',
  spam: 'Spam',
  offensive_name: 'Offensive name',
  other: 'Other',
};

const STATUS_COLOR: Record<string, string> = {
  open: 'var(--accent)',
  reviewed: 'var(--textDim)',
  actioned: 'var(--win)',
  dismissed: 'var(--accent2)',
};

export default function AdminReportsPage() {
  const token = useAuth((s) => s.token);
  const user = useAuth((s) => s.user);
  const push = useToasts((s) => s.push);
  const queryClient = useQueryClient();
  const [state, setState] = useState('open');
  const [busy, setBusy] = useState<number | null>(null);

  const isAdmin = Boolean(user?.is_admin);

  const reportsQuery = useQuery({
    queryKey: ['moderation', state],
    queryFn: () => api.moderationReports(state, token as string),
    enabled: Boolean(token && isAdmin),
  });

  if (!isAdmin) {
    return (
      <div>
        <PageHeader title="Moderation" subtitle="Player reports" />
        <div className="tta-panel grid place-items-center p-8 text-center">
          <div>
            <Icon name="lock" size={22} style={{ color: 'var(--textDim)' }} />
            <p className="mt-2 font-display text-sm font-semibold">Admins only</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
              This page reviews player reports. Your account is not on the admin list.
            </p>
            <Link to="/home" className="tta-btn tta-btn-ghost mt-3 !py-1.5 text-xs">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const setStatus = async (id: number, status: ReportStatus) => {
    setBusy(id);
    try {
      await api.reviewReport(id, status, token as string);
      push({ title: 'Report updated', body: `Marked as ${status}.`, tone: 'success' });
      await queryClient.invalidateQueries({ queryKey: ['moderation'] });
    } catch (error) {
      push({
        title: 'Could not update the report',
        body: error instanceof ApiError ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  const setBan = async (id: number, banned: boolean) => {
    setBusy(id);
    try {
      if (banned) {
        await api.banReportTarget(id, token as string);
      } else {
        await api.unbanReportTarget(id, token as string);
      }
      push({
        title: banned ? 'Player banned' : 'Ban lifted',
        body: banned
          ? 'The account can no longer sign in or open a socket.'
          : 'The account can sign in again.',
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['moderation'] });
    } catch (error) {
      push({
        title: 'Could not change the ban',
        body: error instanceof ApiError ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <PageHeader title="Moderation" subtitle="Player reports, newest first" />

      <div className="mb-3 flex flex-wrap gap-1.5">
        {STATES.map((item) => {
          const active = state === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setState(item.value)}
              className="tta-btn !px-3 !py-1 text-xs"
              style={{
                background: active ? 'var(--accent)' : 'var(--panel2)',
                color: active ? '#08111c' : 'var(--text)',
              }}
              aria-pressed={active}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {reportsQuery.isLoading && (
        <div className="tta-panel grid place-items-center p-6">
          <Spinner label="Loading reports" />
        </div>
      )}

      {reportsQuery.isError && (
        <EmptyState
          icon="wifiOff"
          title="Reports unavailable"
          body="The server did not answer. Try the filter again."
        />
      )}

      {reportsQuery.data && reportsQuery.data.length === 0 && (
        <EmptyState
          icon="flag"
          title="Nothing here"
          body={state === 'open' ? 'No open reports. The queue is clear.' : 'No reports have this state.'}
        />
      )}

      {reportsQuery.data && reportsQuery.data.length > 0 && (
        <ul className="space-y-2">
          {reportsQuery.data.map((report) => (
            <li key={report.id} className="tta-panel p-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold">
                  {REASON_LABEL[report.reason] ?? report.reason}
                </span>
                <span
                  className="tta-chip text-[0.62rem]"
                  style={{ color: STATUS_COLOR[report.status] ?? 'var(--textDim)' }}
                >
                  {report.status}
                </span>
                {report.target_banned && (
                  <span className="tta-chip text-[0.62rem]" style={{ color: 'var(--accent2)' }}>
                    <Icon name="lock" size={10} /> banned
                  </span>
                )}
                <span className="ml-auto text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                  #{report.id} · {new Date(report.created_at).toLocaleString()}
                </span>
              </div>

              <p className="mt-1.5 text-xs">
                <span style={{ color: 'var(--textDim)' }}>Reported: </span>
                <span className="font-medium">{report.target.display_name}</span>
                <span style={{ color: 'var(--textDim)' }}> by {report.reporter.display_name}</span>
              </p>

              {report.details && (
                <p className="mt-1 rounded-lg px-2.5 py-1.5 text-[0.7rem] leading-relaxed" style={{ background: 'var(--panel2)' }}>
                  {report.details}
                </p>
              )}

              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-[0.65rem]"
                  disabled={busy === report.id}
                  style={{ color: report.target_banned ? 'var(--win)' : 'var(--accent2)' }}
                  onClick={() => void setBan(report.id, !report.target_banned)}
                >
                  <Icon name={report.target_banned ? 'check' : 'lock'} size={10} />
                  {report.target_banned ? 'Unban player' : 'Ban player'}
                </button>
                {(['reviewed', 'actioned', 'dismissed', 'open'] as ReportStatus[])
                  .filter((value) => value !== report.status)
                  .map((value) => (
                    <button
                      key={value}
                      type="button"
                      className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-[0.65rem]"
                      disabled={busy === report.id}
                      onClick={() => void setStatus(report.id, value)}
                    >
                      {busy === report.id ? 'Saving…' : value === 'open' ? 'Reopen' : `Mark ${value}`}
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
