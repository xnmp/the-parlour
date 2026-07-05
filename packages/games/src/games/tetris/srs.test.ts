import { describe, expect, it } from 'vitest';

import { tryRotate } from './field.js';
import type { Piece } from './pieces.js';
import { cells } from './pieces.js';
import { boardWith } from './testkit.js';

/** Sorted "x,y" cell keys for a piece — order-independent comparison. */
function cellKeys(piece: Piece): string[] {
  return cells(piece)
    .map(([x, y]) => `${x},${y}`)
    .sort();
}

describe('SRS wall kicks', () => {
  it('I-piece: vertical against the left wall kicks +2 into horizontal', () => {
    // I in the R state flush against column 0.
    const piece: Piece = { kind: 'I', x: -2, y: 5, rot: 1 };
    const rotated = tryRotate(boardWith([]), piece, 'cw');
    expect(rotated).not.toBeNull();
    expect(rotated).toMatchObject({ x: 0, y: 5, rot: 2 });
    expect(cellKeys(rotated!)).toEqual(['0,7', '1,7', '2,7', '3,7']);
  });

  it('I-piece: vertical against the right wall kicks -1 into horizontal', () => {
    const piece: Piece = { kind: 'I', x: 7, y: 5, rot: 1 };
    const rotated = tryRotate(boardWith([]), piece, 'cw');
    expect(rotated).toMatchObject({ x: 6, y: 5, rot: 2 });
    expect(cellKeys(rotated!)).toEqual(['6,7', '7,7', '8,7', '9,7']);
  });

  it('T-spin triple: CW rotation uses the 5th kick to drop 2 into the well', () => {
    // Blockers force offsets 1..4 to fail; only (-1,+2) succeeds.
    const board = boardWith([
      [5, 4],
      [4, 2],
    ]);
    const piece: Piece = { kind: 'T', x: 4, y: 2, rot: 0 };
    const rotated = tryRotate(board, piece, 'cw');
    expect(rotated).toMatchObject({ x: 3, y: 4, rot: 1 });
    expect(cellKeys(rotated!)).toEqual(['4,4', '4,5', '4,6', '5,5']);
  });

  it('T-piece: CW rotation kicks (-1,-1) around a corner obstruction', () => {
    const board = boardWith([
      [5, 5],
      [4, 5],
    ]);
    const piece: Piece = { kind: 'T', x: 4, y: 3, rot: 0 };
    const rotated = tryRotate(board, piece, 'cw');
    expect(rotated).toMatchObject({ x: 3, y: 2, rot: 1 });
    expect(cellKeys(rotated!)).toEqual(['4,2', '4,3', '4,4', '5,3']);
  });

  it('rejects a rotation with no legal kick', () => {
    // Box the T in on every side so all five offsets collide.
    const filled: [number, number][] = [];
    for (let x = 3; x <= 7; x++) for (let y = 1; y <= 5; y++) filled.push([x, y]);
    // Carve out only the T's current cells (rot 0 at x=4,y=2).
    const current = new Set(['5,2', '4,3', '5,3', '6,3']);
    const board = boardWith(filled.filter(([x, y]) => !current.has(`${x},${y}`)));
    const piece: Piece = { kind: 'T', x: 4, y: 2, rot: 0 };
    expect(tryRotate(board, piece, 'cw')).toBeNull();
  });

  it('O-piece rotation never displaces the piece', () => {
    const piece: Piece = { kind: 'O', x: 4, y: 5, rot: 0 };
    const rotated = tryRotate(boardWith([]), piece, 'cw');
    expect(cellKeys(rotated!)).toEqual(cellKeys(piece));
  });
});
