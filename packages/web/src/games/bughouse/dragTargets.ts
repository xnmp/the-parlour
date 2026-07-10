import { canDropAt } from './dropRules';

/** What's being dragged, in the shape the click-to-move/click-to-drop state
 * machine already uses (see Bughouse.tsx's `Selection`). Only the fields
 * `computeDropTargets` actually reads. */
export type DragSelection =
  | { kind: 'square'; boardIdx: 0 | 1; square: string }
  | { kind: 'pocket'; piece: string }
  | null;

/**
 * Pure: which squares on `boardIdx` currently accept a drop for `selection`.
 * Mirrors the click-to-move/click-to-drop legality exactly, so drag-and-drop
 * shares one source of truth with click:
 *  - a selected board piece: reuses the caller's already-computed legal
 *    destinations (chess.js move legality — not duplicated here);
 *  - a selected pocket piece: every empty, rank-legal square, via the same
 *    `canDropAt` pre-check the click path uses.
 */
export function computeDropTargets(
  selection: DragSelection,
  boardIdx: 0 | 1,
  fen: string,
  allSquares: readonly string[],
  squareLegalTargets: ReadonlySet<string>,
): ReadonlySet<string> {
  if (!selection) return EMPTY;
  if (selection.kind === 'square') {
    return selection.boardIdx === boardIdx ? squareLegalTargets : EMPTY;
  }
  return new Set(allSquares.filter((sq) => canDropAt(fen, selection.piece, sq)));
}

const EMPTY: ReadonlySet<string> = new Set();
