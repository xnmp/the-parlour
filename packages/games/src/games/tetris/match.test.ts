import { describe, expect, it } from 'vitest';
import { IllegalActionError } from '@parlour/shared';

import type { Piece } from './pieces.js';
import { engine } from './engine.js';
import { Harness, mkPlayers, setPlayer, withBottomRows } from './testkit.js';

const T_SPAWN: Piece = { kind: 'T', x: 3, y: 0, rot: 0 };
const FULL_FIELD = withBottomRows(Array.from({ length: 20 }, () => 'XXXXXXXXXX'));

describe('hold', () => {
  it('swaps the active piece into an empty hold and pulls from the queue', () => {
    const h = new Harness(mkPlayers(2), 5);
    const original = h.player(0).active!.kind;
    const nextUp = h.player(0).queue[0]!;
    h.act('p0', 'hold');
    expect(h.player(0).hold).toBe(original);
    expect(h.player(0).active!.kind).toBe(nextUp);
    expect(h.player(0).canHold).toBe(false);
  });

  it('ignores a second hold before the next lock (returns the same state)', () => {
    const h = new Harness(mkPlayers(2), 5);
    h.act('p0', 'hold');
    const before = h.state;
    const events = h.act('p0', 'hold');
    expect(h.state).toBe(before);
    expect(events).toHaveLength(0);
  });

  it('re-enables hold after a lock and swaps with the stored piece', () => {
    const h = new Harness(mkPlayers(2), 5);
    const original = h.player(0).active!.kind;
    h.act('p0', 'hold'); // hold := original
    h.act('p0', 'hardDrop'); // lock re-enables hold
    expect(h.player(0).canHold).toBe(true);
    const current = h.player(0).active!.kind;
    h.act('p0', 'hold');
    expect(h.player(0).active!.kind).toBe(original);
    expect(h.player(0).hold).toBe(current);
  });
});

describe('top-out & elimination', () => {
  it('locking entirely in the hidden buffer eliminates the player', () => {
    const h = new Harness(mkPlayers(3), 5);
    h.state = setPlayer(h.state, 2, { board: FULL_FIELD, active: T_SPAWN });
    h.act('p2', 'hardDrop');
    expect(h.player(2).alive).toBe(false);
    expect(h.state.eliminationOrder).toContain('p2');
    expect(h.state.ended).toBe(false); // two players remain
  });

  it('rejects any action from a dead player', () => {
    const h = new Harness(mkPlayers(3), 5);
    h.state = setPlayer(h.state, 2, { board: FULL_FIELD, active: T_SPAWN });
    h.act('p2', 'hardDrop');
    const before = h.state;
    expect(() => h.act('p2', 'left')).toThrow(IllegalActionError);
    expect(h.state).toBe(before);
  });

  it('rejects actions after the match has ended', () => {
    const h = new Harness(mkPlayers(2), 5);
    h.state = setPlayer(h.state, 0, { board: FULL_FIELD, active: T_SPAWN });
    h.act('p0', 'hardDrop'); // p0 out → p1 wins → match ends
    expect(h.state.ended).toBe(true);
    expect(() => h.act('p1', 'left')).toThrow(IllegalActionError);
  });

  it('rejects malformed actions', () => {
    const h = new Harness(mkPlayers(2), 5);
    expect(() => h.act('p0', 'teleport')).toThrow(IllegalActionError);
    expect(() => h.act('ghost', 'left')).toThrow(IllegalActionError);
  });
});

describe('placement order', () => {
  it('last alive wins; placement is reverse elimination order', () => {
    const h = new Harness(mkPlayers(3), 5);
    h.state = setPlayer(h.state, 1, { board: FULL_FIELD, active: T_SPAWN });
    h.act('p1', 'hardDrop'); // p1 out first
    h.state = setPlayer(h.state, 0, { board: FULL_FIELD, active: T_SPAWN });
    h.act('p0', 'hardDrop'); // p0 out second → p2 wins

    expect(h.state.eliminationOrder).toEqual(['p1', 'p0']);
    expect(h.state.winner).toBe('p2');
    expect(h.state.ended).toBe(true);

    const places = Object.fromEntries(h.view(null).standings.map((s) => [s.id, s.place]));
    expect(places).toEqual({ p2: 1, p0: 2, p1: 3 });

    // status() reports 'ended' only after the finale beat has played out.
    h.at(60_000).tick();
    const status = engine.status(h.state);
    expect(status).toMatchObject({ phase: 'ended', winners: ['p2'] });
    expect(status.phase === 'ended' && status.summary).toContain('P2');
  });
});

describe('finale linger', () => {
  it("holds status 'active' for a beat after the match is decided, then reports 'ended'", () => {
    const h = new Harness(mkPlayers(2), 5);
    h.state = setPlayer(h.state, 0, { board: FULL_FIELD, active: T_SPAWN });
    h.at(1000).act('p0', 'hardDrop'); // p0 out → match decided

    // Decided immediately: views show the finale, further actions are rejected…
    expect(h.state.ended).toBe(true);
    expect(h.view(null).ended).toBe(true);
    expect(h.view(null).winner).toBe('p1');
    expect(() => h.act('p1', 'left')).toThrow(IllegalActionError);
    // …but the shell isn't told to tear down yet.
    expect(engine.status(h.state).phase).toBe('active');

    h.at(1100).tick();
    expect(engine.status(h.state).phase).toBe('active');

    h.at(60_000).tick();
    expect(engine.status(h.state)).toMatchObject({ phase: 'ended', winners: ['p1'] });
  });
});

describe('determinism', () => {
  interface Step {
    id: string;
    action: string;
    now: number;
  }
  const TICK = '__tick__';
  const script: Step[] = [
    { id: 'p0', action: 'left', now: 10 },
    { id: 'p1', action: 'rotateCw', now: 20 },
    { id: TICK, action: '', now: 100 },
    { id: 'p0', action: 'softDrop', now: 110 },
    { id: 'p0', action: 'hardDrop', now: 120 },
    { id: 'p1', action: 'left', now: 130 },
    { id: TICK, action: '', now: 900 },
    { id: 'p1', action: 'hardDrop', now: 950 },
    { id: 'p0', action: 'hold', now: 1000 },
    { id: TICK, action: '', now: 1800 },
    { id: 'p0', action: 'hardDrop', now: 1810 },
    { id: 'p1', action: 'rotateCcw', now: 1820 },
    { id: 'p1', action: 'hardDrop', now: 1830 },
    { id: TICK, action: '', now: 2700 },
  ];

  function run(seed: number): string {
    const h = new Harness(mkPlayers(2), seed);
    for (const s of script) {
      if (s.id === TICK) h.at(s.now).tick();
      else h.at(s.now).act(s.id, s.action);
    }
    return JSON.stringify(h.state);
  }

  it('same seed + same timestamped script → identical final state', () => {
    expect(run(42)).toBe(run(42));
  });

  it('different seeds diverge', () => {
    expect(run(42)).not.toBe(run(43));
  });
});

describe('view', () => {
  it('gives the owner their field and opponents a compressed one', () => {
    const h = new Harness(mkPlayers(2), 5);
    const v = h.view('p0');
    expect(v.you).not.toBeNull();
    expect(v.you!.board).toHaveLength(22);
    expect(v.you!.active).not.toBeNull();
    expect(v.you!.next.length).toBeGreaterThanOrEqual(5);
    expect(v.opponents).toHaveLength(1);
    expect(v.opponents[0]!.board).toHaveLength(22);
    // Opponent view carries no falling-piece detail.
    expect('active' in v.opponents[0]!).toBe(false);
    expect(v.standings).toHaveLength(2);
  });

  it('spectator view has no self field and stays small', () => {
    const h = new Harness(mkPlayers(6), 5);
    const v = h.view(null);
    expect(v.you).toBeNull();
    expect(v.opponents).toHaveLength(6);
    expect(JSON.stringify(v).length).toBeLessThan(8192);
  });
});
