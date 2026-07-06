/**
 * Hand-tuned single-stroke chess piece silhouettes — the same six shapes
 * (pawn, knight, bishop, rook, queen, king) used for on-board pieces and
 * pocket badges. No unicode glyphs, per the design bar.
 *
 * Path data lives here, once, so both the React glyph (`pieces.tsx`) and the
 * plain-DOM "pocket slide" ghost (`pocketFlight.ts`) render identical shapes
 * without duplicating the art.
 */

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

/** Shared plinth every piece stands on. */
export const BASE_RECT = { x: 9, y: 37, width: 27, height: 4, rx: 1.2 } as const;

/** The body silhouette for each piece type, viewBox `0 0 45 45`. */
export const BODY_D: Record<PieceType, string> = {
  p: 'M22.5 19c4 0 7 4 7 9v9h-14v-9c0-5 3-9 7-9z',
  r: 'M13 37 L13 18 L13 13 L17 13 L17 18 L20.5 18 L20.5 13 L24.5 13 L24.5 18 L28 18 L28 13 L32 13 L32 18 L32 37 Z',
  b: 'M22.5 15c3.2 3 5.6 7.6 5.6 12 0 3.7-1 6.5-2.2 10h-6.8c-1.2-3.5-2.2-6.3-2.2-10 0-4.4 2.4-9 5.6-12z',
  n: 'M14 37v-3.8c0-2.7 1.3-5 3.6-6.4-1.3-1.4-1.7-3.3-.9-5.2C17.6 19 20 17 23 16c.3-1 1.3-1.7 2.3-1.4 1 .3 1.5 1.3 1.3 2.3 2.5.6 4.6 2.3 5.6 4.6.7 1.6.6 3.3-.2 4.7 1.7.9 2.9 2.7 2.9 4.8v6h-20z',
  q: 'M15 37 L17.5 19.5 L27.5 19.5 L30 37 Z',
  k: 'M15 37 L18 20 L27 20 L30 37 Z',
};

/** Small contrasting stroke details layered over the body (bishop slit, king's cross). */
export const DETAIL_D: Partial<Record<PieceType, string[]>> = {
  b: ['M19 21.5 L26 18.5'],
  k: ['M22.5 8 L22.5 15', 'M19.3 11.4 L25.7 11.4'],
};

/** Round accents: pawn head, bishop head + finial, knight eye, queen's crown balls. */
export const HEAD_CIRCLES: Partial<Record<PieceType, { cx: number; cy: number; r: number }[]>> = {
  p: [{ cx: 22.5, cy: 14, r: 5 }],
  b: [
    { cx: 22.5, cy: 11, r: 3.4 },
    { cx: 22.5, cy: 7, r: 1.5 },
  ],
  q: [
    { cx: 14, cy: 15.5, r: 2.1 },
    { cx: 18.5, cy: 12, r: 2.1 },
    { cx: 22.5, cy: 10.4, r: 2.1 },
    { cx: 26.5, cy: 12, r: 2.1 },
    { cx: 31, cy: 15.5, r: 2.1 },
  ],
};

export const EYE = { cx: 27, cy: 17.5, r: 1 };

/** Renders a piece as a raw SVG markup string (for the ghost DOM clone during the pocket-slide flourish). */
export function pieceSvgMarkup(piece: PieceType, color: PieceColor, size: number): string {
  // --ink*/--paper* now hold LIGHT/DARK values respectively (theme flip), so
  // white pieces fill from the ink family and black pieces from the paper
  // family — the inverse of the token names' old (dark-theme) polarity.
  const fill = color === 'w' ? 'var(--ink-2)' : 'var(--paper)';
  const stroke = color === 'w' ? 'var(--paper-dim)' : 'var(--ink-3)';
  const heads = (HEAD_CIRCLES[piece] ?? [])
    .map((c) => `<circle cx="${c.cx}" cy="${c.cy}" r="${c.r}" />`)
    .join('');
  const details = (DETAIL_D[piece] ?? [])
    .map((d) => `<path d="${d}" fill="none" />`)
    .join('');
  const eye = piece === 'n' ? `<circle cx="${EYE.cx}" cy="${EYE.cy}" r="${EYE.r}" fill="${stroke}" stroke="none" />` : '';
  return (
    `<svg viewBox="0 0 45 45" width="${size}" height="${size}" aria-hidden="true">` +
    `<g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">` +
    `<rect x="${BASE_RECT.x}" y="${BASE_RECT.y}" width="${BASE_RECT.width}" height="${BASE_RECT.height}" rx="${BASE_RECT.rx}" />` +
    `${heads}<path d="${BODY_D[piece]}" />${details}` +
    `</g>${eye}</svg>`
  );
}
