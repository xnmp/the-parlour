/**
 * Client-side auto-repeat timing (DAS/ARR) for the discrete, server-authoritative
 * inputs. The server has no notion of a held key, so we translate a held arrow
 * into a stream of discrete actions at guideline cadence:
 *
 *   fire #1 at press (t = 0)
 *   fire #2 at t = delayMs                 (the DAS charge)
 *   fire #k at t = delayMs + (k-2)·repeatMs (the ARR stream)
 *
 * Everything here is pure so the cadence can be unit-tested without a DOM.
 */

export interface RepeatConfig {
  /** Delay before the first auto-repeat (DAS). */
  readonly delayMs: number;
  /** Interval between auto-repeats (ARR); `0` disables repeat. */
  readonly repeatMs: number;
}

/** Horizontal movement: 170ms charge, then a brisk 40ms slide. */
export const MOVE_REPEAT: RepeatConfig = { delayMs: 170, repeatMs: 40 };

/** Soft drop: an even ~50ms drip while held (no separate charge). */
export const SOFT_DROP_REPEAT: RepeatConfig = { delayMs: 50, repeatMs: 50 };

/**
 * Total number of fires that should have occurred by `elapsedMs` after the
 * key went down. Always ≥ 1 once pressed (the immediate fire).
 */
export function firesDue(elapsedMs: number, cfg: RepeatConfig): number {
  if (elapsedMs < 0) return 0;
  let count = 1;
  if (cfg.repeatMs > 0 && elapsedMs >= cfg.delayMs) {
    count += Math.floor((elapsedMs - cfg.delayMs) / cfg.repeatMs) + 1;
  }
  return count;
}

/**
 * Reconcile a poll: given how many fires we've already emitted for this hold,
 * how many to emit now. Capped so a stalled frame (e.g. a backgrounded tab)
 * can't unleash a burst — excess repeats are dropped, not queued, and the
 * counter resyncs to "now".
 */
export function catchUp(
  firedCount: number,
  elapsedMs: number,
  cfg: RepeatConfig,
  cap = 4,
): { readonly fires: number; readonly firedCount: number } {
  const target = firesDue(elapsedMs, cfg);
  const needed = Math.max(0, target - firedCount);
  return { fires: Math.min(needed, cap), firedCount: target };
}
