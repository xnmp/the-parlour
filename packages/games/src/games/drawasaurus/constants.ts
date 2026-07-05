/**
 * Turn/phase timings and round count — see docs/games/drawasaurus.md "Flow"
 * for the observed values these are fitted to.
 */

/** Every player draws once per round, for this many rounds. */
export const TOTAL_ROUNDS = 3;

/** Word-pick deadline. Timeout skips the turn (no scoring). */
export const CHOOSE_MS = 10_000;

/** Drawing phase length. */
export const DRAW_MS = 90_000;

/** Reveal interstitial between turns (word + score deltas). */
export const REVEAL_MS = 3_000;
