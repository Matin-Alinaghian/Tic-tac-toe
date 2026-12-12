import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Avatar, EmptyState, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { api, type Person } from '../lib/api';
import { useAuth } from '../store/auth';

export default function FriendsPage() {
  const token = useAuth((s) => s.token);
  const push = useToasts((s) => s.push);
  const queryClient = useQueryClient();

  const [term, setTerm] = useState('');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(term.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [term]);

  const friendsQuery = useQuery({
    queryKey: ['friends', 'list'],
    queryFn: () => api.friends(token as string),
    enabled: Boolean(token),
  });

  const requestsQuery = useQuery({
    queryKey: ['friends', 'requests'],
    queryFn: () => api.friendRequests(token as string),
    enabled: Boolean(token),
  });

  const searchQuery = useQuery({
    queryKey: ['friends', 'search', query],
    queryFn: () => api.searchPeople(query, token as string),
    enabled: Boolean(token) && query.length >= 2,
  });

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['friends'] }),
      queryClient.invalidateQueries({ queryKey: ['friend-summary'] }),
    ]);
  }, [queryClient]);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, success: string) => {
      setBusyId(key);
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
        setBusyId(null);
      }
    },
    [push, refresh],
  );

  if (!token) {
    return (
      <div>
        <PageHeader title="Friends" subtitle="Find players and challenge them" />
        <EmptyState
          icon="users"
          title="Friends need an account"
          body="Create an account or continue as a guest. Guests can not appear in search, so make it permanent to be found."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/signin" className="tta-btn tta-btn-primary">
                Sign in
              </Link>
              <Link to="/signup" className="tta-btn tta-btn-ghost">
                Create account
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const incoming = requestsQuery.data?.incoming ?? [];
  const outgoing = requestsQuery.data?.outgoing ?? [];
  const people = searchQuery.data?.people ?? [];
  const friends = friendsQuery.data?.people ?? [];
  const incomingByUsername = new Map(incoming.map((item) => [item.person.username, item.id]));

  return (
    <div>
      <PageHeader
        title="Friends"
        subtitle={friends.length ? `${friends.length} friend${friends.length > 1 ? 's' : ''}` : 'Find players and challenge them'}
        action={
          <Link to="/online" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="wifi" size={13} /> Online arena
          </Link>
        }
      />

      <section className="tta-panel mb-3 p-4">
        <label htmlFor="friend-search" className="mb-1.5 block text-sm font-medium">
          Find a player
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--textDim)' }}>
            <Icon name="users" size={15} />
          </span>
          <input
            id="friend-search"
            className="tta-input pl-9"
            placeholder="Search by username"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            autoComplete="off"
          />
        </div>

        {query.length >= 2 && (
          <div className="mt-2.5">
            {searchQuery.isLoading && <Spinner label="Searching" />}
            {searchQuery.isError && (
              <p className="text-xs" style={{ color: 'var(--accent2)' }}>
                {(searchQuery.error as Error).message}
              </p>
            )}
            {searchQuery.data && people.length === 0 && !searchQuery.isLoading && (
              <p className="text-xs" style={{ color: 'var(--textDim)' }}>
                No player matches “{query}”. Only permanent accounts appear here.
              </p>
            )}
            <ul className="space-y-1">
              {people.map((person) => {
                const requestId = incomingByUsername.get(person.username);
                return (
                  <li
                    key={person.id}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5"
                    style={{ background: 'color-mix(in srgb, var(--panel2) 60%, transparent)' }}
                  >
                    <PersonAvatar person={person} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{person.display_name}</span>
                      <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                        @{person.username} · {person.rating} · Lv {person.level}
                      </span>
                    </span>
                    {person.relationship === 'none' && (
                      <button
                        type="button"
                        className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
                        disabled={busyId === person.username}
                        onClick={() =>
                          void run(person.username, () => api.sendFriendRequest(person.username, token), 'Request sent')
                        }
                      >
                        Add
                      </button>
                    )}
                    {person.relationship === 'pending_in' && requestId && (
                      <button
                        type="button"
                        className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
                        disabled={busyId === person.username}
                        onClick={() =>
                          void run(person.username, () => api.acceptFriendRequest(requestId, token), 'Friend added')
                        }
                      >
                        Accept
                      </button>
                    )}
                    {person.relationship === 'pending_out' && (
                      <span className="tta-chip text-[0.62rem]">Sent</span>
                    )}
                    {person.relationship === 'friend' && (
                      <span className="tta-chip text-[0.62rem]" style={{ color: 'var(--win)' }}>
                        <Icon name="check" size={10} /> Friend
                      </span>
                    )}
                    {person.relationship === 'blocked' && (
                      <button
                        type="button"
                        className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-xs"
                        disabled={busyId === person.username}
                        onClick={() =>
                          void run(person.username, () => api.unblockUser(person.username, token), 'Unblocked')
                        }
                      >
                        Unblock
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {incoming.length > 0 && (
        <section className="tta-panel mb-3 p-3.5">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Icon name="mail" size={14} style={{ color: 'var(--accent)' }} /> Requests for you
            <span className="tta-chip !py-0 text-[0.6rem]">{incoming.length}</span>
          </h2>
          <ul className="space-y-1.5">
            {incoming.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                <PersonAvatar person={item.person} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">{item.person.display_name}</span>
                  <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                    @{item.person.username} · {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </span>
                <button
                  type="button"
                  className="tta-btn tta-btn-primary !px-2.5 !py-1 text-xs"
                  disabled={busyId === `in-${item.id}`}
                  onClick={() => void run(`in-${item.id}`, () => api.acceptFriendRequest(item.id, token), 'Friend added')}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-xs"
                  disabled={busyId === `in-${item.id}`}
                  onClick={() => void run(`in-${item.id}`, () => api.declineFriendRequest(item.id, token), 'Request declined')}
                >
                  Decline
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="tta-panel mb-3 p-3.5">
        <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <Icon name="users" size={14} style={{ color: 'var(--accent)' }} /> Your friends
        </h2>
        {friendsQuery.isLoading && <Spinner label="Loading friends" />}
        {friendsQuery.isError && (
          <p className="text-xs" style={{ color: 'var(--accent2)' }}>
            {(friendsQuery.error as Error).message}
          </p>
        )}
        {friendsQuery.data && friends.length === 0 && (
          <p className="text-xs" style={{ color: 'var(--textDim)' }}>
            No friends yet. Search above, or{' '}
            <Link to="/online" className="tta-link">
              meet someone in the arena
            </Link>
            .
          </p>
        )}
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {friends.map((person) => (
            <li key={person.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5" style={{ background: 'color-mix(in srgb, var(--panel2) 55%, transparent)' }}>
              <PersonAvatar person={person} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{person.display_name}</span>
                <span className="flex items-center gap-1 text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={{ background: person.online ? 'var(--win)' : 'var(--textDim)' }}
                  />
                  {person.online ? 'Online' : 'Offline'} · {person.rating}
                </span>
              </span>
              <Link
                to={`/messages/${person.username}`}
                aria-label={`Message ${person.display_name}`}
                className="rounded-lg p-1.5"
                style={{ color: 'var(--accent)' }}
              >
                <Icon name="mail" size={13} />
              </Link>
              <Link
                to="/online"
                aria-label={`Play with ${person.display_name}`}
                className="rounded-lg p-1.5"
                style={{ color: 'var(--accent)' }}
              >
                <Icon name="play" size={13} />
              </Link>
              <button
                type="button"
                aria-label={`Remove ${person.display_name}`}
                className="rounded-lg p-1.5"
                style={{ color: 'var(--textDim)' }}
                disabled={busyId === `rm-${person.username}`}
                onClick={() => {
                  if (window.confirm(`Remove ${person.display_name} from your friends?`)) {
                    void run(`rm-${person.username}`, () => api.removeFriend(person.username, token), 'Friend removed');
                  }
                }}
              >
                <Icon name="close" size={13} />
              </button>
              <button
                type="button"
                aria-label={`Block ${person.display_name}`}
                className="rounded-lg p-1.5"
                style={{ color: 'var(--textDim)' }}
                disabled={busyId === `bl-${person.username}`}
                onClick={() => {
                  if (
                    window.confirm(
                      `Block ${person.display_name}? This removes the friendship and stops new requests.`,
                    )
                  ) {
                    void run(`bl-${person.username}`, () => api.blockUser(person.username, token), 'Player blocked');
                  }
                }}
              >
                <Icon name="lock" size={13} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {outgoing.length > 0 && (
        <section className="tta-panel p-3.5">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Icon name="clock" size={14} style={{ color: 'var(--textDim)' }} /> Waiting for an answer
          </h2>
          <ul className="space-y-1.5">
            {outgoing.map((item) => (
              <li key={item.id} className="flex items-center gap-2">
                <PersonAvatar person={item.person} />
                <span className="min-w-0 flex-1 truncate text-xs">
                  {item.person.display_name}{' '}
                  <span style={{ color: 'var(--textDim)' }}>@{item.person.username}</span>
                </span>
                <button
                  type="button"
                  className="tta-btn tta-btn-ghost !px-2.5 !py-1 text-xs"
                  disabled={busyId === `out-${item.id}`}
                  onClick={() => void run(`out-${item.id}`, () => api.cancelFriendRequest(item.id, token), 'Request cancelled')}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="mt-3 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        Blocks remove the friendship and stop new requests. Guests are not listed in search.
      </p>
    </div>
  );
}

function PersonAvatar({ person }: { person: Person }) {
  return (
    <span className="relative shrink-0">
      <Avatar name={person.display_name} size={28} />
      <span
        className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border"
        style={{
          background: person.online ? 'var(--win)' : 'var(--border)',
          borderColor: 'var(--bg)',
        }}
      />
    </span>
  );
}
