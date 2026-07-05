import { describe, expect, it } from 'vitest';

import type { PieceKind } from './pieces.js';
import { Harness, mkPlayers } from './testkit.js';

const ALL: PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

/**
 * Sample the piece stream a player actually receives by dropping pieces. Pieces
 * are slammed alternately to the far left / far right so columns 4–5 stay empty
 * (no line clears → no attacks → the rng stream is pure bag draws).
 */
function sampleStream(h: Harness, count: number): PieceKind[] {
  const out: PieceKind[] = [];
  for (let i = 0; i < count; i++) {
    const active = h.player(0).active;
    expect(active).not.toBeNull();
    out.push(active!.kind);
    const dir = i % 2 === 0 ? 'left' : 'right';
    for (let k = 0; k < 6; k++) h.at(i * 50 + k).act('p0', dir);
    h.at(i * 50 + 10).act('p0', 'hardDrop');
  }
  return out;
}

describe('7-bag randomizer', () => {
  it('every 7 consecutive pieces contain each kind exactly once', () => {
    const stream = sampleStream(new Harness(mkPlayers(2), 12345), 14);
    for (const bag of [stream.slice(0, 7), stream.slice(7, 14)]) {
      expect(bag.slice().sort()).toEqual(ALL.slice().sort());
    }
  });

  it('is deterministic for a given seed', () => {
    const a = sampleStream(new Harness(mkPlayers(2), 999), 14);
    const b = sampleStream(new Harness(mkPlayers(2), 999), 14);
    expect(a).toEqual(b);
  });

  it('different seeds generally produce different orders', () => {
    const a = sampleStream(new Harness(mkPlayers(2), 1), 14);
    const b = sampleStream(new Harness(mkPlayers(2), 2), 14);
    expect(a).not.toEqual(b);
  });

  it('two players draw independent bags from the shared stream', () => {
    const h = new Harness(mkPlayers(2), 7);
    const p0 = [h.player(0).active!.kind, ...h.player(0).queue];
    const p1 = [h.player(1).active!.kind, ...h.player(1).queue];
    // Each is a valid bag prefix (6 distinct kinds).
    expect(new Set(p0).size).toBe(6);
    expect(new Set(p1).size).toBe(6);
  });
});
