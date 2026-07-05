/**
 * WebAudio-synthesized parlour sounds — no asset files. Every call is a no-op
 * when audio is muted or AudioContext is unavailable. Master toggle persists
 * in localStorage (default ON).
 */

export type SoundName = 'tap' | 'chime' | 'womp' | 'fanfare';

const STORAGE_KEY = 'parlour.sound';

type Ctor = typeof AudioContext;

const getCtor = (): Ctor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
};

let ctx: AudioContext | null = null;
let enabled = readEnabled();
const listeners = new Set<(on: boolean) => void>();

function readEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function ensureCtx(): AudioContext | null {
  const Ctor = getCtor();
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** A single decaying oscillator note. */
function note(
  ac: AudioContext,
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType,
  gain: number,
): void {
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

const recipes: Record<SoundName, (ac: AudioContext, t: number) => void> = {
  tap: (ac, t) => note(ac, 320, t, 0.06, 'triangle', 0.14),
  chime: (ac, t) => {
    note(ac, 660, t, 0.28, 'sine', 0.12);
    note(ac, 990, t + 0.06, 0.3, 'sine', 0.09);
  },
  womp: (ac, t) => {
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.22);
    amp.gain.setValueAtTime(0.16, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    osc.connect(amp).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  },
  fanfare: (ac, t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      note(ac, f, t + i * 0.09, 0.32, 'triangle', 0.12);
    });
  },
};

export function playSound(name: SoundName): void {
  if (!enabled) return;
  const ac = ensureCtx();
  if (!ac) return;
  try {
    recipes[name](ac, ac.currentTime);
  } catch {
    /* audio is a nicety; never let it throw into the UI */
  }
}

export const isSoundEnabled = (): boolean => enabled;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
  if (on) ensureCtx(); // unlock on the user gesture that flipped it on
  for (const l of listeners) l(on);
}

export function subscribeSound(cb: (on: boolean) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
