import { describe, expect, it } from 'vitest';
import { computeDropTargets } from './dragTargets';

// Standard start position, white to move.
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const ALL_SQUARES = ['a1', 'a3', 'e4', 'e8'];

describe('computeDropTargets', () => {
  it('returns nothing when nothing is selected', () => {
    expect(computeDropTargets(null, 0, START_FEN, ALL_SQUARES, new Set())).toEqual(new Set());
  });

  it('reuses the caller-supplied legal-target set for a selected board square, on its own board', () => {
    const legal = new Set(['e4', 'e3']);
    expect(computeDropTargets({ kind: 'square', boardIdx: 0, square: 'e2' }, 0, START_FEN, ALL_SQUARES, legal)).toBe(
      legal,
    );
  });

  it('returns nothing for a selected board square on the other board', () => {
    const legal = new Set(['e4', 'e3']);
    expect(
      computeDropTargets({ kind: 'square', boardIdx: 0, square: 'e2' }, 1, START_FEN, ALL_SQUARES, legal),
    ).toEqual(new Set());
  });

  it('computes drop squares for a selected pocket piece via canDropAt (occupied squares excluded)', () => {
    const result = computeDropTargets({ kind: 'pocket', piece: 'n' }, 0, START_FEN, ALL_SQUARES, new Set());
    // a1/e8 are occupied on the start position; a3/e4 are empty.
    expect(result).toEqual(new Set(['a3', 'e4']));
  });

  it('excludes back-rank squares for a pocket pawn', () => {
    const result = computeDropTargets({ kind: 'pocket', piece: 'p' }, 0, START_FEN, ['a3', 'e4', 'a8'], new Set());
    expect(result).toEqual(new Set(['a3', 'e4']));
  });
});
