import type { Coord } from '@parlour/games/chess4/board.js';
import { key } from '@parlour/games/chess4/board.js';
import type { View } from '@parlour/games/chess4/engine.js';

/** True when both coords name the same cell (or both are absent). */
export function sameSquare(a: Coord | null, b: Coord | null): boolean {
  return !!a && !!b && a.x === b.x && a.y === b.y;
}

/**
 * Which square's legal-move dots should currently be shown. An explicit
 * selection (from a click, or a drag-in-progress — dragstart selects its
 * origin square the same way a click does) always wins; absent one, hovering
 * a square that has legal moves previews it, but only while the viewer can
 * act — mirrors chess/Board.tsx's `activeSquare` derivation.
 */
export function activePreviewSquare(
  selected: Coord | null,
  hovered: Coord | null,
  canAct: boolean,
  legalMoves: View['legalMoves'],
): Coord | null {
  if (selected) return selected;
  if (!canAct || !hovered) return null;
  return legalMoves[key(hovered.x, hovered.y)] ? hovered : null;
}
