import type { Rng } from '@parlour/shared';

/**
 * Letter-hint schedule — docs/games/drawasaurus.md "Hints": one random
 * unrevealed letter at 45s remaining; a second (distinct) one at 18s
 * remaining, but only for words of 8+ letters (spaces don't count as
 * letters, and are never blanked in the mask).
 */
export const HINT_1_REMAINING_MS = 45_000;
export const HINT_2_REMAINING_MS = 18_000;
export const HINT_2_MIN_LETTERS = 8;

/** Index positions of `word` that are letters (i.e. not the space in a multi-word entry). */
function letterPositions(word: string): number[] {
  const positions: number[] = [];
  for (let i = 0; i < word.length; i++) {
    if (word[i] !== ' ') positions.push(i);
  }
  return positions;
}

/** How many hints should be revealed by now, per the schedule above. */
function scheduledHintCount(word: string, remainingMs: number): number {
  let count = 0;
  if (remainingMs <= HINT_1_REMAINING_MS) count = 1;
  if (remainingMs <= HINT_2_REMAINING_MS && letterPositions(word).length >= HINT_2_MIN_LETTERS) {
    count = 2;
  }
  return count;
}

/**
 * Advances `revealed` (letter-position indices already shown) to match the
 * schedule for the current `remainingMs`, picking new random positions via
 * `rng`. Returns the same array reference when nothing changed, so callers
 * (tick) can tell whether state actually moved forward.
 */
export function nextHintIndices(
  word: string,
  revealed: readonly number[],
  remainingMs: number,
  rng: Rng,
): readonly number[] {
  const target = scheduledHintCount(word, remainingMs);
  if (target <= revealed.length) return revealed;

  const letters = letterPositions(word);
  let next = revealed;
  while (next.length < target) {
    const unrevealed = letters.filter((i) => !next.includes(i));
    if (unrevealed.length === 0) break;
    next = [...next, rng.pick(unrevealed)];
  }
  return next;
}

/** Guess mask: revealed letters in place, underscores otherwise, spaces preserved. */
export function buildHintMask(word: string, revealed: readonly number[]): string {
  return Array.from(word)
    .map((ch, i) => (ch === ' ' ? ' ' : revealed.includes(i) ? ch : '_'))
    .join('');
}
