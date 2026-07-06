import type { CSSProperties, ReactElement } from 'react';
import type { PieceColor, PieceType } from './moves';

/**
 * Hand-tuned piece set: one consistent 2px stroke weight and rounded joins
 * across every piece, silhouettes filled in the side's own ink so they read
 * at a glance (bone paper vs. dark ink), same spirit as GameIcon's marks.
 */

const BASE = <rect x="10" y="35" width="25" height="4" rx="1.4" />;

const SHAPES: Record<PieceType, ReactElement> = {
  p: (
    <>
      <circle cx="22.5" cy="13" r="5" />
      <path d="M17.5 33c0-9 2-13.5 5-14.5 3 1 5 5.5 5 14.5z" />
      {BASE}
    </>
  ),
  n: (
    <>
      <path
        d="M27 33c.3-5.6-1.4-8.7-5-10 2.6-2.6 3.2-6.7.6-9.6-1.4-1.5-3.6-1.6-4.8-.3l-3.7 4.3c-1 1.2-.9 2.7.3 3.5l-1.8 2.4c-.9 1.3.1 2.9 1.7 2.6l1-.2-.2 7.3z"
      />
      <circle cx="19.6" cy="16.4" r="1" fill="var(--piece-stroke)" />
      {BASE}
    </>
  ),
  b: (
    <>
      <circle cx="22.5" cy="9" r="2.4" />
      <path d="M22.5 13c5.4 3.4 5.6 12 2 20h-6c-3.6-8-3.4-16.6 4-20z" />
      <path d="M18 22.5l9 4.6" fill="none" />
      {BASE}
    </>
  ),
  r: (
    <>
      <path d="M13 19v-6h4v3h4v-3h4v3h4v-3h4v6H13z" />
      <path d="M15 19l-1.4 14h18.8L31 19z" />
      {BASE}
    </>
  ),
  q: (
    <>
      <circle cx="14" cy="16" r="2" />
      <circle cx="19" cy="11.5" r="2" />
      <circle cx="22.5" cy="9.5" r="2.2" />
      <circle cx="26" cy="11.5" r="2" />
      <circle cx="31" cy="16" r="2" />
      <path d="M17 33c0-9.5 2.4-15.5 5.5-16.5 3.1 1 5.5 7 5.5 16.5z" />
      {BASE}
    </>
  ),
  k: (
    <>
      <path d="M22.5 5v7.4M19.2 8.7h6.6" fill="none" />
      <path d="M16.5 33c0-9.5 2.6-15.5 6-17 3.4 1.5 6 7.5 6 17z" />
      <path d="M16.7 24.5h11.6" fill="none" />
      {BASE}
    </>
  ),
};

interface PieceGlyphProps {
  type: PieceType;
  color: PieceColor;
  className?: string;
}

/** A single piece, in its own color, at whatever size the container gives it. */
export function PieceGlyph({ type, color, className }: PieceGlyphProps) {
  // --ink*/--paper* now hold LIGHT/DARK values respectively (theme flip), so
  // white pieces fill from the ink family and black pieces from the paper
  // family — the inverse of the token names' old (dark-theme) polarity.
  const fill = color === 'w' ? 'var(--ink-2)' : 'var(--paper)';
  const stroke = color === 'w' ? 'var(--paper-dim)' : 'var(--ink-3)';
  return (
    <svg
      className={className}
      viewBox="0 0 45 45"
      width="100%"
      height="100%"
      aria-hidden="true"
      style={{ display: 'block', '--piece-stroke': stroke } as CSSProperties}
    >
      <g fill={fill} stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        {SHAPES[type]}
      </g>
    </svg>
  );
}

/** e.g. "wP", "bK" — used for the `data-piece` attribute the design calls for. */
export function pieceCode(type: PieceType, color: PieceColor): string {
  return `${color}${type.toUpperCase()}`;
}

export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};
