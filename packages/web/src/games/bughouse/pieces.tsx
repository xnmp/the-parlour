import { BASE_RECT, BODY_D, DETAIL_D, EYE, HEAD_CIRCLES } from './pieceGlyphData';
import type { PieceColor, PieceType } from './pieceGlyphData';

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export const pieceName = (piece: PieceType): string => PIECE_NAMES[piece];

interface PieceGlyphProps {
  piece: PieceType;
  color: PieceColor;
  size?: number | string;
  className?: string;
}

/** A single hand-drawn chess piece — the same shape used on the board and in pockets. */
export function PieceGlyph({ piece, color, size = 40, className }: PieceGlyphProps) {
  // --ink*/--paper* now hold LIGHT/DARK values respectively (theme flip), so
  // white pieces fill from the ink family and black pieces from the paper
  // family — the inverse of the token names' old (dark-theme) polarity.
  const fill = color === 'w' ? 'var(--ink-2)' : 'var(--paper)';
  const stroke = color === 'w' ? 'var(--paper-dim)' : 'var(--ink-3)';
  return (
    <svg
      viewBox="0 0 45 45"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      style={{ display: 'block', flex: 'none' }}
    >
      <g fill={fill} stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        <rect x={BASE_RECT.x} y={BASE_RECT.y} width={BASE_RECT.width} height={BASE_RECT.height} rx={BASE_RECT.rx} />
        {(HEAD_CIRCLES[piece] ?? []).map((c, i) => (
          <circle key={i} cx={c.cx} cy={c.cy} r={c.r} />
        ))}
        <path d={BODY_D[piece]} />
        {(DETAIL_D[piece] ?? []).map((d, i) => (
          <path key={i} d={d} fill="none" />
        ))}
      </g>
      {piece === 'n' && <circle cx={EYE.cx} cy={EYE.cy} r={EYE.r} fill={stroke} stroke="none" />}
    </svg>
  );
}
