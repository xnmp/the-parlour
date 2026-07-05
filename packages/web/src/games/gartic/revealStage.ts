/**
 * Turns the engine's reveal cursor into "what should the theatre stage show
 * right now" — purely from the current view, no history required.
 *
 * The engine's cursor arithmetic (see gartic engine.ts `applyRevealNext`)
 * bundles two things into a single step: revealing the next chain item, and
 * — when that item was an album's last — advancing to the next album. That
 * means the *completed* album's final item is only ever visible via the
 * "i < cursor.album -> full chain" branch of the view, one tick after it was
 * actually revealed. `computeRevealStage` re-derives the intent — "which
 * album is on stage, and which of its items just arrived" — from `cursor`
 * alone, so the UI never needs to remember previous frames to animate the
 * right item.
 */
import type { AlbumItem, RevealCursor } from '@parlour/games/gartic/engine.js';

export interface RevealStage {
  /** Which album is currently on stage. */
  readonly albumIndex: number;
  /** That album's chain, as far as it has been revealed. */
  readonly chain: readonly AlbumItem[];
  /** Index within `chain` of the item that just arrived, or -1 if none has yet. */
  readonly freshIndex: number;
  /** True once every album has been fully revealed (only `finish` is legal). */
  readonly done: boolean;
}

export function computeRevealStage(
  cursor: RevealCursor,
  albums: readonly (readonly AlbumItem[])[],
  playerCount: number,
): RevealStage {
  if (cursor.step > 0) {
    const chain = albums[cursor.album] ?? [];
    return { albumIndex: cursor.album, chain, freshIndex: cursor.step - 1, done: false };
  }
  if (cursor.album === 0) {
    // Curtain hasn't risen yet — nothing revealed at all.
    return { albumIndex: 0, chain: [], freshIndex: -1, done: false };
  }
  // step === 0 and album > 0: the previous album just took its final item
  // and completed; the cursor has already moved on to the next (empty) one.
  const albumIndex = cursor.album - 1;
  const chain = albums[albumIndex] ?? [];
  return { albumIndex, chain, freshIndex: chain.length - 1, done: cursor.album >= playerCount };
}
