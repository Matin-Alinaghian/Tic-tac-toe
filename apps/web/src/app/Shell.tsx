import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Logo, Wordmark, Avatar, useToasts } from '../ui/components';
import { Icon } from '../ui/icons';
import { useAuth } from '../store/auth';
import { api } from '../lib/api';
import { audio } from '../lib/audio';
import { ensureSocial, stopSocial, subscribeSocial } from '../lib/social';
import { levelFromXp } from '../store/progress';
import { useSettings } from '../store/settings';

const DESKTOP_NAV = [
  { to: '/home', label: 'Home', icon: 'home' },
  { to: '/games', label: 'Play', icon: 'play' },
  { to: '/online', label: 'Online', icon: 'wifi' },
  { to: '/tournament', label: 'Cups', icon: 'trophy' },
  { to: '/friends', label: 'Friends', icon: 'users' },
  { to: '/leaderboard', label: 'Ranks', icon: 'trophy' },
  { to: '/achievements', label: 'Awards', icon: 'medal' },
];

const MOBILE_NAV = [
  { to: '/home', label: 'Home', icon: 'home' },
  { to: '/games', label: 'Play', icon: 'play' },
  { to: '/online', label: 'Online', icon: 'wifi' },
  { to: '/friends', label: 'Friends', icon: 'users' },
  { to: '/profile', label: 'You', icon: 'user' },
];

export function Shell() {
  const user = useAuth((s) => s.user);
  const token = useAuth((s) => s.token);
  const navigate = useNavigate();
  const location = useLocation();
  const pathname = location.pathname;
  const queryClient = useQueryClient();
  const push = useToasts((s) => s.push);
  const name = user?.display_name ?? 'Guest player';
  const level = levelFromXp(user?.xp ?? 0);
  const soundEnabled = useSettings((s) => s.soundEnabled);
  const musicEnabled = useSettings((s) => s.musicEnabled);
  const setSetting = useSettings((s) => s.set);
  const audioOn = soundEnabled || musicEnabled;

  useEffect(() => {
    if (token) ensureSocial(token);
    else stopSocial();
  }, [token]);

  useEffect(
    () =>
      subscribeSocial((event) => {
        if (event.type === 'message') {
          // No banner while that chat is open: the message is already on screen.
          const openChat = `/messages/${encodeURIComponent(event.message.from.username)}`;
          const reading = pathname.replace(/\/$/, '') === openChat;
          if (!reading) {
            push({
              title: `New message from ${event.message.from.display_name}`,
              body: event.message.body.slice(0, 90),
              tone: 'info',
            });
            audio.play('notify');
          }
        } else if (event.type === 'friend_request') {
          push({
            title: 'New friend request',
            body: `${event.request.person.display_name} wants to be friends.`,
            tone: 'info',
          });
          audio.play('notify');
          void queryClient.invalidateQueries({ queryKey: ['friends'] });
        } else if (event.type === 'room_invite') {
          push({
            title: `Game invite from ${event.invite.from.display_name}`,
            body: `Room ${event.invite.code} is waiting for a rival.`,
            tone: 'info',
          });
          audio.play('notify');
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        } else {
          return;
        }
        void queryClient.invalidateQueries({ queryKey: ['friend-summary'] });
        void queryClient.invalidateQueries({ queryKey: ['chat'] });
      }),
    [push, queryClient, pathname],
  );

  const summary = useQuery({
    queryKey: ['friend-summary', user?.id],
    queryFn: () => api.friendSummary(token as string),
    enabled: Boolean(token),
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  });
  const incoming = summary.data?.incoming ?? 0;
  const unread = summary.data?.unread ?? 0;
  const invites = summary.data?.invites ?? 0;
  const alerts = incoming + invites;

  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-xl"
        style={{ borderColor: 'var(--border)', background: 'color-mix(in srgb, var(--bg) 78%, transparent)' }}
      >
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4">
          <NavLink to="/home" className="flex items-center gap-2" aria-label="TicTac Arena home">
            <Logo size={28} />
            <span className="hidden sm:inline">
              <Wordmark />
            </span>
          </NavLink>

          <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Main">
            {DESKTOP_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className="relative flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[0.8rem] font-medium transition-colors"
                style={({ isActive }) => ({
                  color: isActive ? 'var(--bg)' : 'var(--textDim)',
                  background: isActive ? 'var(--accent)' : 'transparent',
                })}
              >
                {item.label}
                {item.to === '/friends' && incoming > 0 && (
                  <span
                    className="grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.58rem] font-bold"
                    style={{ background: 'var(--accent2)', color: '#fff' }}
                    aria-label={`${incoming} friend requests`}
                  >
                    {incoming}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            {token && (
              <NavLink
                to="/messages"
                aria-label={unread > 0 ? `Messages, ${unread} unread` : 'Messages'}
                className="relative rounded-full p-2 transition-colors hover:bg-white/10"
                style={({ isActive }) => ({ color: isActive ? 'var(--accent)' : 'var(--textDim)' })}
              >
                <Icon name="mail" size={18} />
                {unread > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.55rem] font-bold"
                    style={{ background: 'var(--accent2)', color: '#fff' }}
                  >
                    {unread}
                  </span>
                )}
              </NavLink>
            )}
            {token && (
              <NavLink
                to="/notifications"
                aria-label={alerts > 0 ? `Notifications, ${alerts} unread` : 'Notifications'}
                className="relative rounded-full p-2 transition-colors hover:bg-white/10"
                style={({ isActive }) => ({ color: isActive ? 'var(--accent)' : 'var(--textDim)' })}
              >
                <Icon name="bell" size={18} />
                {alerts > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[0.55rem] font-bold"
                    style={{ background: 'var(--accent2)', color: '#fff' }}
                  >
                    {alerts}
                  </span>
                )}
              </NavLink>
            )}
            <button
              type="button"
              onClick={() => {
                const next = !audioOn;
                setSetting('soundEnabled', next);
                setSetting('musicEnabled', next);
                if (next) {
                  audio.unlock();
                  audio.play('click');
                }
              }}
              aria-label={audioOn ? 'Mute all sound' : 'Turn sound on'}
              aria-pressed={!audioOn}
              title={audioOn ? 'Mute all sound' : 'Turn sound on'}
              className="rounded-full p-2 transition-colors hover:bg-white/10"
              style={{ color: audioOn ? 'var(--textDim)' : 'var(--accent2)' }}
            >
              <Icon name={audioOn ? 'sound' : 'mute'} size={18} />
            </button>
            <NavLink
              to="/settings"
              aria-label="Settings"
              className="rounded-full p-2 transition-colors hover:bg-white/10"
              style={({ isActive }) => ({ color: isActive ? 'var(--accent)' : 'var(--textDim)' })}
            >
              <Icon name="settings" size={18} />
            </NavLink>

            {user ? (
              <button
                type="button"
                onClick={() => navigate('/profile')}
                className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition-colors hover:bg-white/5"
                aria-label={`Open profile of ${name}`}
              >
                <Avatar name={name} size={28} />
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block max-w-[9rem] truncate text-[0.8rem] font-semibold">{name}</span>
                  <span className="block text-[0.65rem]" style={{ color: 'var(--textDim)' }}>
                    Lv {level}
                    {user.is_guest ? ' · guest' : ''}
                  </span>
                </span>
              </button>
            ) : (
              <NavLink to="/signin" className="tta-btn tta-btn-ghost !px-3 !py-1.5 text-xs">
                Sign in
              </NavLink>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-24 pt-5 sm:pb-10">
        <Outlet />
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-xl md:hidden"
        style={{ borderColor: 'var(--border)', background: 'color-mix(in srgb, var(--bg) 88%, transparent)' }}
        aria-label="Main"
      >
        <div className="mx-auto flex max-w-md items-stretch justify-around px-2 pb-[env(safe-area-inset-bottom)]">
          {MOBILE_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className="relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[0.62rem] font-medium"
              style={({ isActive }) => ({ color: isActive ? 'var(--accent)' : 'var(--textDim)' })}
            >
              <Icon name={item.icon} size={19} />
              {item.label}
              {item.to === '/friends' && incoming > 0 && (
                <span
                  className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full"
                  style={{ background: 'var(--accent2)' }}
                  aria-hidden
                />
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-[1.7rem]">{title}</h1>
        {subtitle && (
          <p className="mt-0.5 text-sm" style={{ color: 'var(--textDim)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
