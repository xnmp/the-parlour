import type { Square } from './moves';

/**
 * Whether `square` is a legal drop target given the already-computed
 * targetInfo map (square -> isCapture) for the piece currently being
 * dragged. Pure — does not recompute legality, just reads the map.
 */
export function isLegalDropTarget(square: Square, targetInfo: ReadonlyMap<Square, boolean>): boolean {
  return targetInfo.has(square);
}
