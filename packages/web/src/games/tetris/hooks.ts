import { useEffect, useReducer, useRef } from 'react';

const RM_QUERY = '(prefers-reduced-motion: reduce)';

function reducedMatches(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia(RM_QUERY).matches;
}

/**
 * Live `prefers-reduced-motion`. Returned as a ref so event callbacks mounted
 * once (the onEvent subscription) always see the current value, plus a getter
 * for render-time reads. Kept dependency-free of React's store to stay simple.
 */
export function useReducedMotion(): { readonly current: boolean } {
  const ref = useRef(reducedMatches());
  const [, force] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mql = matchMedia(RM_QUERY);
    const onChange = (): void => {
      ref.current = mql.matches;
      force();
    };
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return ref;
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * A smoothly ticking elapsed clock. The server clock (`serverMs`) advances in
 * ~100ms broadcast steps; we rebase on every increase and interpolate against
 * the wall clock so the timer never stutters or ticks backward. Re-renders only
 * when the displayed second changes.
 */
export function useSmoothTime(serverMs: number, running: boolean): number {
  const base = useRef({ ms: serverMs, wall: now() });
  const [, force] = useReducer((n: number) => n + 1, 0);

  // Rebase on any forward jump from the authoritative clock (ref write during
  // render is safe — it feeds display only, like reading a clock).
  if (serverMs > base.current.ms) base.current = { ms: serverMs, wall: now() };

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let lastSec = -1;
    const loop = (): void => {
      const ms = base.current.ms + (now() - base.current.wall);
      const sec = Math.floor(ms / 1000);
      if (sec !== lastSec) {
        lastSec = sec;
        force();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  return base.current.ms + (running ? now() - base.current.wall : 0);
}

/** `mm:ss` for a duration in ms, tabular-friendly (always two-digit seconds). */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
