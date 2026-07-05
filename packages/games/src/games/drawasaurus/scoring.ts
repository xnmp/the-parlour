import { DRAW_MS } from './constants.js';

/**
 * Scoring formulas — docs/games/drawasaurus.md "Scoring", fitted to
 * live-observed data from the real site.
 */

const GUESSER_BASE = 10;
const GUESSER_BONUS_MAX = 40;
const DRAWER_ZERO_PENALTY = -5;
const DRAWER_SCALE = 47;
const DRAWER_OFFSET = -5;

/**
 * Guesser score on a correct guess: `10 + round(40 * timeLeft/90)`. An
 * instant guess (full 90s left) scores ~50; a buzzer-beater (0s left)
 * scores the floor of 10. `timeLeftMs` is clamped to `[0, DRAW_MS]`.
 */
export function guesserPoints(timeLeftMs: number): number {
  const clamped = Math.min(DRAW_MS, Math.max(0, timeLeftMs));
  const ratio = clamped / DRAW_MS;
  return GUESSER_BASE + Math.round(GUESSER_BONUS_MAX * ratio);
}

/**
 * Drawer score when the drawing phase ends: 0 correct guessers scores a
 * flat -5; otherwise `round(47 * correct/eligible) - 5` (fits 5/6 -> +34,
 * 6/6 -> +42). `eligibleGuessers` is every other player present at turn
 * start.
 */
export function drawerPoints(correctGuessers: number, eligibleGuessers: number): number {
  if (correctGuessers <= 0 || eligibleGuessers <= 0) return DRAWER_ZERO_PENALTY;
  const ratio = correctGuessers / eligibleGuessers;
  return Math.round(DRAWER_SCALE * ratio) + DRAWER_OFFSET;
}
