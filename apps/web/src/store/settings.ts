import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ThemeId } from '../ui/themes';
import type { PieceSetId } from '../ui/pieces';

export type MotionSetting = 'full' | 'reduced';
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
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...initial,
      set: (key, value) => set({ [key]: value } as Partial<SettingsState>),
      reset: () => set({ ...initial }),
    }),
    {
      name: 'tta:settings',
      version: 1,
      partialize: (state) => {
        const { set: _set, reset: _reset, ...rest } = state;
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
