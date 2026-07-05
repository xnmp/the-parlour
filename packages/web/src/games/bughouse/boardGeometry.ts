/**
 * Pure board geometry & FEN parsing — no chess.js, no React. Shared by
 * rendering (squares, colors, piece placement) and the client-side drop
 * pre-check. Also the single source of truth for this game's data-testid
 * naming, so the UI and any e2e tests agree on one scheme.
 */

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
type FileLetter = (typeof FILES)[number];

export type BoardIdx = 0 | 1;

/** True for a dark square under standard chess coloring (a1 is dark). */
export function isDarkSquare(square: string): boolean {
  const file = FILES.indexOf(square[0] as FileLetter) + 1;
  const rank = Number(square[1]);
  return (file + rank) % 2 === 0;
}

/**
 * The 64 squares in row-major screen order (top-left to bottom-right) for a
 * board whose bottom edge shows `bottom`'s pieces nearest the viewer.
 */
export function squaresForOrientation(bottom: 'w' | 'b'): string[] {
  const ranks = bottom === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files = bottom === 'w' ? FILES : ([...FILES].reverse() as readonly FileLetter[]);
  const squares: string[] = [];
  for (const r of ranks) for (const f of files) squares.push(`${f}${r}`);
  return squares;
}

export interface PlacedPiece {
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  color: 'w' | 'b';
}

/** Parse a FEN's piece-placement field into a square -> piece map. Pure. */
export function parseFenPlacement(fen: string): Map<string, PlacedPiece> {
  const placement = fen.split(' ')[0] ?? '';
  const rows = placement.split('/');
  const map = new Map<string, PlacedPiece>();
  rows.forEach((row, i) => {
    const rank = 8 - i;
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) {
        file += Number(ch);
        continue;
      }
      const color: 'w' | 'b' = ch === ch.toUpperCase() ? 'w' : 'b';
      const type = ch.toLowerCase() as PlacedPiece['type'];
      map.set(`${FILES[file]}${rank}`, { type, color });
      file += 1;
    }
  });
  return map;
}

/** The square holding `color`'s king in `fen`, or null if somehow absent. */
export function findKingSquare(fen: string, color: 'w' | 'b'): string | null {
  const board = parseFenPlacement(fen);
  for (const [square, piece] of board) {
    if (piece.type === 'k' && piece.color === color) return square;
  }
  return null;
}

// --- data-testid builders — the single source of truth for test hooks -------

export const boardTestId = (boardIdx: BoardIdx): string => `bughouse-board-${boardIdx}`;

export const squareTestId = (boardIdx: BoardIdx, square: string): string =>
  `bughouse-${boardIdx}-square-${square}`;

export const pocketTestId = (seat: number, piece: string): string => `bughouse-pocket-${seat}-${piece}`;

export const turnTestId = (boardIdx: BoardIdx): string => `bughouse-turn-${boardIdx}`;

export const RESIGN_TEST_ID = 'bughouse-resign';
export const RESULT_TEST_ID = 'bughouse-result';
