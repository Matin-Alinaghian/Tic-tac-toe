import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyTheme, THEME_MAP } from '../ui/themes';
import { audio, type MusicScene } from '../lib/audio';
import { useReducedMotion, useSettings } from '../store/settings';
import { gameIdFromPath, useGameLook } from '../ui/gameLook';

/** Applies the theme of the open game (or the main theme) to <html>. */
export function ThemeSync() {
  const location = useLocation();
  const { theme } = useGameLook(gameIdFromPath(location.pathname, location.search));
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
  const location = useLocation();
  const theme = useGameLook(gameIdFromPath(location.pathname, location.search)).theme;
  const soundEnabled = useSettings((s) => s.soundEnabled);
  const musicEnabled = useSettings((s) => s.musicEnabled);
  const sfxVolume = useSettings((s) => s.sfxVolume);
  const musicVolume = useSettings((s) => s.musicVolume);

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
      if (musicEnabled) audio.setMusic(scene, THEME_MAP[theme].mood);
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
    audio.setMusic(scene, THEME_MAP[theme].mood);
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


