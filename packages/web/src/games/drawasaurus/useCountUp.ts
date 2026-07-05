import { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from './useReducedMotion';

function easeOutCubic(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - clamped) ** 3;
}

/**
 * Pure: the displayed value `elapsedMs` into a `durationMs` count-up from 0
 * toward `target` (works for negative targets too — the drawer can score
 * -5). Eased so the count settles rather than ticking linearly.
 */
export function countUpValue(target: number, elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return target;
  // `+ 0` normalizes a `-0` result (e.g. a negative target at t=0) to `0`.
  return Math.round(target * easeOutCubic(elapsedMs / durationMs)) + 0;
}

/**
 * Animates 0 -> `target` over `durationMs`, via requestAnimationFrame (a
 * genuine external clock — not state synchronization). Callers reset the
 * animation by remounting with a fresh `key` (e.g. per reveal turn), rather
 * than this hook watching for target changes itself.
 */
export function useCountUp(target: number, durationMs = 700): number {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(() => (reduced ? target : 0));

  useEffect(() => {
    if (reduced) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      const elapsed = now - start;
      setValue(countUpValue(target, elapsed, durationMs));
      if (elapsed < durationMs) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // Deliberately mount-only: see docstring — reset via a fresh `key` instead.
  }, []);

  return value;
}
