import { describe, expect, it } from 'vitest';

import {
  BOARD_SIZE,
  FRAMES,
  SEATS,
  createInitialBoard,
  idx,
  isCorner,
  isPlayable,
  isPromotionSquare,
  kingSquare,
} from './board.js';
import type { Color, PieceKind } from './board.js';

describe('board mask', () => {
  it('removes exactly 36 corner squares (9 per corner)', () => {
    let removed = 0;
    let playable = 0;
    for (let y = 0; y < BOARD_SIZE; y++) {
      for (let x = 0; x < BOARD_SIZE; x++) {
        if (isPlayable(x, y)) playable++;
        else removed++;
      }
    }
    expect(removed).toBe(36);
    expect(playable).toBe(196 - 36);
  });

  it('marks each 3x3 corner block as removed', () => {
    const corners = [
      [0, 0],
      [11, 0],
      [0, 11],
      [11, 11],
    ];
    for (const [cx, cy] of corners) {
      let count = 0;
      for (let dx = 0; dx < 3; dx++) {
        for (let dy = 0; dy < 3; dy++) {
          expect(isCorner(cx! + dx, cy! + dy)).toBe(true);
          expect(isPlayable(cx! + dx, cy! + dy)).toBe(false);
          count++;
        }
      }
      expect(count).toBe(9);
    }
  });

  it('keeps the central cross arms playable', () => {
    // Edge midpoints of each arm.
    expect(isPlayable(3, 0)).toBe(true); // red back-rank corner-adjacent
    expect(isPlayable(10, 0)).toBe(true);
    expect(isPlayable(0, 3)).toBe(true); // blue back-rank corner-adjacent
    expect(isPlayable(0, 10)).toBe(true);
    expect(isPlayable(6, 6)).toBe(true); // centre
    expect(isPlayable(7, 7)).toBe(true);
  });
});

describe('initial setup', () => {
  const board = createInitialBoard();

  it('places 64 pieces, 16 per army', () => {
    const counts: Record<Color, number> = { red: 0, blue: 0, yellow: 0, green: 0 };
    let total = 0;
    for (const sq of board) {
      if (sq) {
        counts[sq.color]++;
        total++;
      }
    }
    expect(total).toBe(64);
    for (const color of SEATS) expect(counts[color]).toBe(16);
  });

  it('gives each army 8 pawns and the standard back rank', () => {
    for (const color of SEATS) {
      const kinds: Record<PieceKind, number> = { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 };
      for (const sq of board) if (sq && sq.color === color) kinds[sq.kind]++;
      expect(kinds).toEqual({ k: 1, q: 1, r: 2, b: 2, n: 2, p: 8 });
    }
  });

  it('puts kings at the expected squares (rotationally symmetric)', () => {
    expect(kingSquare(board, 'red')).toEqual({ x: 7, y: 0 });
    expect(kingSquare(board, 'blue')).toEqual({ x: 0, y: 6 });
    expect(kingSquare(board, 'yellow')).toEqual({ x: 6, y: 13 });
    expect(kingSquare(board, 'green')).toEqual({ x: 13, y: 7 });
  });

  it('puts each queen on the king\'s left', () => {
    // Red: king (7,0), queen (6,0); Yellow mirrored: king (6,13), queen (7,13).
    expect(board[idx(6, 0)]).toMatchObject({ kind: 'q', color: 'red' });
    expect(board[idx(7, 13)]).toMatchObject({ kind: 'q', color: 'yellow' });
    expect(board[idx(0, 7)]).toMatchObject({ kind: 'q', color: 'blue' });
    expect(board[idx(13, 6)]).toMatchObject({ kind: 'q', color: 'green' });
  });

  it('lays Red back rank R N B Q K B N R from x=3..10', () => {
    const expected: PieceKind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let i = 0; i < 8; i++) {
      expect(board[idx(3 + i, 0)]).toMatchObject({ kind: expected[i], color: 'red' });
      expect(board[idx(3 + i, 1)]).toMatchObject({ kind: 'p', color: 'red' });
    }
  });

  it('all initial pieces are unmoved', () => {
    for (const sq of board) if (sq) expect(sq.hasMoved).toBe(false);
  });
});

describe('promotion ranks (chosen rule: 11th rank in travel direction)', () => {
  it('is y=10 for Red, y=3 for Yellow, x=10 for Blue, x=3 for Green', () => {
    expect(isPromotionSquare('red', 7, 10)).toBe(true);
    expect(isPromotionSquare('red', 7, 9)).toBe(false);
    expect(isPromotionSquare('red', 7, 13)).toBe(false); // far edge, not the 11th rank
    expect(isPromotionSquare('yellow', 7, 3)).toBe(true);
    expect(isPromotionSquare('blue', 10, 6)).toBe(true);
    expect(isPromotionSquare('green', 3, 7)).toBe(true);
  });

  it('promotion ranks are rotationally consistent', () => {
    // Rotation r(x,y) = (13 - y, x) cycles Red->Green->Yellow->Blue.
    const onPromoLine = (color: Color, pt: { x: number; y: number }): boolean =>
      isPromotionSquare(color, pt.x, pt.y);
    expect(onPromoLine('red', { x: 7, y: 10 })).toBe(true);
    const rotated = { x: 13 - 10, y: 7 }; // (3,7)
    expect(onPromoLine('green', rotated)).toBe(true);
  });
});

describe('frames', () => {
  it('right is the negation of left for every army', () => {
    for (const color of SEATS) {
      const f = FRAMES[color];
      // Use === so that +0 and -0 compare equal (they are the same direction).
      expect(f.right.x === -f.left.x && f.right.y === -f.left.y).toBe(true);
    }
  });
});
