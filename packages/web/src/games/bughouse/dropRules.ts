import { parseFenPlacement } from './boardGeometry';

/**
 * Client-side pre-check for a pocket drop. Mirrors the two rules `rules.ts`
 * (`applyDrop`) checks before anything else — empty square, and no pawns on
 * the back ranks — so the UI can reject an obviously illegal drop without a
 * round trip. The server remains authoritative for everything else (whose
 * turn it is, self-check).
 */
export function canDropAt(fen: string, piece: string, square: string): boolean {
  const board = parseFenPlacement(fen);
  if (board.has(square)) return false;
  if (piece === 'p' && (square[1] === '1' || square[1] === '8')) return false;
  return true;
}
