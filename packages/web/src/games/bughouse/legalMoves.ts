import { Chess } from 'chess.js';
import type { Square as ChessSquare } from 'chess.js';

export interface LegalDestination {
  to: string;
  /** True if reaching `to` from the selected square requires a promotion choice. */
  promotion: boolean;
}

/**
 * Legal destinations for the piece on `square`, per chess.js — client-side
 * move hints only. The server (via `rules.ts`) is the actual authority; this
 * merely tells the UI which squares to light up and whether a promotion
 * picker is needed.
 */
export function legalDestinations(fen: string, square: string): LegalDestination[] {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  let moves;
  try {
    moves = chess.moves({ square: square as ChessSquare, verbose: true });
  } catch {
    return [];
  }
  const byTo = new Map<string, boolean>();
  for (const m of moves) {
    byTo.set(m.to, byTo.get(m.to) === true || !!m.promotion);
  }
  return [...byTo.entries()].map(([to, promotion]) => ({ to, promotion }));
}
