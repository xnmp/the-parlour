import { describe, expect, it } from 'vitest';

import { attackRows } from './engine.js';
import type { GameEvent } from '@parlour/shared';
import type { Board } from './field.js';
import type { Piece } from './pieces.js';
import { Harness, mkPlayers, setPlayer, withBottomRows } from './testkit.js';

const I_IN_COL9: Piece = { kind: 'I', x: 7, y: 0, rot: 1 };

function attackEvent(events: readonly GameEvent[]): GameEvent | undefined {
  return events.find((e) => e.type === 'attack');
}

function bottomRowsGarbage(board: Board, count: number, hole: number): boolean {
  for (let r = 22 - count; r < 22; r++) {
    for (let x = 0; x < 10; x++) {
      const expected = x === hole ? null : 'G';
      if (board[r]![x] !== expected) return false;
    }
  }
  return true;
}

describe('garbage math table', () => {
  it('base rows per clear: 1→0, 2→1, 3→2, 4→4', () => {
    expect(attackRows({ lines: 1, combo: 1, b2b: false, perfect: false })).toBe(0);
    expect(attackRows({ lines: 2, combo: 1, b2b: false, perfect: false })).toBe(1);
    expect(attackRows({ lines: 3, combo: 1, b2b: false, perfect: false })).toBe(2);
    expect(attackRows({ lines: 4, combo: 1, b2b: false, perfect: false })).toBe(4);
  });

  it('back-to-back tetris adds +1', () => {
    expect(attackRows({ lines: 4, combo: 1, b2b: true, perfect: false })).toBe(5);
    // b2b only applies to tetrises.
    expect(attackRows({ lines: 2, combo: 1, b2b: true, perfect: false })).toBe(1);
  });

  it('combo adds +1 per step ≥ 2', () => {
    expect(attackRows({ lines: 2, combo: 2, b2b: false, perfect: false })).toBe(2);
    expect(attackRows({ lines: 2, combo: 3, b2b: false, perfect: false })).toBe(3);
    expect(attackRows({ lines: 2, combo: 5, b2b: false, perfect: false })).toBe(5);
    expect(attackRows({ lines: 4, combo: 4, b2b: true, perfect: false })).toBe(4 + 1 + 3);
  });

  it('perfect clear adds +6', () => {
    expect(attackRows({ lines: 1, combo: 1, b2b: false, perfect: true })).toBe(6);
    expect(attackRows({ lines: 4, combo: 1, b2b: false, perfect: true })).toBe(10);
    expect(attackRows({ lines: 4, combo: 1, b2b: true, perfect: true })).toBe(11);
  });
});

describe('line clears send the right attack', () => {
  it('a double sends 1 row to an opponent', () => {
    const h = new Harness(mkPlayers(2), 3);
    h.state = setPlayer(h.state, 0, { board: withBottomRows(['XXXXXXXXX.', 'XXXXXXXXX.']), active: I_IN_COL9 });
    const events = h.act('p0', 'hardDrop');
    expect(h.player(0).lines).toBe(2);
    const atk = attackEvent(events);
    expect(atk).toMatchObject({ from: 'p0', target: 'p1', rows: 1 });
    expect(h.player(1).garbageQueue.reduce((s, b) => s + b.rows, 0)).toBe(1);
  });

  it('a tetris sends 4 rows', () => {
    const h = new Harness(mkPlayers(2), 3);
    h.state = setPlayer(h.state, 0, {
      board: withBottomRows(['X.........', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.']),
      active: I_IN_COL9,
    });
    const events = h.act('p0', 'hardDrop');
    expect(h.player(0).lines).toBe(4);
    expect(attackEvent(events)).toMatchObject({ rows: 4 });
  });

  it('a perfect clear sends base + 6', () => {
    const h = new Harness(mkPlayers(2), 3);
    h.state = setPlayer(h.state, 0, {
      board: withBottomRows(['XXXXXXXX..', 'XXXXXXXX..']),
      active: { kind: 'O', x: 8, y: 0, rot: 0 },
    });
    const events = h.act('p0', 'hardDrop');
    expect(h.player(0).board.every((row) => row.every((c) => c === null))).toBe(true);
    expect(attackEvent(events)).toMatchObject({ rows: 7 }); // double(1) + perfect(6)
  });
});

describe('garbage application', () => {
  it('applies queued garbage on lock with a single consistent hole column', () => {
    const h = new Harness(mkPlayers(2), 3);
    h.state = setPlayer(h.state, 0, {
      garbageQueue: [{ rows: 4, hole: 3, from: 'p1' }],
      active: { kind: 'O', x: 0, y: 0, rot: 0 },
    });
    h.act('p0', 'hardDrop');
    expect(h.player(0).garbageQueue).toHaveLength(0);
    expect(bottomRowsGarbage(h.player(0).board, 4, 3)).toBe(true);
  });

  it('cancels incoming 1:1 and applies only the remainder', () => {
    const h = new Harness(mkPlayers(2), 3);
    h.state = setPlayer(h.state, 0, {
      board: withBottomRows(['XXXXXXXXX.', 'XXXXXXXXX.']),
      active: I_IN_COL9,
      garbageQueue: [{ rows: 3, hole: 5, from: 'p1' }],
    });
    const events = h.act('p0', 'hardDrop');
    // Outgoing 1 cancels 1 of 3; the remaining 2 land, and nothing is sent.
    expect(attackEvent(events)).toBeUndefined();
    expect(h.player(0).garbageQueue).toHaveLength(0);
    expect(bottomRowsGarbage(h.player(0).board, 2, 5)).toBe(true);
    expect(h.player(1).garbageQueue).toHaveLength(0);
  });

  it('cancels then counter-attacks with the surplus', () => {
    const h = new Harness(mkPlayers(2), 3);
    h.state = setPlayer(h.state, 0, {
      board: withBottomRows(['X.........', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.', 'XXXXXXXXX.']),
      active: I_IN_COL9,
      garbageQueue: [{ rows: 2, hole: 7, from: 'p1' }],
    });
    const events = h.act('p0', 'hardDrop');
    // Outgoing 4 cancels 2, sends the surplus 2, receives nothing.
    expect(attackEvent(events)).toMatchObject({ target: 'p1', rows: 2 });
    expect(h.player(0).garbageQueue).toHaveLength(0);
    expect(h.player(1).garbageQueue.reduce((s, b) => s + b.rows, 0)).toBe(2);
  });

  it('garbage that overflows the field tops the victim out and credits the KO', () => {
    const h = new Harness(mkPlayers(2), 3);
    const filled = Array.from({ length: 17 }, () => 'XXXXXXXXX.');
    h.state = setPlayer(h.state, 0, {
      board: withBottomRows(filled),
      active: { kind: 'O', x: 8, y: 0, rot: 0 },
      garbageQueue: [{ rows: 6, hole: 2, from: 'p1' }],
    });
    const events = h.act('p0', 'hardDrop');
    expect(h.player(0).alive).toBe(false);
    expect(h.player(1).kos).toBe(1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'ko', player: 'p0', by: 'p1' }));
    expect(h.view(null).ended).toBe(true);
    expect(h.view(null).winner).toBe('p1');
  });
});
