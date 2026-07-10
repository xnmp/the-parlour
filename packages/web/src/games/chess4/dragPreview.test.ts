import { describe, expect, it } from 'vitest';
import type { Coord } from '@parlour/games/chess4/board.js';
import type { View } from '@parlour/games/chess4/engine.js';
import { activePreviewSquare, sameSquare } from './dragPreview';

const a: Coord = { x: 1, y: 2 };
const b: Coord = { x: 3, y: 4 };

function legalMovesFor(...coords: Coord[]): View['legalMoves'] {
  const out: View['legalMoves'] = {};
  for (const c of coords) out[`${c.x},${c.y}`] = [];
  return out;
}

describe('sameSquare', () => {
  it('is true for matching coords', () => {
    expect(sameSquare(a, { x: 1, y: 2 })).toBe(true);
  });

  it('is false when either side is null', () => {
    expect(sameSquare(null, a)).toBe(false);
    expect(sameSquare(a, null)).toBe(false);
    expect(sameSquare(null, null)).toBe(false);
  });

  it('is false for differing coords', () => {
    expect(sameSquare(a, b)).toBe(false);
  });
});

describe('activePreviewSquare', () => {
  it('prefers an explicit selection over hover', () => {
    expect(activePreviewSquare(a, b, true, legalMovesFor(a, b))).toEqual(a);
  });

  it('falls back to a hovered square with legal moves when nothing is selected', () => {
    expect(activePreviewSquare(null, b, true, legalMovesFor(b))).toEqual(b);
  });

  it('ignores hover when the viewer cannot act', () => {
    expect(activePreviewSquare(null, b, false, legalMovesFor(b))).toBeNull();
  });

  it('ignores a hovered square with no legal moves (not your piece)', () => {
    expect(activePreviewSquare(null, b, true, legalMovesFor(a))).toBeNull();
  });

  it('returns null when nothing is selected or hovered', () => {
    expect(activePreviewSquare(null, null, true, legalMovesFor(a))).toBeNull();
  });
});
