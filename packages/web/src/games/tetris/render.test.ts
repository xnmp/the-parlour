import { describe, expect, it } from 'vitest';
import { cellAt, columnsOf, ghostCells } from './render';

describe('ghostCells', () => {
  it('projects the piece straight down by the drop delta', () => {
    const cells = [
      [3, 1],
      [4, 1],
      [5, 1],
      [4, 2],
    ] as const;
    expect(ghostCells(cells, 1, 18)).toEqual([
      { x: 3, y: 18 },
      { x: 4, y: 18 },
      { x: 5, y: 18 },
      { x: 4, y: 19 },
    ]);
  });

  it('is the identity when the piece is already grounded (delta 0)', () => {
    const cells = [[0, 20]] as const;
    expect(ghostCells(cells, 20, 20)).toEqual([{ x: 0, y: 20 }]);
  });
});

describe('cellAt', () => {
  const board = ['..........', 'IIII......', '.GG.......'];

  it('reads known piece and garbage characters', () => {
    expect(cellAt(board, 0, 1)).toBe('I');
    expect(cellAt(board, 1, 2)).toBe('G');
  });

  it('treats dots as empty', () => {
    expect(cellAt(board, 0, 0)).toBeNull();
    expect(cellAt(board, 0, 2)).toBeNull();
  });

  it('is null-safe for out-of-range and malformed rows', () => {
    expect(cellAt(board, -1, 1)).toBeNull();
    expect(cellAt(board, 99, 1)).toBeNull();
    expect(cellAt(board, 0, 99)).toBeNull();
    expect(cellAt(['ab'], 0, 0)).toBeNull(); // unknown chars → empty
  });
});

describe('columnsOf', () => {
  it('returns the distinct occupied columns', () => {
    expect(
      columnsOf([
        [4, 0],
        [4, 1],
        [5, 1],
        [4, 2],
      ]).sort((a, b) => a - b),
    ).toEqual([4, 5]);
  });
});
