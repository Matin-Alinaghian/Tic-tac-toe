import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemeId } from '../ui/themes';
import type { PieceSetId } from '../ui/pieces';

export type MotionSetting = 'full' | 'reduced';

/** A look chosen for one game. Empty fields follow the main settings. */
export interface GameLook {
  theme?: ThemeId;
  pieceSet?: PieceSetId;
  opponentPieceSet?: PieceSetId;
}
export type DiceSkin = 'classic' | 'gold' | 'neon';
export type LudoPawn = 'round' | 'block' | 'gem';

export interface SettingsState {
  theme: ThemeId;
  pieceSet: PieceSetId;
  /** How the rival's marks look on your screen. */
  opponentPieceSet: PieceSetId;
  customMarks: { X: string; O: string };
  sfxVolume: number;
  musicVolume: number;
  soundEnabled: boolean;
  musicEnabled: boolean;
  motion: MotionSetting;
  reducedMotionSystem: boolean;
  showTimer: boolean;
  autoRematch: boolean;
  ludoDice: DiceSkin;
  ludoPawn: LudoPawn;
  /** Play screen order. Unknown or missing ids are added at the end. */
  gameOrder: string[];
  /** Games the player turned off on the Play screen. */
  hiddenGames: string[];
  /** Theme and pieces for a single game, keyed by game id. */
  gameLooks: Record<string, GameLook>;
  setLook(gameId: string, patch: Partial<GameLook>): void;
  clearLook(gameId: string): void;
  set<K extends keyof SettingsState>(key: K, value: SettingsState[K]): void;
  reset(): void;
}

const initial = {
  theme: 'cyberpunk' as ThemeId,
  pieceSet: 'classic' as PieceSetId,
  opponentPieceSet: 'classic' as PieceSetId,
  customMarks: { X: '★', O: '●' },
  sfxVolume: 0.8,
  musicVolume: 0.35,
  soundEnabled: true,
  musicEnabled: true,
  motion: 'full' as MotionSetting,
  reducedMotionSystem: false,
  showTimer: true,
  autoRematch: false,
  ludoDice: 'classic' as DiceSkin,
  ludoPawn: 'round' as LudoPawn,
  gameOrder: [] as string[],
  hiddenGames: [] as string[],
  gameLooks: {} as Record<string, GameLook>,
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...initial,
      set: (key, value) => set({ [key]: value } as Partial<SettingsState>),
      setLook: (gameId, patch) =>
        set((state) => ({
          gameLooks: { ...state.gameLooks, [gameId]: { ...state.gameLooks[gameId], ...patch } },
        })),
      clearLook: (gameId) =>
        set((state) => {
          const next = { ...state.gameLooks };
          delete next[gameId];
          return { gameLooks: next };
        }),
      reset: () => set({ ...initial }),
    }),
    {
      name: 'tta:settings',
      version: 1,
      partialize: (state) => {
        const { set: _set, reset: _reset, setLook: _setLook, clearLook: _clearLook, ...rest } = state;
        return rest;
      },
    },
  ),
);

/** True when animations should be toned down (user choice or OS preference). */
export function useReducedMotion(): boolean {
  const motion = useSettings((s) => s.motion);
  const system = useSettings((s) => s.reducedMotionSystem);
  return motion === 'reduced' || system;
}
