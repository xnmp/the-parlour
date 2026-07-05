import { describe, expect, it } from 'vitest';

import { gravityIntervalMs } from './engine.js';
import type { Piece } from './pieces.js';
import { Harness, mkPlayers, setPlayer } from './testkit.js';

const groundedO: Piece = { kind: 'O', x: 4, y: 20, rot: 0 };

describe('gravity curve', () => {
  it('starts at 800ms/row and slows ×0.85 every 30s, floored at 80ms', () => {
    expect(gravityIntervalMs(0)).toBe(800);
    expect(gravityIntervalMs(29_999)).toBe(800);
    expect(gravityIntervalMs(30_000)).toBeCloseTo(680, 5);
    expect(gravityIntervalMs(60_000)).toBeCloseTo(578, 5);
    expect(gravityIntervalMs(5_000_000)).toBe(80);
  });
});

describe('gravity via tick (fake now)', () => {
  it('does not fall before one interval has elapsed', () => {
    const h = new Harness(mkPlayers(2), 1, 0);
    const y0 = h.player(0).active!.y;
    expect(h.at(799).tick()).toBeNull();
    expect(h.player(0).active!.y).toBe(y0);
  });

  it('falls exactly one row per interval', () => {
    const h = new Harness(mkPlayers(2), 1, 0);
    const y0 = h.player(0).active!.y;
    h.at(800).tick();
    expect(h.player(0).active!.y).toBe(y0 + 1);
  });

  it('catches up multiple rows when ticks are delayed (jitter robust)', () => {
    const h = new Harness(mkPlayers(2), 1, 0);
    const y0 = h.player(0).active!.y;
    h.at(2500).tick(); // 3 intervals of 800ms elapsed in one tick
    expect(h.player(0).active!.y).toBe(y0 + 3);
  });
});

describe('lock delay', () => {
  it('locks 500ms after grounding, not before', () => {
    let h = new Harness(mkPlayers(2), 1, 0);
    h.state = setPlayer(h.state, 0, { active: groundedO, fallTimerAt: 0, lockDeadline: null, lockResets: 0 });

    h.at(0).tick();
    expect(h.player(0).lockDeadline).toBe(500);
    expect(h.player(0).active!.kind).toBe('O');

    expect(h.at(499).tick()).toBeNull();
    expect(h.player(0).active!.kind).toBe('O');

    h.at(500).tick();
    // O locked into the bottom-left-of-centre and a fresh piece spawned.
    const board = h.player(0).board;
    expect(board[20]![4]).toBe('O');
    expect(board[21]![5]).toBe('O');
    expect(h.player(0).active!.y).toBe(0);
    expect(h.player(0).lockResets).toBe(0);
  });

  it('a successful move resets the lock deadline', () => {
    const h = new Harness(mkPlayers(2), 1, 0);
    h.state = setPlayer(h.state, 0, { active: groundedO, fallTimerAt: 0, lockDeadline: null, lockResets: 0 });
    h.at(0).tick();
    expect(h.player(0).lockDeadline).toBe(500);

    h.at(100).act('p0', 'left');
    expect(h.player(0).lockDeadline).toBe(600);
    expect(h.player(0).lockResets).toBe(1);

    // The old deadline (500) no longer locks it.
    expect(h.at(550).tick()).toBeNull();
    expect(h.player(0).active!.kind).toBe('O');
  });

  it('stops resetting after the 15-reset cap and then locks', () => {
    const h = new Harness(mkPlayers(2), 1, 0);
    h.state = setPlayer(h.state, 0, { active: groundedO, fallTimerAt: 0, lockDeadline: null, lockResets: 0 });
    h.at(0).tick();

    for (let m = 1; m <= 20; m++) {
      h.at(m * 10).act('p0', m % 2 === 0 ? 'right' : 'left');
    }
    // Only the first 15 moves extended the deadline (15th at now=150 → 650).
    expect(h.player(0).lockResets).toBe(15);
    expect(h.player(0).lockDeadline).toBe(650);

    h.at(650).tick();
    // Locked despite the continued movement.
    expect(h.player(0).lockResets).toBe(0);
    expect(h.player(0).active!.y).toBe(0);
    expect(h.player(0).board.some((row) => row.some((c) => c === 'O'))).toBe(true);
  });
});
