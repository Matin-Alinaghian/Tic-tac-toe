import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Avatar, EmptyState, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { api } from '../lib/api';
import { useAuth } from '../store/auth';

const BOARD_LABEL: Record<string, string> = {
  classic3: '3×3',
  classic4: '4×4',
  classic5: '5×5',
  ultimate: 'Ultimate',
  othello: 'Othello',
  connect4: 'Connect Four',
};

function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'just now';
  if (minutes === 1) return '1 minute ago';
  return `${minutes} minutes ago`;
}

export default function NotificationsPage() {
  const token = useAuth((s) => s.token);
  const push = useToasts((s) => s.push);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  const invitesQuery = useQuery({
    queryKey: ['notifications', 'invites'],
    queryFn: () => api.roomInvites(token as string),
    enabled: Boolean(token),
  });

  const requestsQuery = useQuery({
    queryKey: ['friends', 'requests'],
    queryFn: () => api.friendRequests(token as string),
    enabled: Boolean(token),
  });

  const threadsQuery = useQuery({
    queryKey: ['chat', 'threads'],
    queryFn: () => api.chatThreads(token as string),
    enabled: Boolean(token),
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      queryClient.invalidateQueries({ queryKey: ['friends'] }),
      queryClient.invalidateQueries({ queryKey: ['friend-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['chat'] }),
    ]);
  };

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try {
      await action();
      push({ title: success, tone: 'success' });
      await refresh();
    } catch (error) {
      push({
        title: 'Action failed',
        body: error instanceof Error ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setBusy(null);
    }
  };

  if (!token) {
    return (
      <div>
        <PageHeader title="Notifications" subtitle="Invites, requests and messages" />
        <EmptyState
          icon="bell"
          title="Sign in to see notifications"
          body="Invites from friends, friend requests and unread messages appear here."
          action={
            <Link to="/signin" className="tta-btn tta-btn-primary">
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  const invites = invitesQuery.data?.incoming ?? [];
  const incoming = requestsQuery.data?.incoming ?? [];
  const unreadThreads = (threadsQuery.data?.threads ?? []).filter((t) => t.unread > 0);
  const total = invites.length + incoming.length + unreadThreads.length;
  const loading = invitesQuery.isLoading || requestsQuery.isLoading || threadsQuery.isLoading;

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle={total ? `${total} waiting for you` : 'All caught up'}
        action={
          <button
            type="button"
            className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs"
            onClick={() => void refresh()}
          >
            <Icon name="refresh" size={13} /> Refresh
          </button>
        }
      />

      {loading && <Spinner label="Loading notifications" />}

      {!loading && total === 0 && (
        <EmptyState
          icon="bell"
          title="Nothing new"
          body="When a friend invites you to a room, asks to be friends, or sends a message, it shows here."
          action={
            <Link to="/friends" className="tta-btn tta-btn-ghost">
              Open friends
            </Link>
          }
        />
      )}

      {invites.length > 0 && (
        <section className="tta-panel mb-3 p-3.5">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Icon name="wifi" size={14} style={{ color: 'var(--accent)' }} /> Game invites
            <span className="tta-chip !py-0 text-[0.6rem]">{invites.length}</span>
          </h2>
          <ul className="space-y-1.5">
            {invites.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center gap-2">
                <Avatar name={invite.person.display_name} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">
                    {invite.person.display_name}
                  </span>
                  <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                    Room {invite.code} · {BOARD_LABEL[invite.board_type] ?? invite.board_type} ·{' '}
                    {ago(invite.created_at)}
                  </span>
                </span>
                <button
                  type="button"
                  className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
                  disabled={busy === `join-${invite.id}`}
                  onClick={() =>
                    void run(
                      `join-${invite.id}`,
                      async () => {
                        const room = await api.acceptRoomInvite(invite.id, token);
                        navigate(`/online?room=${room.code}`);
                      },
                      'Joining the room',
                    )
                  }
                >
                  Join
                </button>
                <button
                  type="button"
                  className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-xs"
                  disabled={busy === `no-${invite.id}`}
                  onClick={() =>
                    void run(
                      `no-${invite.id}`,
                      () => api.declineRoomInvite(invite.id, token),
                      'Invite declined',
                    )
                  }
                >
                  Decline
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {unreadThreads.length > 0 && (
        <section className="tta-panel mb-3 p-3.5">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Icon name="mail" size={14} style={{ color: 'var(--accent)' }} /> Unread messages
            <span className="tta-chip !py-0 text-[0.6rem]">{unreadThreads.length}</span>
          </h2>
          <ul className="space-y-1.5">
            {unreadThreads.map((thread) => (
              <li key={thread.person.id} className="flex items-center gap-2">
                <Avatar name={thread.person.display_name} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">
                    {thread.person.display_name}
                  </span>
                  <span className="block truncate text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                    {thread.last_body}
                  </span>
                </span>
                <span className="tta-chip !py-0 text-[0.6rem]">{thread.unread} new</span>
                <Link
                  to={`/messages/${thread.person.username}`}
                  className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {incoming.length > 0 && (
        <section className="tta-panel mb-3 p-3.5">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Icon name="users" size={14} style={{ color: 'var(--accent)' }} /> Friend requests
            <span className="tta-chip !py-0 text-[0.6rem]">{incoming.length}</span>
          </h2>
          <ul className="space-y-1.5">
            {incoming.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                <Avatar name={item.person.display_name} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">
                    {item.person.display_name}
                  </span>
                  <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                    @{item.person.username} · {item.person.rating} · Lv {item.person.level}
                  </span>
                </span>
                <button
                  type="button"
                  className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
                  disabled={busy === `fr-${item.id}`}
                  onClick={() =>
                    void run(`fr-${item.id}`, () => api.acceptFriendRequest(item.id, token), 'Friend added')
                  }
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-xs"
                  disabled={busy === `fr-${item.id}`}
                  onClick={() =>
                    void run(
                      `fr-${item.id}`,
                      () => api.declineFriendRequest(item.id, token),
                      'Request declined',
                    )
                  }
                >
                  Decline
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-3 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        Game invites last 10 minutes, or until the room is full or closed. Friends can invite you
        while their room waits for a rival.
      </p>
    </div>
  );
}
