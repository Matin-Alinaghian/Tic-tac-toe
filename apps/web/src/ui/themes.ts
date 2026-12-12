/**
 * Theme registry. Every theme is a set of design tokens written as CSS custom
 * properties on <html>. Adding a theme means adding one object here — no other
 * file needs to change.
 */

export type ThemeId =
  | 'cyberpunk'
  | 'galaxy'
  | 'minimal'
  | 'classic'
  | 'neon'
  | 'nature'
  | 'retro'
  | 'fantasy';

export interface Theme {
  id: ThemeId;
  name: string;
  tagline: string;
  /** Light themes get a different fallback text colour in charts and shadows. */
  light: boolean;
  /** Particle palette used by victory and achievement effects. */
  particles: string[];
  /** Music mood key, read by the audio engine. */
  mood: 'synth' | 'space' | 'soft' | 'warm' | 'pulse' | 'organic' | 'chip' | 'epic';
  tokens: Record<string, string>;
}

export const THEMES: Theme[] = [
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    tagline: 'Neon grid, hard light',
    light: false,
    particles: ['#00e5ff', '#ff2d95', '#7cffc4', '#ffffff'],
    mood: 'synth',
    tokens: {
      bg: '#05070f',
      bg2: '#0a1024',
      panel: '#0c1428f0',
      panel2: '#111c38',
      border: '#1d2b52',
      text: '#e6f1ff',
      textDim: '#8496b8',
      accent: '#00e5ff',
      accent2: '#ff2d95',
      cell: '#0d1730',
      cellHover: '#15234a',
      grid: '#22345f',
      markX: '#00e5ff',
      markO: '#ff2d95',
      glow: '#00e5ff',
      win: '#7cffc4',
      radius: '14px',
      fontDisplay: "'Space Grotesk', 'Segoe UI', system-ui, sans-serif",
    },
  },
  {
    id: 'galaxy',
    name: 'Galaxy',
    tagline: 'Deep space, quiet stars',
    light: false,
    particles: ['#a78bfa', '#f0abfc', '#fde68a', '#ffffff'],
    mood: 'space',
    tokens: {
      bg: '#060411',
      bg2: '#0f0822',
      panel: '#120b2af0',
      panel2: '#1a1038',
      border: '#2b1d55',
      text: '#f3ecff',
      textDim: '#a291c9',
      accent: '#a78bfa',
      accent2: '#f0abfc',
      cell: '#150e2e',
      cellHover: '#1e1545',
      grid: '#322264',
      markX: '#c4b5fd',
      markO: '#fbbf24',
      glow: '#a78bfa',
      win: '#fde68a',
      radius: '18px',
      fontDisplay: "'Outfit', 'Segoe UI', system-ui, sans-serif",
    },
  },
  {
    id: 'minimal',
    name: 'Minimal',
    tagline: 'Paper, ink, nothing extra',
    light: true,
    particles: ['#111827', '#6b7280', '#e11d48'],
    mood: 'soft',
    tokens: {
      bg: '#f5f5f6',
      bg2: '#ffffff',
      panel: '#fffffff2',
      panel2: '#f3f4f6',
      border: '#e4e4e7',
      text: '#141417',
      textDim: '#6b7280',
      accent: '#141417',
      accent2: '#e11d48',
      cell: '#ffffff',
      cellHover: '#f1f1f3',
      grid: '#dedee2',
      markX: '#141417',
      markO: '#e11d48',
      glow: '#141417',
      win: '#0f766e',
      radius: '16px',
      fontDisplay: "'Inter Tight', 'Segoe UI', system-ui, sans-serif",
    },
  },
  {
    id: 'classic',
    name: 'Classic',
    tagline: 'Warm paper and ink',
    light: true,
    particles: ['#9a3412', '#b45309', '#7f1d1d'],
    mood: 'warm',
    tokens: {
      bg: '#f3e9d7',
      bg2: '#fbf3e4',
      panel: '#fffaf0f2',
      panel2: '#f6ecdc',
      border: '#e2d2b6',
      text: '#2a1f14',
      textDim: '#7c6a52',
      accent: '#9a3412',
      accent2: '#1d4ed8',
      cell: '#fffdf8',
      cellHover: '#f7eedd',
      grid: '#d8c6a6',
      markX: '#7f1d1d',
      markO: '#1d4ed8',
      glow: '#b45309',
      win: '#15803d',
      radius: '10px',
      fontDisplay: "Georgia, 'Times New Roman', serif",
    },
  },
  {
    id: 'neon',
    name: 'Neon',
    tagline: 'Pure voltage',
    light: false,
    particles: ['#39ff14', '#ff00e5', '#00f0ff'],
    mood: 'pulse',
    tokens: {
      bg: '#04040a',
      bg2: '#0a0a16',
      panel: '#0b0b18f2',
      panel2: '#12122a',
      border: '#26264a',
      text: '#f6f6ff',
      textDim: '#8f8fbb',
      accent: '#39ff14',
      accent2: '#ff00e5',
      cell: '#0d0d1c',
      cellHover: '#17172f',
      grid: '#2a2a52',
      markX: '#39ff14',
      markO: '#ff00e5',
      glow: '#39ff14',
      win: '#00f0ff',
      radius: '8px',
      fontDisplay: "'Chakra Petch', 'Segoe UI', system-ui, sans-serif",
    },
  },
  {
    id: 'nature',
    name: 'Nature',
    tagline: 'Moss, light, calm',
    light: false,
    particles: ['#4ade80', '#facc15', '#a3e635'],
    mood: 'organic',
    tokens: {
      bg: '#0b1410',
      bg2: '#122019',
      panel: '#12251cf0',
      panel2: '#193225',
      border: '#254330',
      text: '#eefaf1',
      textDim: '#93b3a1',
      accent: '#4ade80',
      accent2: '#facc15',
      cell: '#14261c',
      cellHover: '#1c3527',
      grid: '#2b4a37',
      markX: '#4ade80',
      markO: '#facc15',
      glow: '#4ade80',
      win: '#a3e635',
      radius: '20px',
      fontDisplay: "'Fraunces', Georgia, system-ui, serif",
    },
  },
  {
    id: 'retro',
    name: 'Retro Pixel',
    tagline: '8-bit arcade cabinet',
    light: false,
    particles: ['#ffd166', '#06d6a0', '#ef476f'],
    mood: 'chip',
    tokens: {
      bg: '#161227',
      bg2: '#1e1836',
      panel: '#251d3ff2',
      panel2: '#2c2349',
      border: '#3d3060',
      text: '#fff6e6',
      textDim: '#b0a2cc',
      accent: '#ffd166',
      accent2: '#06d6a0',
      cell: '#2a2147',
      cellHover: '#352a59',
      grid: '#453672',
      markX: '#ffd166',
      markO: '#06d6a0',
      glow: '#ffd166',
      win: '#ef476f',
      radius: '0px',
      fontDisplay: "'Press Start 2P', 'Courier New', monospace",
    },
  },
  {
    id: 'fantasy',
    name: 'Fantasy',
    tagline: 'Gilded runes',
    light: false,
    particles: ['#d4a33c', '#3ddc97', '#f6e7b4'],
    mood: 'epic',
    tokens: {
      bg: '#0e0a18',
      bg2: '#171026',
      panel: '#1a1229f2',
      panel2: '#231737',
      border: '#3a2a55',
      text: '#f7f1e4',
      textDim: '#b3a4c6',
      accent: '#d4a33c',
      accent2: '#3ddc97',
      cell: '#1d1430',
      cellHover: '#291c42',
      grid: '#43305f',
      markX: '#f6e7b4',
      markO: '#3ddc97',
      glow: '#d4a33c',
      win: '#3ddc97',
      radius: '4px',
      fontDisplay: "'Cinzel', Georgia, serif",
    },
  },
];

export const THEME_MAP: Record<ThemeId, Theme> = THEMES.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<ThemeId, Theme>,
);

export function applyTheme(themeId: ThemeId): void {
  const theme = THEME_MAP[themeId] ?? THEME_MAP.cyberpunk;
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(`--${key}`, value);
  }
  root.dataset.theme = theme.id;
  root.dataset.light = String(theme.light);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.tokens.bg);
}
