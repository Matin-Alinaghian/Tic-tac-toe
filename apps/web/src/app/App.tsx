import { lazy, Suspense, useEffect, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Shell } from './Shell';
import { AudioSync, ThemeSync } from './sync';
import { Spinner, Toaster } from '../ui/components';
import { useAuth } from '../store/auth';
import { useReducedMotion } from '../store/settings';
import Landing from '../pages/Landing';

// Each page loads on demand, so the first visit only pays for the shell, the
// engine and the page it opens. `Landing` stays eager because it is the entry
// point for signed-out visitors.
const SignIn = lazy(() => import('../pages/SignIn'));
const SignUp = lazy(() => import('../pages/SignUp'));
const Home = lazy(() => import('../pages/Home'));
const GamesPage = lazy(() => import('../pages/GamesPage'));
const ManageGamesPage = lazy(() => import('../pages/ManageGamesPage'));
const GameDetailPage = lazy(() => import('../pages/GameDetailPage'));
const LudoPage = lazy(() => import('../pages/LudoPage'));
const GamePage = lazy(() => import('../pages/GamePage'));
const OnlinePage = lazy(() => import('../pages/OnlinePage'));
const TournamentPage = lazy(() => import('../pages/TournamentPage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const LeaderboardPage = lazy(() => import('../pages/LeaderboardPage'));
const AchievementsPage = lazy(() => import('../pages/AchievementsPage'));
const FriendsPage = lazy(() => import('../pages/FriendsPage'));
const MessagesPage = lazy(() => import('../pages/MessagesPage'));
const DailyPage = lazy(() => import('../pages/DailyPage'));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage'));
const StorePage = lazy(() => import('../pages/StorePage'));
const ReplayPage = lazy(() => import('../pages/ReplayPage'));
const AdminReportsPage = lazy(() => import('../pages/AdminReportsPage'));
const NotFound = lazy(() => import('../pages/NotFound'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

function PageFallback() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <Spinner label="Loading" />
    </div>
  );
}

function MotionFrame({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const reduced = useReducedMotion();
  // The old page leaves at once; a page that kept receiving socket messages
  // could hold the exit open and leave the next page unrendered.
  return (
    <motion.div
      key={location.pathname}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
    </motion.div>
  );
}

function SessionBootstrap() {
  const token = useAuth((s) => s.token);
  const refresh = useAuth((s) => s.refresh);
  // The renew call sets a new token, so this must run once per page load.
  const done = useRef(false);
  useEffect(() => {
    if (!token || done.current) return;
    done.current = true;
    void refresh();
  }, [token, refresh]);
  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeSync />
        <AudioSync />
        <SessionBootstrap />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route element={<Shell />}>
            <Route path="/home" element={<MotionFrame><Home /></MotionFrame>} />
            <Route path="/games" element={<MotionFrame><GamesPage /></MotionFrame>} />
            <Route path="/games/manage" element={<MotionFrame><ManageGamesPage /></MotionFrame>} />
            <Route path="/games/:id" element={<MotionFrame><GameDetailPage /></MotionFrame>} />
            <Route path="/ludo" element={<MotionFrame><LudoPage /></MotionFrame>} />
            <Route path="/play/:mode" element={<MotionFrame><GamePage /></MotionFrame>} />
            <Route path="/online" element={<MotionFrame><OnlinePage /></MotionFrame>} />
            <Route path="/tournament" element={<MotionFrame><TournamentPage /></MotionFrame>} />
            <Route path="/settings" element={<MotionFrame><SettingsPage /></MotionFrame>} />
            <Route path="/profile" element={<MotionFrame><ProfilePage /></MotionFrame>} />
            <Route path="/friends" element={<MotionFrame><FriendsPage /></MotionFrame>} />
            <Route path="/messages" element={<MotionFrame><MessagesPage /></MotionFrame>} />
            <Route path="/messages/:username" element={<MotionFrame><MessagesPage /></MotionFrame>} />
            <Route path="/daily" element={<MotionFrame><DailyPage /></MotionFrame>} />
            <Route path="/notifications" element={<MotionFrame><NotificationsPage /></MotionFrame>} />
            <Route path="/replay/:id" element={<MotionFrame><ReplayPage /></MotionFrame>} />
            <Route path="/admin/reports" element={<MotionFrame><AdminReportsPage /></MotionFrame>} />
            <Route path="/store" element={<MotionFrame><StorePage /></MotionFrame>} />
            <Route path="/leaderboard" element={<MotionFrame><LeaderboardPage /></MotionFrame>} />
            <Route path="/achievements" element={<MotionFrame><AchievementsPage /></MotionFrame>} />
          </Route>
          <Route path="/signin" element={<Suspense fallback={<PageFallback />}><SignIn /></Suspense>} />
          <Route path="/signup" element={<Suspense fallback={<PageFallback />}><SignUp /></Suspense>} />
          <Route path="*" element={<Suspense fallback={<PageFallback />}><NotFound /></Suspense>} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
