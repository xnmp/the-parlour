/**
 * Small motion hooks for the 7 Wonders UI. Kept local so the game folder is
 * self-contained (sibling games each keep their own copies). None of these
 * synchronise state — they read genuine external clocks (media query, rAF).
 */

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReduced(onChange: () => void): () => void {
  if (typeof matchMedia === 'undefined') return () => {};
  const mql = matchMedia(REDUCED_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function reducedSnapshot(): boolean {
  if (typeof matchMedia === 'undefined') return false;
  return matchMedia(REDUCED_QUERY).matches;
}

/** Live `prefers-reduced-motion` — gates the count-up and staged reveals. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, reducedSnapshot, () => false);
}

/**
 * Milliseconds elapsed since mount, driven by requestAnimationFrame — a real
 * external clock, not synchronised state. Stops ticking once `durationMs` is
 * reached. Under reduced motion it reports `durationMs` immediately, so every
 * time-derived value snaps to its final position.
 */
export function useElapsed(durationMs: number): number {
  const reduced = usePrefersReducedMotion();
  const [elapsed, setElapsed] = useState(() => (reduced ? durationMs : 0));
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  useEffect(() => {
    if (reducedRef.current) {
      setElapsed(durationMs);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      const e = now - start;
      setElapsed(Math.min(e, durationMs));
      if (e < durationMs) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // Mount-only: reset by remounting with a fresh `key` (e.g. per reveal).
  }, [durationMs]);

  return elapsed;
}

function easeOutCubic(t: number): number {
  const c = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - c) ** 3;
}

/**
 * Pure: the value shown `elapsedMs` into an eased count-up from 0 → `target`
 * over `durationMs`. Handles negative targets (military can score below zero).
 */
export function countUpValue(target: number, elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return target;
  if (elapsedMs <= 0) return 0;
  return Math.round(target * easeOutCubic(elapsedMs / durationMs)) + 0;
}
