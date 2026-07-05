/**
 * Per-game accent hue. Every table on the wall gets its own candy colour,
 * cycled deterministically by its position in the lobby order so a game's
 * card, its glow, and its room stage all agree. Returns a `var(--token)`
 * string ready to drop into a `--accent` custom property.
 */
import type { GameId } from '@parlour/shared';
import { orderedGameIds } from '../lib/metas';

const CANDY = ['--brass', '--coral', '--teal', '--cobalt', '--grape', '--tangerine'] as const;

export function gameAccent(id: GameId): string {
  const i = orderedGameIds.indexOf(id);
  const token = CANDY[(i < 0 ? 0 : i) % CANDY.length]!;
  return `var(${token})`;
}
