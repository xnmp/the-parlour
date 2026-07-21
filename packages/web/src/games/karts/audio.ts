import type { TrackId } from '@parlour/games/karts/track.js';
import { isSoundEnabled, subscribeSound } from '../../lib/sound';

/**
 * The race's own sound bed, layered under the parlour's one-shot cues: a
 * synth engine note that follows your speed, and a two-voice chiptune loop
 * per circuit (bass + lead over a kick/hat pulse), all WebAudio — no assets.
 * Everything obeys the global sound toggle live.
 */

type Ctor = typeof AudioContext;
const getCtor = (): Ctor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
};

let ctx: AudioContext | null = null;
function ensureCtx(): AudioContext | null {
  const Ctor = getCtor();
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// ── Engine note ────────────────────────────────────────────────────────────

interface EngineVoice {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

let engineVoice: EngineVoice | null = null;

export function startEngineSound(): void {
  if (engineVoice || !isSoundEnabled()) return;
  const ac = ensureCtx();
  if (!ac) return;
  const oscA = ac.createOscillator();
  const oscB = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  oscA.type = 'sawtooth';
  oscB.type = 'square';
  oscA.frequency.value = 55;
  oscB.frequency.value = 55.8; // detune beats give it a burble
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  gain.gain.value = 0.0001;
  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(gain).connect(ac.destination);
  oscA.start();
  oscB.start();
  engineVoice = { oscA, oscB, filter, gain };
}

/** speed01 in [0,1]; boosting opens the filter right up. */
export function setEngineSound(speed01: number, boosting: boolean): void {
  if (!engineVoice || !ctx) return;
  const t = ctx.currentTime;
  const rev = 46 + speed01 * 92 + (boosting ? 18 : 0);
  engineVoice.oscA.frequency.setTargetAtTime(rev, t, 0.08);
  engineVoice.oscB.frequency.setTargetAtTime(rev * 1.013, t, 0.08);
  engineVoice.filter.frequency.setTargetAtTime(320 + speed01 * 900 + (boosting ? 700 : 0), t, 0.1);
  engineVoice.gain.gain.setTargetAtTime(0.012 + speed01 * 0.02, t, 0.1);
}

export function stopEngineSound(): void {
  if (!engineVoice || !ctx) return;
  const { oscA, oscB, gain } = engineVoice;
  gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
  const stopAt = ctx.currentTime + 0.3;
  oscA.stop(stopAt);
  oscB.stop(stopAt);
  engineVoice = null;
}

// ── Circuit music ──────────────────────────────────────────────────────────

interface Tune {
  bpm: number;
  /** Semitone offsets from the root, one per 8th note, 32 steps; null = rest. */
  lead: readonly (number | null)[];
  /** One bass note (semitones) per half bar (8 entries over 4 bars). */
  bass: readonly number[];
  root: number; // Hz
  swing: boolean;
  minor: boolean;
}

const TUNES: Record<TrackId, Tune> = {
  circuit: {
    bpm: 132,
    root: 220,
    swing: true,
    minor: false,
    lead: [0, null, 4, 7, 9, 7, 4, 0, 2, null, 5, 9, 7, null, 4, 2, 0, null, 4, 7, 12, 9, 7, 4, 5, 4, 2, 5, 4, 2, 0, null],
    bass: [0, 0, -3, -3, 5, 5, 0, 7],
  },
  donut: {
    bpm: 118,
    root: 196,
    swing: true,
    minor: false,
    lead: [0, 4, 7, null, 4, 7, 9, null, 7, 4, 0, null, 2, 4, 5, 4, 0, 4, 7, null, 9, 12, 9, 7, 5, null, 4, 2, 0, null, null, null],
    bass: [0, 5, 0, 5, -3, 2, 0, 0],
  },
  ghost: {
    bpm: 104,
    root: 174.6,
    swing: false,
    minor: true,
    lead: [0, null, 3, null, 7, null, 3, null, 8, 7, 3, null, 0, null, null, null, 0, null, 3, 5, 7, null, 10, 7, 8, null, 7, 3, 2, null, 0, null],
    bass: [0, 0, -4, -4, 3, 3, -2, -2],
  },
  beach: {
    bpm: 124,
    root: 233,
    swing: true,
    minor: false,
    lead: [0, null, 4, 5, 7, null, 4, null, 9, 7, 5, 4, 5, null, 0, null, 0, 4, 7, 9, 12, null, 9, 7, 5, 4, 2, 4, 0, null, null, null],
    bass: [0, 5, 7, 5, 0, 5, 7, 7],
  },
  choco: {
    bpm: 128,
    root: 207.7,
    swing: false,
    minor: true,
    lead: [0, 0, 3, null, 5, 5, 7, null, 10, null, 7, 5, 3, null, 0, null, 0, 0, 3, null, 5, 7, 8, 7, 5, 3, 2, 3, 0, null, null, null],
    bass: [0, 0, 3, 3, -2, -2, 0, 0],
  },
  vanilla: {
    bpm: 112,
    root: 246.9,
    swing: false,
    minor: false,
    lead: [0, null, 2, 4, 7, null, 4, 2, 5, 4, 2, null, 0, null, null, null, 7, null, 9, 11, 12, null, 11, 9, 7, null, 4, 2, 0, null, null, null],
    bass: [0, 0, 5, 5, -3, -3, 2, 2],
  },
  castle: {
    bpm: 140,
    root: 164.8,
    swing: false,
    minor: true,
    lead: [0, 0, null, 3, 0, 0, null, 5, 0, 0, null, 3, 6, 5, 3, 2, 0, 0, null, 3, 7, null, 6, 5, 3, null, 2, 3, 0, null, null, null],
    bass: [0, 0, 0, 0, -4, -4, 3, 3],
  },
  rainbow: {
    bpm: 120,
    root: 261.6,
    swing: true,
    minor: false,
    lead: [0, 4, 7, 12, null, 7, 11, 9, 7, null, 4, 5, 7, null, 2, 4, 0, 4, 9, 12, 14, 12, 9, null, 11, 9, 7, 5, 4, 2, 0, null],
    bass: [0, 7, 5, 7, -3, 5, 0, 7],
  },
};

interface MusicState {
  timer: number;
  step: number;
  nextTime: number;
  tune: Tune;
  gain: GainNode;
}

let music: MusicState | null = null;
let unsubscribe: (() => void) | null = null;

const semitone = (root: number, semis: number): number => root * Math.pow(2, semis / 12);

function scheduleStep(ac: AudioContext, m: MusicState): void {
  const stepDur = 60 / m.tune.bpm / 2; // 8th notes
  while (m.nextTime < ac.currentTime + 0.2) {
    const i = m.step % 32;
    const swingDelay = m.tune.swing && i % 2 === 1 ? stepDur * 0.18 : 0;
    const t = m.nextTime + swingDelay;

    // Kick on the beat, hat on the off.
    if (i % 4 === 0) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(120, t);
      osc.frequency.exponentialRampToValueAtTime(45, t + 0.1);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      osc.connect(g).connect(m.gain);
      osc.start(t);
      osc.stop(t + 0.14);
    } else if (i % 2 === 0) {
      const buf = ac.createBufferSource();
      const len = Math.floor(ac.sampleRate * 0.03);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let s = 0; s < len; s++) data[s] = (Math.random() * 2 - 1) * (1 - s / len);
      buf.buffer = buffer;
      const g = ac.createGain();
      g.gain.value = 0.012;
      buf.connect(g).connect(m.gain);
      buf.start(t);
    }

    // Bass: one note per half bar.
    if (i % 4 === 0) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.value = semitone(m.tune.root / 2, m.tune.bass[Math.floor(i / 4)]!);
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 3.6);
      osc.connect(g).connect(m.gain);
      osc.start(t);
      osc.stop(t + stepDur * 4);
    }

    // Lead.
    const note = m.tune.lead[i];
    if (note !== null && note !== undefined) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'square';
      osc.frequency.value = semitone(m.tune.root, note + (m.tune.minor ? 0 : 0));
      g.gain.setValueAtTime(0.022, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 0.92);
      osc.connect(g).connect(m.gain);
      osc.start(t);
      osc.stop(t + stepDur);
    }

    m.step++;
    m.nextTime += stepDur;
  }
}

export function startMusic(trackId: TrackId): void {
  stopMusic();
  if (!isSoundEnabled()) {
    // Arm a listener so unmuting mid-race starts the band.
    unsubscribe?.();
    unsubscribe = subscribeSound((on) => {
      if (on) startMusic(trackId);
    });
    return;
  }
  const ac = ensureCtx();
  if (!ac) return;
  const gain = ac.createGain();
  gain.gain.value = 1;
  gain.connect(ac.destination);
  const m: MusicState = {
    timer: 0,
    step: 0,
    nextTime: ac.currentTime + 0.06,
    tune: TUNES[trackId],
    gain,
  };
  music = m;
  m.timer = window.setInterval(() => scheduleStep(ac, m), 90);
  scheduleStep(ac, m);
  unsubscribe?.();
  unsubscribe = subscribeSound((on) => {
    if (!on) stopMusic();
    else startMusic(trackId);
  });
}

export function stopMusic(): void {
  if (music) {
    window.clearInterval(music.timer);
    music.gain.disconnect();
    music = null;
  }
}

/** Full teardown when the game view unmounts. */
export function stopAllKartAudio(): void {
  stopMusic();
  stopEngineSound();
  unsubscribe?.();
  unsubscribe = null;
}

// ── One-shots that need tighter timing than lib/sound offers ───────────────

export function playRouletteTick(): void {
  if (!isSoundEnabled()) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'triangle';
  osc.frequency.value = 900;
  g.gain.setValueAtTime(0.03, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.05);
}

/** MK-style countdown blips: two low, one high. */
export function playCountBeep(final: boolean): void {
  if (!isSoundEnabled()) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'square';
  osc.frequency.value = final ? 880 : 440;
  g.gain.setValueAtTime(0.05, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (final ? 0.5 : 0.18));
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + (final ? 0.55 : 0.2));
}
