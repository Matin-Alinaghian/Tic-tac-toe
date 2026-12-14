import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ApiError, api, type User } from '../lib/api';

interface AuthState {
  token: string | null;
  user: User | null;
  busy: boolean;
  error: string | null;
  register: (username: string, password: string, email?: string) => Promise<boolean>;
  login: (identifier: string, password: string) => Promise<boolean>;
  playAsGuest: (displayName?: string) => Promise<boolean>;
  convert: (username: string, password: string, email?: string) => Promise<boolean>;
  refresh: () => Promise<void>;
  updateSettings: (patch: Record<string, unknown>) => Promise<void>;
  logout: () => void;
  clearError: () => void;
}

function messageOf(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      busy: false,
      error: null,

      register: async (username, password, email) => {
        set({ busy: true, error: null });
        try {
          const result = await api.register({ username, password, email: email || null });
          set({ token: result.access_token, user: result.user, busy: false });
          return true;
        } catch (error) {
          set({ busy: false, error: messageOf(error) });
          return false;
        }
      },

      login: async (identifier, password) => {
        set({ busy: true, error: null });
        try {
          const result = await api.login({ identifier, password });
          set({ token: result.access_token, user: result.user, busy: false });
          return true;
        } catch (error) {
          set({ busy: false, error: messageOf(error) });
          return false;
        }
      },

      playAsGuest: async (displayName) => {
        set({ busy: true, error: null });
        try {
          const result = await api.guest({ display_name: displayName });
          set({ token: result.access_token, user: result.user, busy: false });
          return true;
        } catch (error) {
          set({ busy: false, error: messageOf(error) });
          return false;
        }
      },

      convert: async (username, password, email) => {
        const token = get().token;
        if (!token) return false;
        set({ busy: true, error: null });
        try {
          const result = await api.convert({ username, password, email: email || null }, token);
          set({ token: result.access_token, user: result.user, busy: false });
          return true;
        } catch (error) {
          set({ busy: false, error: messageOf(error) });
          return false;
        }
      },

      refresh: async () => {
        const token = get().token;
        if (!token) return;
        try {
          // The server hands back a fresh token, so a player who keeps coming
          // back never has to sign in again.
          const result = await api.renew(token);
          set({ token: result.access_token, user: result.user });
        } catch (error) {
          if (error instanceof ApiError && error.status === 401) {
            set({ token: null, user: null });
          }
        }
      },

      updateSettings: async (patch) => {
        const token = get().token;
        if (!token) return;
        try {
          const user = await api.updateSettings(patch, token);
          set({ user });
        } catch (error) {
          set({ error: messageOf(error) });
        }
      },

      logout: () => set({ token: null, user: null, error: null }),
      clearError: () => set({ error: null }),
    }),
    {
      name: 'tta:auth',
      partialize: (state) => ({ token: state.token, user: state.user }),
    },
  ),
);

export const useIsSignedIn = () => useAuth((s) => Boolean(s.token && s.user));
