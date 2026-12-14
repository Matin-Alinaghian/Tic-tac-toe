import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../app/Shell';
import { Avatar, EmptyState, Spinner, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { api, type ChatHistory } from '../lib/api';
import { subscribeSocial } from '../lib/social';
import { ReportDialog } from '../ui/ReportDialog';
import { useAuth } from '../store/auth';
import { useReducedMotion } from '../store/settings';

function stamp(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const sameDay =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { day: '2-digit', month: 'short' });
}

export default function MessagesPage() {
  const { username } = useParams<{ username?: string }>();
  const token = useAuth((s) => s.token);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const push = useToasts((s) => s.push);
  const reduced = useReducedMotion();

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  // Keep the view still unless the reader is at the end or just sent something.
  const stickToBottom = useRef(true);

  const threadsQuery = useQuery({
    queryKey: ['chat', 'threads'],
    queryFn: () => api.chatThreads(token as string),
    enabled: Boolean(token),
    refetchInterval: 10_000,
  });

  const threadQuery = useQuery({
    queryKey: ['chat', 'thread', username],
    queryFn: () => api.chatHistory(username as string, token as string),
    enabled: Boolean(token) && Boolean(username),
    // Events arrive over the socket; this slow refresh is only a backstop.
    refetchInterval: 20_000,
  });

  // A reply is added to the open thread straight away, so the page never
  // reloads under the reader.
  useEffect(
    () =>
      subscribeSocial((event) => {
        if (event.type !== 'message' || !username || !token) return;
        if (event.message.from.username !== username) return;
        queryClient.setQueryData<ChatHistory>(['chat', 'thread', username], (old) => {
          if (!old || old.messages.some((item) => item.id === event.message.id)) return old;
          return {
            ...old,
            messages: [
              ...old.messages,
              {
                id: event.message.id,
                body: event.message.body,
                from_me: false,
                created_at: event.message.created_at,
                read_at: null,
              },
            ],
          };
        });
        void api
          .markChatRead(username, token)
          .then(() => queryClient.invalidateQueries({ queryKey: ['chat', 'threads'] }))
          .catch(() => undefined);
      }),
    [queryClient, username, token],
  );

  useEffect(() => {
    stickToBottom.current = true;
  }, [username]);

  // Opening a thread clears its unread count.
  useEffect(() => {
    if (!username || !token || !threadQuery.data) return;
    const hasUnread = threadQuery.data.messages.some((m) => !m.from_me && !m.read_at);
    if (!hasUnread) return;
    void api
      .markChatRead(username, token)
      .then(() => queryClient.invalidateQueries({ queryKey: ['friend-summary'] }))
      .catch(() => undefined);
  }, [threadQuery.data, username, token, queryClient]);

  useEffect(() => {
    if (!stickToBottom.current) return;
    bottomRef.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' });
  }, [threadQuery.data?.messages.length, reduced]);

  if (!token) {
    return (
      <div>
        <PageHeader title="Messages" subtitle="Talk to your friends" />
        <EmptyState
          icon="mail"
          title="Messages need an account"
          body="Sign in, add a friend, then talk between matches."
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

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !username) return;
    setSending(true);
    try {
      const sent = await api.sendMessage(username, body, token);
      setDraft('');
      stickToBottom.current = true;
      // Show our own message at once instead of reloading the thread.
      queryClient.setQueryData<ChatHistory>(['chat', 'thread', username], (old) =>
        old ? { ...old, messages: [...old.messages, sent] } : old,
      );
      void queryClient.invalidateQueries({ queryKey: ['chat', 'threads'] });
      void queryClient.invalidateQueries({ queryKey: ['friend-summary'] });
    } catch (error) {
      push({
        title: 'Message not sent',
        body: error instanceof Error ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setSending(false);
    }
  };

  const threads = threadsQuery.data?.threads ?? [];
  const thread = threadQuery.data;

  return (
    <div>
      <PageHeader
        title="Messages"
        subtitle={thread ? thread.person.display_name : 'Direct messages with friends'}
        action={
          <Link to="/friends" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
            <Icon name="users" size={13} /> Friends
          </Link>
        }
      />

      <div className="grid gap-3 md:grid-cols-[240px_minmax(0,1fr)]">
        <aside className={username ? 'hidden md:block' : ''}>
          <div className="tta-panel overflow-hidden">
            {threadsQuery.isLoading && (
              <div className="p-4">
                <Spinner label="Loading chats" />
              </div>
            )}
            {threadsQuery.isError && (
              <p className="p-4 text-xs" style={{ color: 'var(--accent2)' }}>
                {(threadsQuery.error as Error).message}
              </p>
            )}
            {threadsQuery.data && threads.length === 0 && (
              <p className="p-4 text-xs" style={{ color: 'var(--textDim)' }}>
                No conversations yet. Add a friend to start one.
              </p>
            )}
            <ul>
              {threads.map((item) => {
                const active = item.person.username === username;
                return (
                  <li key={item.person.id} style={{ borderTop: '1px solid var(--border)' }}>
                    <Link
                      to={`/messages/${item.person.username}`}
                      className="flex items-center gap-2 px-3 py-2.5"
                      style={{
                        background: active ? 'color-mix(in srgb, var(--accent) 10%, transparent)' : undefined,
                      }}
                    >
                      <span className="relative shrink-0">
                        <Avatar name={item.person.display_name} size={30} />
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border"
                          style={{
                            background: item.person.online ? 'var(--win)' : 'var(--border)',
                            borderColor: 'var(--bg)',
                          }}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-semibold">{item.person.display_name}</span>
                          <span className="shrink-0 text-[0.6rem]" style={{ color: 'var(--textDim)' }}>
                            {stamp(item.last_at)}
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-1">
                          <span className="truncate text-[0.68rem]" style={{ color: 'var(--textDim)' }}>
                            {item.last_body}
                          </span>
                          {item.unread > 0 && (
                            <span
                              className="grid h-4 min-w-4 shrink-0 place-items-center rounded-full px-1 text-[0.55rem] font-bold"
                              style={{ background: 'var(--accent2)', color: '#fff' }}
                            >
                              {item.unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        <section className={username ? '' : 'hidden md:block'}>
          {!username && (
            <div className="tta-panel grid min-h-[18rem] place-items-center p-6 text-center">
              <div>
                <span
                  className="mx-auto mb-2 grid h-11 w-11 place-items-center rounded-full"
                  style={{ background: 'color-mix(in srgb, var(--accent) 12%, transparent)', color: 'var(--accent)' }}
                >
                  <Icon name="mail" size={19} />
                </span>
                <p className="text-sm font-semibold">Pick a conversation</p>
                <p className="mt-1 text-xs" style={{ color: 'var(--textDim)' }}>
                  Choose a friend on the left, or add one first.
                </p>
              </div>
            </div>
          )}

          {username && threadQuery.isLoading && (
            <div className="tta-panel grid min-h-[18rem] place-items-center p-6">
              <Spinner label="Loading messages" />
            </div>
          )}

          {username && threadQuery.isError && (
            <EmptyState
              icon="lock"
              title="This chat is closed"
              body={(threadQuery.error as Error).message}
              action={
                <button type="button" className="tta-btn tta-btn-ghost" onClick={() => navigate('/friends')}>
                  Back to friends
                </button>
              }
            />
          )}

          {username && thread && (
            <div className="tta-panel flex min-h-[22rem] flex-col">
              <div
                className="flex items-center gap-2 border-b px-3 py-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <Link to="/messages" className="rounded p-1 md:hidden" aria-label="Back to conversations">
                  <Icon name="arrowLeft" size={16} />
                </Link>
                <Avatar name={thread.person.display_name} size={30} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{thread.person.display_name}</p>
                  <p className="text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
                    {thread.person.online ? 'Online' : 'Offline'} · {thread.person.rating} · Lv{' '}
                    {thread.person.level}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Report ${thread.person.display_name}`}
                  title="Report this player"
                  className="ml-auto rounded-lg p-1.5"
                  style={{ color: 'var(--textDim)' }}
                  onClick={() => setReportOpen(true)}
                >
                  <Icon name="flag" size={14} />
                </button>
              </div>

              <div
                ref={listRef}
                className="flex-1 space-y-2 overflow-y-auto px-3 py-3"
                style={{ maxHeight: '52vh' }}
                onScroll={(event) => {
                  const el = event.currentTarget;
                  stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
                }}
              >
                {thread.messages.length === 0 && (
                  <p className="py-8 text-center text-xs" style={{ color: 'var(--textDim)' }}>
                    No messages yet. Say hello.
                  </p>
                )}
                {thread.messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${message.from_me ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className="max-w-[85%] rounded-2xl px-3 py-2"
                      style={
                        message.from_me
                          ? {
                              background: 'color-mix(in srgb, var(--accent) 18%, transparent)',
                              border: '1px solid color-mix(in srgb, var(--accent) 35%, transparent)',
                            }
                          : { background: 'var(--panel2)', border: '1px solid var(--border)' }
                      }
                    >
                      <p className="whitespace-pre-wrap break-words text-[0.82rem] leading-snug">
                        {message.body}
                      </p>
                      <p
                        className="mt-0.5 text-right text-[0.58rem]"
                        style={{ color: 'var(--textDim)' }}
                        title={new Date(message.created_at).toLocaleString()}
                      >
                        {stamp(message.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>

              <form
                onSubmit={send}
                className="flex items-center gap-2 border-t px-3 py-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <input
                  className="tta-input !py-2 text-sm"
                  placeholder="Write a message"
                  value={draft}
                  maxLength={500}
                  onChange={(event) => setDraft(event.target.value)}
                  aria-label="Message"
                />
                <button
                  type="submit"
                  className="tta-btn tta-btn-primary shrink-0 !px-3 !py-2"
                  disabled={sending || !draft.trim()}
                  aria-label="Send message"
                >
                  <Icon name="arrowRight" size={15} />
                </button>
              </form>
            </div>
          )}
        </section>
      </div>

      {thread && (
        <ReportDialog
          open={reportOpen}
          username={thread.person.username}
          displayName={thread.person.display_name}
          token={token}
          onClose={() => setReportOpen(false)}
        />
      )}

      <p className="mt-3 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
        Only friends can message you. Blocking someone closes the chat both ways. New messages
        arrive live; a slow refresh runs as a backstop. The flag reports a player to the
        moderation team; that player is not told.
      </p>
    </div>
  );
}
