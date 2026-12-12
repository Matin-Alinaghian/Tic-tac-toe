/**
 * Local progress for guests and for offline games. The server is the source of
 * truth for registered accounts; this store keeps the offline experience real.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Difficulty } from '../game/ai';

export interface MatchRecord {
  id: string;
  mode: 'ai' | 'local' | 'online' | 'daily';
  board: string;
  difficulty?: Difficulty;
  result: 'win' | 'loss' | 'draw';
  moves: number;
  xp: number;
  playedAt: number;
  opponent: string;
}

export interface ProgressState {
  displayName: string;
  xp: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  bestStreak: number;
  matches: MatchRecord[];
  unlocked: Record<string, number>;
  claimDailyAt: number | null;
  recordMatch(match: Omit<MatchRecord, 'id' | 'playedAt' | 'xp'>, xp: number): void;
  unlockAchievement(id: string): void;
  setDisplayName(name: string): void;
  reset(): void;
}

export const XP_RULES = { win: 50, draw: 20, loss: 10, onlineBonus: 15 } as const;

export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
}

/** XP needed to reach the next level. */
export function levelProgress(xp: number): { level: number; current: number; needed: number; pct: number } {
  const level = levelFromXp(xp);
  const floor = (level - 1) ** 2 * 100;
  const ceil = level ** 2 * 100;
  const current = xp - floor;
  const needed = ceil - floor;
  return { level, current, needed, pct: Math.min(1, current / needed) };
}

const initial = {
  displayName: 'Guest',
  xp: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  streak: 0,
  bestStreak: 0,
  matches: [] as MatchRecord[],
  unlocked: {} as Record<string, number>,
  claimDailyAt: null as number | null,
};

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      ...initial,
      recordMatch: (match, xp) =>
        set((state) => {
          const record: MatchRecord = {
            ...match,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            playedAt: Date.now(),
            xp,
          };
          const streak =
            match.result === 'win' ? state.streak + 1 : match.result === 'loss' ? 0 : state.streak;
          return {
            xp: state.xp + xp,
            wins: state.wins + (match.result === 'win' ? 1 : 0),
            losses: state.losses + (match.result === 'loss' ? 1 : 0),
            draws: state.draws + (match.result === 'draw' ? 1 : 0),
            streak,
            bestStreak: Math.max(state.bestStreak, streak),
            matches: [record, ...state.matches].slice(0, 60),
          };
        }),
      unlockAchievement: (id) =>
        set((state) =>
          state.unlocked[id] ? state : { unlocked: { ...state.unlocked, [id]: Date.now() } },
        ),
      setDisplayName: (displayName) => set({ displayName: displayName.slice(0, 20) || 'Guest' }),
      reset: () => set({ ...initial }),
    }),
    { name: 'tta:progress', version: 1 },
  ),
);
