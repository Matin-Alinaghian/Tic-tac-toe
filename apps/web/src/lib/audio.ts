/**
 * Web Audio engine. Every sound is synthesised at runtime, so the build ships
 * no audio files: nothing to license, nothing to preload, no blocking request.
 *
 * Browsers block audio until a user gesture, so call `unlock()` from the first
 * click/keypress and the engine resumes itself afterwards.
 */

export type SfxName =
  | 'click'
  | 'hover'
  | 'placeX'
  | 'placeO'
  | 'flip'
  | 'turn'
  | 'win'
  | 'lose'
  | 'draw'
  | 'achievement'
  | 'level'
  | 'notify'
  | 'error'
  | 'connect'
  | 'start'
  | 'reward';

export type MusicScene = 'home' | 'lobby' | 'match' | 'victory' | null;
type Mood = 'synth' | 'space' | 'soft' | 'warm' | 'pulse' | 'organic' | 'chip' | 'epic';

interface Note {
  /** Frequency in Hz. */
  f: number;
  /** Start offset in seconds. */
  t: number;
  /** Duration in seconds. */
  d: number;
  type?: OscillatorType;
  gain?: number;
  /** Optional end frequency for a glide. */
  to?: number;
}

const RECIPES: Record<SfxName, Note[]> = {
  click: [{ f: 420, t: 0, d: 0.06, type: 'triangle', gain: 0.16 }],
  hover: [{ f: 620, t: 0, d: 0.04, type: 'sine', gain: 0.06 }],
  placeX: [
    { f: 520, t: 0, d: 0.09, type: 'triangle', gain: 0.22, to: 780 },
    { f: 1040, t: 0.02, d: 0.06, type: 'sine', gain: 0.1 },
  ],
  placeO: [
    { f: 380, t: 0, d: 0.1, type: 'triangle', gain: 0.22, to: 300 },
    { f: 760, t: 0.02, d: 0.07, type: 'sine', gain: 0.09 },
  ],
  flip: [
    { f: 660, t: 0, d: 0.05, type: 'square', gain: 0.07 },
    { f: 520, t: 0.045, d: 0.06, type: 'triangle', gain: 0.09 },
  ],
  turn: [{ f: 700, t: 0, d: 0.07, type: 'sine', gain: 0.09 }, { f: 980, t: 0.05, d: 0.08, type: 'sine', gain: 0.07 }],
  win: [
    { f: 523.25, t: 0, d: 0.16, type: 'triangle', gain: 0.22 },
    { f: 659.25, t: 0.12, d: 0.16, type: 'triangle', gain: 0.22 },
    { f: 783.99, t: 0.24, d: 0.2, type: 'triangle', gain: 0.22 },
    { f: 1046.5, t: 0.36, d: 0.42, type: 'sine', gain: 0.24 },
  ],
  lose: [
    { f: 392, t: 0, d: 0.2, type: 'sine', gain: 0.18, to: 330 },
    { f: 293.66, t: 0.16, d: 0.34, type: 'sine', gain: 0.16, to: 220 },
  ],
  draw: [
    { f: 440, t: 0, d: 0.18, type: 'sine', gain: 0.16 },
    { f: 440, t: 0.2, d: 0.22, type: 'sine', gain: 0.13 },
  ],
  achievement: [
    { f: 880, t: 0, d: 0.12, type: 'triangle', gain: 0.18 },
    { f: 1174.7, t: 0.1, d: 0.12, type: 'triangle', gain: 0.18 },
    { f: 1568, t: 0.2, d: 0.3, type: 'sine', gain: 0.16 },
  ],
  level: [
    { f: 523.25, t: 0, d: 0.1, type: 'square', gain: 0.09 },
    { f: 783.99, t: 0.09, d: 0.1, type: 'square', gain: 0.09 },
    { f: 1046.5, t: 0.18, d: 0.12, type: 'square', gain: 0.09 },
    { f: 1318.5, t: 0.3, d: 0.36, type: 'triangle', gain: 0.14 },
  ],
  notify: [{ f: 880, t: 0, d: 0.09, type: 'sine', gain: 0.13 }, { f: 1108.7, t: 0.08, d: 0.12, type: 'sine', gain: 0.1 }],
  error: [{ f: 220, t: 0, d: 0.14, type: 'sawtooth', gain: 0.12, to: 160 }],
  connect: [
    { f: 660, t: 0, d: 0.08, type: 'sine', gain: 0.12 },
    { f: 990, t: 0.07, d: 0.1, type: 'sine', gain: 0.1 },
  ],
  start: [
    { f: 392, t: 0, d: 0.12, type: 'triangle', gain: 0.18 },
    { f: 587.33, t: 0.1, d: 0.14, type: 'triangle', gain: 0.18 },
    { f: 784, t: 0.22, d: 0.22, type: 'triangle', gain: 0.2 },
  ],
  reward: [
    { f: 1046.5, t: 0, d: 0.1, type: 'sine', gain: 0.14 },
    { f: 1318.5, t: 0.08, d: 0.1, type: 'sine', gain: 0.12 },
    { f: 1568, t: 0.16, d: 0.24, type: 'sine', gain: 0.12 },
  ],
};

/** Minimum gap between two plays of the same sound (ms). */
const MIN_GAP: Record<SfxName, number> = {
  click: 60,
  hover: 90,
  placeX: 80,
  placeO: 80,
  flip: 70,
  turn: 120,
  win: 800,
  lose: 800,
  draw: 800,
  achievement: 500,
  level: 500,
  notify: 400,
  error: 250,
  connect: 500,
  start: 600,
  reward: 300,
};

const SCALES: Record<Mood, number[]> = {
  synth: [220, 261.63, 329.63, 392, 440],
  space: [196, 233.08, 293.66, 349.23, 392],
  soft: [261.63, 329.63, 392, 440, 523.25],
  warm: [246.94, 293.66, 349.23, 392, 493.88],
  pulse: [110, 164.81, 220, 277.18, 329.63],
  organic: [196, 246.94, 293.66, 392, 440],
  chip: [523.25, 659.25, 783.99, 1046.5, 1318.5],
  epic: [174.61, 220, 261.63, 349.23, 440],
};

const MOOD_TEMPO: Record<Mood, number> = {
  synth: 460,
  space: 620,
  soft: 700,
  warm: 640,
  pulse: 340,
  organic: 660,
  chip: 300,
  epic: 520,
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private lastPlayed: Partial<Record<SfxName, number>> = {};
  private volumes = { sfx: 0.8, music: 0.5, muted: false };
  private musicTimer: number | null = null;
  private step = 0;
  private scene: MusicScene = null;
  private mood: Mood = 'synth';

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Call from a user gesture. Safe to call many times. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus.connect(this.master);
      this.master.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.scene) this.startLoop();
  }

  setVolumes(v: { sfx: number; music: number; muted: boolean }): void {
    this.volumes = { ...v };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.sfxBus || !this.musicBus) return;
    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.volumes.muted ? 0 : 1, now, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.volumes.sfx, now, 0.02);
    this.musicBus.gain.setTargetAtTime(this.volumes.music * 0.5, now, 0.05);
  }

  play(name: SfxName): void {
    if (!this.ctx || !this.sfxBus || this.volumes.muted || this.volumes.sfx <= 0) return;
    const nowMs = performance.now();
    const gap = MIN_GAP[name];
    if (nowMs - (this.lastPlayed[name] ?? 0) < gap) return;
    this.lastPlayed[name] = nowMs;

    const recipe = RECIPES[name];
    for (const note of recipe) {
      this.blip(note, this.sfxBus);
    }
  }

  private blip(note: Note, bus: GainNode): void {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + note.t;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = note.type ?? 'sine';
    osc.frequency.setValueAtTime(note.f, start);
    if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, start + note.d);

    const peak = note.gain ?? 0.15;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + note.d);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(start);
    osc.stop(start + note.d + 0.02);
  }

  setMusic(scene: MusicScene, mood: Mood = 'synth'): void {
    this.mood = mood;
    if (scene === this.scene && this.musicTimer !== null) return;
    this.scene = scene;
    this.stopLoop();
    if (scene) this.startLoop();
  }

  private startLoop(): void {
    if (this.musicTimer !== null || !this.scene) return;
    if (!this.ctx) return;
    const tempo = MOOD_TEMPO[this.mood];
    const tick = () => {
      if (!this.ctx || !this.musicBus || this.volumes.muted) return;
      const scale = SCALES[this.mood];
      const pattern = [0, 2, 1, 3, 2, 4, 1, 0];
      const degree = pattern[this.step % pattern.length];
      const octave = this.step % 8 < 4 ? 1 : 2;
      const bass = scale[this.step % 2 === 0 ? 0 : 1];
      const now = this.ctx.currentTime;
      const scene = this.scene;

      this.pad(scale[degree] * octave, now, tempo / 1000 * 1.8, scene === 'match' ? 0.09 : 0.07);
      if (this.step % 4 === 0) this.pad(bass / 2, now, 1.4, 0.1);
      if (this.step % 8 === 0 && scene === 'victory') {
        this.pad(scale[4] * 2, now, 0.9, 0.06);
      }
      this.step += 1;
    };
    this.musicTimer = window.setInterval(tick, tempo);
  }

  private pad(freq: number, start: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = this.mood === 'chip' ? 'square' : 'sine';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = this.mood === 'chip' ? 2600 : 1200;
    const level = this.mood === 'chip' ? peak * 0.4 : peak;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(level, start + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  private stopLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  stopAll(): void {
    this.stopLoop();
    this.scene = null;
  }

  /** Called when the tab is hidden to stop the loop and save CPU. */
  suspend(): void {
    this.stopLoop();
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
    if (this.scene) this.startLoop();
  }
}

export const audio = new AudioEngine();
