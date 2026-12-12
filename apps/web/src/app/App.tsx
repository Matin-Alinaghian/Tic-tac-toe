import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Shell } from './Shell';
import { AudioSync, ThemeSync } from './sync';
import { Toaster } from '../ui/components';
import { useAuth } from '../store/auth';
import { useReducedMotion } from '../store/settings';
import Landing from '../pages/Landing';
import SignIn from '../pages/SignIn';
import SignUp from '../pages/SignUp';
import Home from '../pages/Home';
import GamePage from '../pages/GamePage';
import OnlinePage from '../pages/OnlinePage';
import TournamentPage from '../pages/TournamentPage';
import SettingsPage from '../pages/SettingsPage';
import ProfilePage from '../pages/ProfilePage';
import LeaderboardPage from '../pages/LeaderboardPage';
import AchievementsPage from '../pages/AchievementsPage';
import FriendsPage from '../pages/FriendsPage';
import MessagesPage from '../pages/MessagesPage';
import DailyPage from '../pages/DailyPage';
import NotificationsPage from '../pages/NotificationsPage';
import StorePage from '../pages/StorePage';
import ReplayPage from '../pages/ReplayPage';
import AdminReportsPage from '../pages/AdminReportsPage';
import NotFound from '../pages/NotFound';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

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
      {children}
    </motion.div>
  );
}

function SessionBootstrap() {
  const token = useAuth((s) => s.token);
  const refresh = useAuth((s) => s.refresh);
  useEffect(() => {
    if (token) void refresh();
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
            <Route
              path="/home"
              element={
                <MotionFrame>
                  <Home />
                </MotionFrame>
              }
            />
            <Route
              path="/play/:mode"
              element={
                <MotionFrame>
                  <GamePage />
                </MotionFrame>
              }
            />
            <Route
              path="/online"
              element={
                <MotionFrame>
                  <OnlinePage />
                </MotionFrame>
              }
            />
            <Route
              path="/tournament"
              element={
                <MotionFrame>
                  <TournamentPage />
                </MotionFrame>
              }
            />
            <Route
              path="/settings"
              element={
                <MotionFrame>
                  <SettingsPage />
                </MotionFrame>
              }
            />
            <Route
              path="/profile"
              element={
                <MotionFrame>
                  <ProfilePage />
                </MotionFrame>
              }
            />
            <Route
              path="/friends"
              element={
                <MotionFrame>
                  <FriendsPage />
                </MotionFrame>
              }
            />
            <Route
              path="/messages"
              element={
                <MotionFrame>
                  <MessagesPage />
                </MotionFrame>
              }
            />
            <Route
              path="/messages/:username"
              element={
                <MotionFrame>
                  <MessagesPage />
                </MotionFrame>
              }
            />
            <Route
              path="/daily"
              element={
                <MotionFrame>
                  <DailyPage />
                </MotionFrame>
              }
            />
            <Route
              path="/notifications"
              element={
                <MotionFrame>
                  <NotificationsPage />
                </MotionFrame>
              }
            />
            <Route
              path="/replay/:id"
              element={
                <MotionFrame>
                  <ReplayPage />
                </MotionFrame>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <MotionFrame>
                  <AdminReportsPage />
                </MotionFrame>
              }
            />
            <Route
              path="/store"
              element={
                <MotionFrame>
                  <StorePage />
                </MotionFrame>
              }
            />
            <Route
              path="/leaderboard"
              element={
                <MotionFrame>
                  <LeaderboardPage />
                </MotionFrame>
              }
            />
            <Route
              path="/achievements"
              element={
                <MotionFrame>
                  <AchievementsPage />
                </MotionFrame>
              }
            />
          </Route>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
