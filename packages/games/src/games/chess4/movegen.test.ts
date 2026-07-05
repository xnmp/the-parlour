import { describe, expect, it } from 'vitest';

import type { Color } from './board.js';
import { at, idx } from './board.js';
import { canCapture, isAttacked, isInCheck, legalMovesForColor } from './movegen.js';
import { legalMovesFor } from './engine.js';
import { c, destinations, findMove, makeState } from './testkit.js';

// --- Pawn movement ----------------------------------------------------------

describe('pawn advance direction and double-step', () => {
  const cases: Array<{ color: Color; king: [number, number]; pawn: [number, number]; one: [number, number]; two: [number, number] }> = [
    { color: 'red', king: [3, 0], pawn: [7, 1], one: [7, 2], two: [7, 3] },
    { color: 'blue', king: [0, 6], pawn: [1, 7], one: [2, 7], two: [3, 7] },
    { color: 'yellow', king: [6, 13], pawn: [7, 12], one: [7, 11], two: [7, 10] },
    { color: 'green', king: [13, 7], pawn: [12, 6], one: [11, 6], two: [10, 6] },
  ];

  for (const t of cases) {
    it(`${t.color} pawn advances forward and may double-step from home`, () => {
      const state = makeState(
        [
          { x: t.king[0], y: t.king[1], kind: 'k', color: t.color },
          { x: t.pawn[0], y: t.pawn[1], kind: 'p', color: t.color, hasMoved: false },
        ],
        { turn: t.color },
      );
      const moves = legalMovesFor(state, c(t.pawn[0], t.pawn[1]));
      expect(destinations(moves)).toEqual(new Set([`${t.one[0]},${t.one[1]}`, `${t.two[0]},${t.two[1]}`]));
    });

    it(`${t.color} pawn cannot double-step when the far square is blocked`, () => {
      const state = makeState(
        [
          { x: t.king[0], y: t.king[1], kind: 'k', color: t.color },
          { x: t.pawn[0], y: t.pawn[1], kind: 'p', color: t.color, hasMoved: false },
          { x: t.two[0], y: t.two[1], kind: 'p', color: t.color },
        ],
        { turn: t.color },
      );
      expect(destinations(legalMovesFor(state, c(t.pawn[0], t.pawn[1])))).toEqual(
        new Set([`${t.one[0]},${t.one[1]}`]),
      );
    });

    it(`${t.color} pawn is fully blocked when the near square is occupied`, () => {
      const state = makeState(
        [
          { x: t.king[0], y: t.king[1], kind: 'k', color: t.color },
          { x: t.pawn[0], y: t.pawn[1], kind: 'p', color: t.color, hasMoved: false },
          { x: t.one[0], y: t.one[1], kind: 'n', color: t.color },
        ],
        { turn: t.color },
      );
      expect(legalMovesFor(state, c(t.pawn[0], t.pawn[1]))).toHaveLength(0);
    });
  }

  it('a moved pawn cannot double-step', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 4, kind: 'p', color: 'red', hasMoved: true },
      ],
      { turn: 'red' },
    );
    expect(destinations(legalMovesFor(state, c(7, 4)))).toEqual(new Set(['7,5']));
  });
});

describe('pawn diagonal captures', () => {
  it('red pawn captures on both forward diagonals but not straight ahead', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 3, kind: 'p', color: 'red' },
        { x: 6, y: 4, kind: 'p', color: 'blue' },
        { x: 8, y: 4, kind: 'n', color: 'yellow' },
        { x: 7, y: 4, kind: 'p', color: 'green' }, // directly ahead — not capturable
      ],
      { turn: 'red' },
    );
    const moves = legalMovesFor(state, c(7, 3));
    expect(destinations(moves)).toEqual(new Set(['6,4', '8,4']));
    expect(findMove(moves, c(7, 3), c(6, 4))?.capture).toBe(true);
  });
});

// --- Knights near removed corners -------------------------------------------

describe('knight geometry', () => {
  it('a central knight has all 8 moves', () => {
    const state = makeState(
      [
        { x: 3, y: 3, kind: 'k', color: 'red' },
        { x: 7, y: 7, kind: 'n', color: 'red' },
      ],
      { turn: 'red' },
    );
    expect(legalMovesFor(state, c(7, 7))).toHaveLength(8);
  });

  it('a knight at (3,3) drops the two moves that land in the removed corner', () => {
    const state = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red' },
        { x: 3, y: 3, kind: 'n', color: 'red' },
      ],
      { turn: 'red' },
    );
    const dests = destinations(legalMovesFor(state, c(3, 3)));
    // (2,1) and (1,2) are inside the bottom-left removed corner.
    expect(dests.has('2,1')).toBe(false);
    expect(dests.has('1,2')).toBe(false);
    expect(dests.size).toBe(6);
  });
});

// --- Sliding pieces & the void ----------------------------------------------

describe('sliding pieces', () => {
  it('a central rook reaches both full lines (26 squares)', () => {
    const state = makeState(
      [
        { x: 3, y: 3, kind: 'k', color: 'red' },
        { x: 6, y: 6, kind: 'r', color: 'red' },
      ],
      { turn: 'red' },
    );
    expect(legalMovesFor(state, c(6, 6))).toHaveLength(26);
  });

  it('a rook on the red back rank is walled off by the corner void', () => {
    const state = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red' },
        { x: 3, y: 0, kind: 'r', color: 'red' },
      ],
      { turn: 'red' },
    );
    const dests = destinations(legalMovesFor(state, c(3, 0)));
    expect(dests.has('2,0')).toBe(false); // into the void
    // up the file x=3: y=1..13 (13 squares); along the rank x=4..6 (king at 7 blocks)
    expect(dests.has('3,13')).toBe(true);
    expect(dests.has('6,0')).toBe(true);
    expect(dests.has('7,0')).toBe(false); // own king
  });
});

// --- Check detection --------------------------------------------------------

describe('check detection', () => {
  it('detects check from multiple distinct opponents', () => {
    const board = makeState(
      [
        { x: 7, y: 7, kind: 'k', color: 'red' },
        { x: 7, y: 0, kind: 'r', color: 'blue' }, // file check
        { x: 10, y: 10, kind: 'b', color: 'yellow' }, // diagonal check
      ],
      { turn: 'red' },
    ).board;
    expect(isInCheck(board, 'red', ['red', 'blue', 'yellow', 'green'])).toBe(true);
    expect(isAttacked(board, 7, 7, ['blue'])).toBe(true);
    expect(isAttacked(board, 7, 7, ['yellow'])).toBe(true);
    expect(isAttacked(board, 7, 7, ['green'])).toBe(false);
  });

  it('a pawn only gives check on its forward diagonals', () => {
    const board = makeState(
      [
        { x: 7, y: 7, kind: 'k', color: 'red' },
        { x: 8, y: 6, kind: 'p', color: 'yellow' }, // yellow moves -y: attacks (7,5),(9,5) not (7,7)
      ],
      { turn: 'red' },
    ).board;
    expect(isAttacked(board, 7, 7, ['yellow'])).toBe(false);
    // A yellow pawn at (8,8) attacks (7,7).
    const board2 = makeState(
      [
        { x: 7, y: 7, kind: 'k', color: 'red' },
        { x: 8, y: 8, kind: 'p', color: 'yellow' },
      ],
      { turn: 'red' },
    ).board;
    expect(isAttacked(board2, 7, 7, ['yellow'])).toBe(true);
  });
});

// --- Pins & double-check ----------------------------------------------------

describe('pins', () => {
  it('a pinned rook may only move along the pin line', () => {
    const state = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 3, kind: 'r', color: 'red' },
        { x: 7, y: 10, kind: 'r', color: 'blue' },
      ],
      { turn: 'red' },
    );
    const moves = legalMovesFor(state, c(7, 3));
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) expect(m.to.x).toBe(7); // never leaves file 7
    expect(findMove(moves, c(7, 3), c(7, 10))?.capture).toBe(true); // may take the pinner
    expect(findMove(moves, c(7, 3), c(6, 3))).toBeUndefined(); // sideways exposes king
  });
});

describe('double check', () => {
  it('only king moves are legal, and blocking/capturing one checker is illegal', () => {
    const state = makeState(
      [
        { x: 7, y: 7, kind: 'k', color: 'red' },
        { x: 7, y: 0, kind: 'r', color: 'blue' }, // file check
        { x: 4, y: 4, kind: 'b', color: 'green' }, // diagonal check
        { x: 4, y: 7, kind: 'r', color: 'red' }, // could capture bishop but that leaves the rook check
      ],
      { turn: 'red' },
    );
    const all = legalMovesForColor(state.board, 'red', ['red', 'blue', 'yellow', 'green'], null);
    expect(all.length).toBeGreaterThan(0);
    for (const m of all) expect(m.piece).toBe('k');
    expect(findMove(all, c(4, 7), c(4, 4))).toBeUndefined();
  });
});

// --- Living king may not be captured ---------------------------------------

describe('living king capture rule', () => {
  it('a rook stops in front of a living enemy king and cannot take it', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 7, kind: 'r', color: 'red' },
        { x: 7, y: 0, kind: 'k', color: 'blue' },
      ],
      { turn: 'red' },
    );
    const dests = destinations(legalMovesFor(state, c(7, 7)));
    expect(dests.has('7,1')).toBe(true); // reaches the square in front
    expect(dests.has('7,0')).toBe(false); // but not the king
  });

  it('once the king is gray it can be captured', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 7, kind: 'r', color: 'red' },
        { x: 7, y: 0, kind: 'k', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'yellow', 'green'], eliminationOrder: ['blue'] },
    );
    expect(destinations(legalMovesFor(state, c(7, 7))).has('7,0')).toBe(true);
    expect(canCapture(state.board[idx(7, 0)]!, 'red', ['red', 'yellow', 'green'])).toBe(true);
  });
});

// --- Castling ---------------------------------------------------------------

describe('castling', () => {
  const kingside: Array<{ color: Color; king: [number, number]; rook: [number, number]; dest: [number, number] }> = [
    { color: 'red', king: [7, 0], rook: [10, 0], dest: [9, 0] },
    { color: 'blue', king: [0, 6], rook: [0, 3], dest: [0, 4] },
    { color: 'yellow', king: [6, 13], rook: [3, 13], dest: [4, 13] },
    { color: 'green', king: [13, 7], rook: [13, 10], dest: [13, 9] },
  ];

  for (const t of kingside) {
    it(`${t.color} can castle king-side in its own orientation`, () => {
      const state = makeState(
        [
          { x: t.king[0], y: t.king[1], kind: 'k', color: t.color, hasMoved: false },
          { x: t.rook[0], y: t.rook[1], kind: 'r', color: t.color, hasMoved: false },
        ],
        { turn: t.color },
      );
      const m = findMove(legalMovesFor(state, c(t.king[0], t.king[1])), c(t.king[0], t.king[1]), c(t.dest[0], t.dest[1]));
      expect(m?.castle).toBe('king');
    });
  }

  it('red can castle queen-side and the rook lands correctly', () => {
    const state = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: false },
        { x: 3, y: 0, kind: 'r', color: 'red', hasMoved: false },
      ],
      { turn: 'red' },
    );
    const m = findMove(legalMovesFor(state, c(7, 0)), c(7, 0), c(5, 0));
    expect(m?.castle).toBe('queen');
    expect(m?.rookFrom).toEqual({ x: 3, y: 0 });
    // Queen-side rook jumps to the square the king crosses: (6,0).
    expect(m?.rookTo).toEqual({ x: 6, y: 0 });
  });

  it('cannot castle when a square between king and rook is occupied', () => {
    const state = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: false },
        { x: 10, y: 0, kind: 'r', color: 'red', hasMoved: false },
        { x: 9, y: 0, kind: 'b', color: 'red' },
      ],
      { turn: 'red' },
    );
    expect(findMove(legalMovesFor(state, c(7, 0)), c(7, 0), c(9, 0))).toBeUndefined();
  });

  it('cannot castle if the king or rook has already moved', () => {
    const movedRook = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: false },
        { x: 10, y: 0, kind: 'r', color: 'red', hasMoved: true },
      ],
      { turn: 'red' },
    );
    expect(findMove(legalMovesFor(movedRook, c(7, 0)), c(7, 0), c(9, 0))).toBeUndefined();

    const movedKing = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: true },
        { x: 10, y: 0, kind: 'r', color: 'red', hasMoved: false },
      ],
      { turn: 'red' },
    );
    expect(findMove(legalMovesFor(movedKing, c(7, 0)), c(7, 0), c(9, 0))).toBeUndefined();
  });

  it('cannot castle out of, through, or into check', () => {
    // Through-check: blue rook attacks (9,0), a square the king passes.
    const through = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: false },
        { x: 10, y: 0, kind: 'r', color: 'red', hasMoved: false },
        { x: 9, y: 5, kind: 'r', color: 'blue' },
      ],
      { turn: 'red' },
    );
    expect(findMove(legalMovesFor(through, c(7, 0)), c(7, 0), c(9, 0))).toBeUndefined();

    // Out-of-check: blue rook checks the king on its home square.
    const inCheck = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: false },
        { x: 10, y: 0, kind: 'r', color: 'red', hasMoved: false },
        { x: 7, y: 5, kind: 'r', color: 'blue' },
      ],
      { turn: 'red' },
    );
    expect(findMove(legalMovesFor(inCheck, c(7, 0)), c(7, 0), c(9, 0))).toBeUndefined();

    // Intermediate square (8,0) attacked.
    const intermediate = makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red', hasMoved: false },
        { x: 10, y: 0, kind: 'r', color: 'red', hasMoved: false },
        { x: 8, y: 5, kind: 'r', color: 'blue' },
      ],
      { turn: 'red' },
    );
    expect(findMove(legalMovesFor(intermediate, c(7, 0)), c(7, 0), c(9, 0))).toBeUndefined();
  });
});

// --- Gray army interactions -------------------------------------------------

describe('gray armies', () => {
  it('gray pieces give no check', () => {
    const board = makeState(
      [
        { x: 7, y: 7, kind: 'k', color: 'red' },
        { x: 7, y: 0, kind: 'r', color: 'yellow' },
      ],
      { turn: 'red', alive: ['red', 'blue', 'green'], eliminationOrder: ['yellow'] },
    ).board;
    expect(isInCheck(board, 'red', ['red', 'blue', 'green'])).toBe(false);
  });

  it('gray pieces cannot move (not in the living set)', () => {
    const board = makeState(
      [
        { x: 6, y: 13, kind: 'k', color: 'yellow' },
        { x: 7, y: 12, kind: 'p', color: 'yellow' },
      ],
      { alive: ['red', 'blue', 'green'], eliminationOrder: ['yellow'] },
    ).board;
    expect(legalMovesForColor(board, 'yellow', ['red', 'blue', 'green'], null)).toHaveLength(0);
  });

  it('gray pieces block sliding rays', () => {
    // A gray yellow pawn between a red rook and open space stops the ray.
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 6, y: 6, kind: 'r', color: 'red' },
        { x: 6, y: 9, kind: 'p', color: 'yellow' },
      ],
      { turn: 'red', alive: ['red', 'blue', 'green'], eliminationOrder: ['yellow'] },
    );
    const dests = destinations(legalMovesFor(state, c(6, 6)));
    expect(dests.has('6,9')).toBe(true); // captures the gray pawn
    expect(dests.has('6,10')).toBe(false); // cannot pass through it
  });
});

// --- legalMovesFor contract -------------------------------------------------

describe('legalMovesFor contract', () => {
  const state = makeState(
    [
      { x: 3, y: 0, kind: 'k', color: 'red' },
      { x: 6, y: 6, kind: 'r', color: 'red' },
      { x: 0, y: 6, kind: 'k', color: 'blue' },
      { x: 1, y: 6, kind: 'r', color: 'blue' },
    ],
    { turn: 'red' },
  );

  it('returns moves for the current army\'s piece', () => {
    expect(legalMovesFor(state, c(6, 6)).length).toBeGreaterThan(0);
  });

  it('returns [] for another army\'s piece', () => {
    expect(legalMovesFor(state, c(1, 6))).toHaveLength(0);
  });

  it('returns [] for an empty square', () => {
    expect(legalMovesFor(state, c(5, 5))).toHaveLength(0);
  });

  it('returns [] once the game has ended', () => {
    const ended = makeState([{ x: 3, y: 0, kind: 'k', color: 'red' }], { turn: 'red', alive: ['red'] });
    expect(legalMovesFor(ended, c(3, 0))).toHaveLength(0);
  });
});

// --- Off-board safety -------------------------------------------------------

describe('coordinate safety', () => {
  it('at() returns null off the board and in corners', () => {
    const board = makeState([{ x: 7, y: 7, kind: 'k', color: 'red' }]).board;
    expect(at(board, -1, 5)).toBeNull();
    expect(at(board, 14, 5)).toBeNull();
    expect(at(board, 0, 0)).toBeNull(); // corner
  });
});
