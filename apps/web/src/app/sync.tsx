import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyTheme } from '../ui/themes';
import { audio, type MusicScene } from '../lib/audio';
import { useReducedMotion, useSettings } from '../store/settings';

/** Applies the theme tokens and the motion preference to <html>. */
export function ThemeSync() {
  const theme = useSettings((s) => s.theme);
  const reduced = useReducedMotion();

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }, [reduced]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    useSettings.getState().set('reducedMotionSystem', query.matches);
    const handler = (event: MediaQueryListEvent) =>
      useSettings.getState().set('reducedMotionSystem', event.matches);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, []);

  return null;
}

/** Keeps the audio engine in step with settings and the current screen. */
export function AudioSync() {
  const theme = useSettings((s) => s.theme);
  const soundEnabled = useSettings((s) => s.soundEnabled);
  const musicEnabled = useSettings((s) => s.musicEnabled);
  const sfxVolume = useSettings((s) => s.sfxVolume);
  const musicVolume = useSettings((s) => s.musicVolume);
  const location = useLocation();

  useEffect(() => {
    audio.setVolumes({
      sfx: soundEnabled ? sfxVolume : 0,
      music: musicEnabled ? musicVolume : 0,
      muted: false,
    });
  }, [soundEnabled, musicEnabled, sfxVolume, musicVolume]);

  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.setVolumes({
        sfx: soundEnabled ? sfxVolume : 0,
        music: musicEnabled ? musicVolume : 0,
        muted: false,
      });
      const scene = sceneFor(location.pathname);
      if (musicEnabled) audio.setMusic(scene, moodOfTheme());
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [location.pathname, musicEnabled, musicVolume, sfxVolume, soundEnabled]);

  useEffect(() => {
    const scene = sceneFor(location.pathname);
    if (!musicEnabled) {
      audio.stopAll();
      return;
    }
    audio.setMusic(scene, moodOfTheme());
  }, [location.pathname, musicEnabled, theme]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) audio.suspend();
      else audio.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return null;
}

function sceneFor(pathname: string): MusicScene {
  if (pathname.startsWith('/game') || pathname.startsWith('/play') || pathname.startsWith('/online')) {
    return 'match';
  }
  return 'home';
}

function moodOfTheme() {
  const theme = useSettings.getState().theme;
  const moods: Record<string, 'synth' | 'space' | 'soft' | 'warm' | 'pulse' | 'organic' | 'chip' | 'epic'> = {
    cyberpunk: 'synth',
    galaxy: 'space',
    minimal: 'soft',
    classic: 'warm',
    neon: 'pulse',
    nature: 'organic',
    retro: 'chip',
    fantasy: 'epic',
  };
  return moods[theme] ?? 'synth';
}
