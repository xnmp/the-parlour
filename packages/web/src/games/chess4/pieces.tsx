import type { DragEvent, ReactElement } from 'react';
import type { Color, PieceKind } from '@parlour/games/chess4/board.js';

/**
 * Hand-tuned line-art chess set — one shared stroke style (2px, round caps/
 * joins, no unicode glyphs), a common base/ground for every piece, and a
 * distinct top per kind. Colour comes entirely from CSS (`--pc`, set per
 * `data-color`/`data-gray` in Chess4.css) so one glyph set serves all four
 * armies plus the eliminated/gray treatment.
 */

export const PIECE_NAME: Record<PieceKind, string> = {
  k: 'King',
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
  p: 'Pawn',
};

export const ARMY_NAME: Record<Color, string> = {
  red: 'Red',
  blue: 'Blue',
  yellow: 'Yellow',
  green: 'Green',
};

/** Shared plinth every piece sits on. */
function Base(): ReactElement {
  return (
    <>
      <path d="M7.5 18.5h9l1.3 2.3H6.2z" />
      <path d="M6 20.8h12" />
    </>
  );
}

const TOPS: Record<PieceKind, ReactElement> = {
  p: (
    <>
      <circle cx="12" cy="7.6" r="2.5" />
      <path d="M9.7 17.4c-.5-3.2.8-5.7 2.3-7 1.5 1.3 2.8 3.8 2.3 7z" />
    </>
  ),
  n: (
    <>
      <path d="M8.1 17.6V13c0-2.9.9-5.2 2.5-6.6-.4-.7-.1-1.4.5-1.7.7-.3 1.4.1 1.6.9 1.9.1 3.5 1.5 3.9 3.5.3 1.5-.2 2.6-1.1 3.2.6.6.9 1.5.9 2.6v2.7z" />
      <circle cx="10.2" cy="8.5" r=".55" fill="var(--pc)" />
    </>
  ),
  b: (
    <>
      <circle cx="12" cy="5.1" r=".9" />
      <ellipse cx="12" cy="9.6" rx="2.6" ry="3.5" />
      <path d="M10.5 8.6l3 2.1" />
      <path d="M10.1 17.4c-.4-2.2.5-4.4 1.5-5.6M13.9 17.4c.4-2.2-.5-4.4-1.5-5.6" />
    </>
  ),
  r: (
    <>
      <path d="M7.4 9.4V7h2.1v1.1h1.5V7h2v1.1h1.5V7h2.1v2.4" />
      <path d="M7.7 9.4v8M16.3 9.4v8" />
    </>
  ),
  q: (
    <>
      <path d="M6.2 16.7l-1-7.6 2.7 2.5L12 6.9l4.1 4.7 2.7-2.5-1 7.6z" />
      <circle cx="6.2" cy="9.1" r=".85" />
      <circle cx="12" cy="6.9" r=".9" />
      <circle cx="17.8" cy="9.1" r=".85" />
    </>
  ),
  k: (
    <>
      <path d="M12 4.4v3M10.6 5.9h2.8" />
      <path d="M7.1 17.1l-.9-6.3 2.5 2.1L12 8.4l3.3 4.5 2.5-2.1-.9 6.3z" />
    </>
  ),
};

/** The bare glyph — no testid, no board wiring. Used wherever a piece icon is
 * decorative rather than a board occupant (the promotion picker). */
export function PieceSvg({ kind }: { kind: PieceKind }) {
  return (
    <svg
      className="chess4-piece__svg"
      viewBox="0 0 24 24"
      fill="var(--pc-fill)"
      stroke="var(--pc)"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {TOPS[kind]}
      <Base />
    </svg>
  );
}

interface PieceGlyphProps {
  x: number;
  y: number;
  kind: PieceKind;
  color: Color;
  gray: boolean;
  popped?: boolean;
  inCheck?: boolean;
  /** True while your turn's own piece can be picked up and dragged. */
  draggable?: boolean;
  /** True for the piece currently mid-drag — dims it in place. */
  lifted?: boolean;
  onDragStart?: (e: DragEvent) => void;
  onDragEnd?: () => void;
}

/** One piece, positioned by its parent square on the live board. */
export function PieceGlyph({
  x,
  y,
  kind,
  color,
  gray,
  popped = false,
  inCheck = false,
  draggable = false,
  lifted = false,
  onDragStart,
  onDragEnd,
}: PieceGlyphProps) {
  const cls = ['chess4-piece', popped && 'chess4-piece--pop', lifted && 'chess4-piece--lifted']
    .filter(Boolean)
    .join(' ');
  return (
    <span
      className={cls}
      data-testid={`chess4-piece-${x}-${y}`}
      data-color={color}
      data-kind={kind}
      data-gray={gray ? 'true' : undefined}
      title={`${gray ? `${ARMY_NAME[color]} (eliminated) ` : `${ARMY_NAME[color]} `}${PIECE_NAME[kind]}`}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      {inCheck && <span className="chess4-check-ring" aria-hidden="true" />}
      <PieceSvg kind={kind} />
    </span>
  );
}
