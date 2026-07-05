import { useEffect, useRef } from 'react';
import type { Action } from '@parlour/games/tetris/engine.js';
import { catchUp, MOVE_REPEAT, SOFT_DROP_REPEAT } from './das';

type Token = 'left' | 'right' | 'soft' | 'rotateCw' | 'rotateCcw' | 'hard' | 'hold';
type Dir = 'left' | 'right';

interface Options {
  /** Attach listeners only while the viewer is alive and the match is live. */
  readonly enabled: boolean;
  readonly send: (a: Action) => void;
  /** Fired locally the instant a hard drop is issued (drives the drop trail). */
  readonly onHardDrop?: () => void;
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Never steal keys while the player is typing (shell chat, name fields, …). */
function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' || // the a11y control strip drives itself via click
    el.isContentEditable
  );
}

function classify(key: string): Token | null {
  switch (key) {
    case 'ArrowLeft':
      return 'left';
    case 'ArrowRight':
      return 'right';
    case 'ArrowDown':
      return 'soft';
    case 'ArrowUp':
    case 'x':
    case 'X':
      return 'rotateCw';
    case 'z':
    case 'Z':
    case 'Control':
      return 'rotateCcw';
    case ' ':
    case 'Spacebar':
      return 'hard';
    case 'c':
    case 'C':
    case 'Shift':
      return 'hold';
    default:
      return null;
  }
}

const scrolls = (key: string): boolean =>
  key === 'ArrowLeft' ||
  key === 'ArrowRight' ||
  key === 'ArrowUp' ||
  key === 'ArrowDown' ||
  key === ' ' ||
  key === 'Spacebar';

/**
 * Keyboard input for the falling piece. Held arrows / soft-drop are turned into
 * a stream of discrete actions on a rAF poll using the {@link catchUp} cadence;
 * rotate / hard-drop / hold are one-shot per physical press. The server stays
 * authoritative — we only decide *when* to emit each discrete action.
 */
export function useTetrisInput({ enabled, send, onHardDrop }: Options): void {
  const sendRef = useRef(send);
  sendRef.current = send;
  const hardRef = useRef(onHardDrop);
  hardRef.current = onHardDrop;

  // Mutable, imperative hold-state — lives across frames, never triggers render.
  const horiz = useRef({ left: false, right: false, dir: null as Dir | null, since: 0, fired: 0 });
  const soft = useRef({ held: false, since: 0, fired: 0 });

  useEffect(() => {
    if (!enabled) return;

    const emitDir = (dir: Dir): void =>
      sendRef.current(dir === 'left' ? { type: 'left' } : { type: 'right' });

    // Fire the tap now (zero-frame latency) and let the poll drive the repeat.
    const pressHoriz = (dir: Dir): void => {
      const h = horiz.current;
      h[dir] = true;
      h.dir = dir; // last key pressed wins
      h.since = now();
      h.fired = 1;
      emitDir(dir);
    };
    const releaseHoriz = (dir: Dir): void => {
      const h = horiz.current;
      h[dir] = false;
      if (h.dir !== dir) return;
      const other: Dir = dir === 'left' ? 'right' : 'left';
      if (h[other]) {
        h.dir = other; // hand control back to the still-held opposite (fresh DAS)
        h.since = now();
        h.fired = 1;
        emitDir(other);
      } else {
        h.dir = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (isTypingTarget(e.target)) return;
      const g = classify(e.key);
      if (!g) return;
      if (scrolls(e.key)) e.preventDefault();
      if (e.repeat) return; // OS auto-repeat ignored; we own the cadence
      switch (g) {
        case 'left':
          pressHoriz('left');
          break;
        case 'right':
          pressHoriz('right');
          break;
        case 'soft':
          soft.current = { held: true, since: now(), fired: 1 };
          sendRef.current({ type: 'softDrop' });
          break;
        case 'rotateCw':
          sendRef.current({ type: 'rotateCw' });
          break;
        case 'rotateCcw':
          sendRef.current({ type: 'rotateCcw' });
          break;
        case 'hold':
          sendRef.current({ type: 'hold' });
          break;
        case 'hard':
          hardRef.current?.();
          sendRef.current({ type: 'hardDrop' });
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      const g = classify(e.key);
      if (g === 'left') releaseHoriz('left');
      else if (g === 'right') releaseHoriz('right');
      else if (g === 'soft') soft.current.held = false;
    };

    let raf = 0;
    const poll = (): void => {
      const t = now();
      const h = horiz.current;
      if (h.dir) {
        const r = catchUp(h.fired, t - h.since, MOVE_REPEAT);
        h.fired = r.firedCount;
        const action: Action = h.dir === 'left' ? { type: 'left' } : { type: 'right' };
        for (let i = 0; i < r.fires; i++) sendRef.current(action);
      }
      const s = soft.current;
      if (s.held) {
        const r = catchUp(s.fired, t - s.since, SOFT_DROP_REPEAT);
        s.fired = r.firedCount;
        for (let i = 0; i < r.fires; i++) sendRef.current({ type: 'softDrop' });
      }
      raf = requestAnimationFrame(poll);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    raf = requestAnimationFrame(poll);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      cancelAnimationFrame(raf);
      horiz.current = { left: false, right: false, dir: null, since: 0, fired: 0 };
      soft.current = { held: false, since: 0, fired: 0 };
    };
  }, [enabled]);
}
