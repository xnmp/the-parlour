/**
 * WebAudio-synthesized parlour sounds — no asset files. Every call is a no-op
 * when audio is muted or AudioContext is unavailable. Master toggle persists
 * in localStorage (default ON).
 */

export type SoundName =
  | 'tap'
  | 'chime'
  | 'womp'
  | 'fanfare'
  | 'clunk' // brass marker thunk — trackers, tokens dropping into slots
  | 'flip' // paper flick — ballots, cards turning over
  | 'dread' // low swell — an ominous reveal
  | 'settle'; // gentle downbeat — a loss acknowledged kindly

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
  clunk: (ac, t) => {
    note(ac, 98, t, 0.07, 'square', 0.14);
    note(ac, 65, t + 0.02, 0.1, 'triangle', 0.16);
  },
  flip: (ac, t) => {
    note(ac, 540, t, 0.035, 'triangle', 0.1);
    note(ac, 720, t + 0.025, 0.03, 'triangle', 0.06);
  },
  dread: (ac, t) => {
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(82, t + 0.5);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.14, t + 0.18);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(amp).connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.6);
  },
  settle: (ac, t) => {
    note(ac, 392, t, 0.22, 'sine', 0.09);
    note(ac, 330, t + 0.14, 0.3, 'sine', 0.08);
  },
};

/** DESIGN-BAR: never the same cue twice within 80ms — burst events (multi-line
 * logs, simultaneous reveals) collapse to one sound instead of stacking. */
const DEBOUNCE_MS = 80;

/** Pure debounce decision — exported for tests. Returns true when `name`
 * fired at `nowMs` should play, given the last time each sound played. */
export function shouldPlay(
  name: SoundName,
  nowMs: number,
  lastPlayed: ReadonlyMap<SoundName, number>,
): boolean {
  const last = lastPlayed.get(name);
  return last === undefined || nowMs - last >= DEBOUNCE_MS;
}

const lastPlayed = new Map<SoundName, number>();

export function playSound(name: SoundName): void {
  if (!enabled) return;
  const now = performance.now();
  if (!shouldPlay(name, now, lastPlayed)) return;
  const ac = ensureCtx();
  if (!ac) return;
  try {
    recipes[name](ac, ac.currentTime);
    lastPlayed.set(name, now);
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
