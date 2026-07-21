import { describe, expect, it } from 'vitest';

import { IllegalActionError } from '@parlour/shared';

import { COUNTDOWN_MS, FINISH_GRACE_MS, engine } from './engine.js';
import { makeSim, players, trackOf } from './testkit.js';

describe('karts engine', () => {
  it('starts a countdown with every kart parked on the grid', () => {
    const sim = makeSim(4);
    const v = engine.view(sim.state, 'p0');
    expect(v.msToGo).toBe(COUNTDOWN_MS);
    expect(v.karts).toHaveLength(4);
    for (const k of v.karts) {
      expect(k.speed).toBe(0);
      expect(k.lap).toBe(1);
      expect(k.finished).toBe(false);
    }
    expect(engine.status(sim.state).phase).toBe('active');
  });

  it('ignores movement during the countdown, then grants a rocket start for held throttle', () => {
    const sim = makeSim(2);
    sim.act('p0', { type: 'input', throttle: true });
    sim.run(COUNTDOWN_MS - 500);
    const before = sim.state.karts[0]!;
    expect(before.body.speed).toBe(0);

    sim.run(600); // crosses GO
    expect(sim.events.some((e) => e.type === 'go')).toBe(true);
    const p0 = sim.state.karts.find((k) => k.id === 'p0')!;
    const p1 = sim.state.karts.find((k) => k.id === 'p1')!;
    expect(p0.body.boostMs).toBeGreaterThan(0); // rocket start
    expect(p1.body.boostMs).toBe(0); // idle at the line
    expect(p0.body.speed).toBeGreaterThan(0);
  });

  it('a driven kart makes progress: checkpoints, laps, the lead', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.drive('p0', 15_000);
    const p0 = sim.state.karts.find((k) => k.id === 'p0')!;
    expect(p0.cpCount).toBeGreaterThan(1);
    const v = engine.view(sim.state, 'p0');
    expect(v.karts.find((k) => k.id === 'p0')!.place).toBe(1);
    expect(v.karts.find((k) => k.id === 'p1')!.place).toBe(2);
  });

  it('plays a full race to the flag: finish, DNF sweep, winner, lingered status', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 240_000, (s) => s.karts.find((k) => k.id === 'p0')!.finished);

    const p0 = sim.state.karts.find((k) => k.id === 'p0')!;
    expect(p0.finished).toBe(true);
    expect(p0.dnf).toBe(false);
    expect(p0.place).toBe(1);
    expect(p0.finishMs).toBeGreaterThan(0);
    expect(sim.events.filter((e) => e.type === 'lap')).not.toHaveLength(0);
    expect(sim.events.some((e) => e.type === 'finish' && e.player === 'p0')).toBe(true);

    // The idler gets swept as DNF once the grace runs out; the race ends.
    expect(sim.state.ended).toBe(false);
    sim.run(FINISH_GRACE_MS + 200);
    const p1 = sim.state.karts.find((k) => k.id === 'p1')!;
    expect(p1.finished).toBe(true);
    expect(p1.dnf).toBe(true);
    expect(p1.place).toBe(2);
    expect(sim.state.ended).toBe(true);
    expect(sim.state.winner).toBe('p0');

    // Podium linger: still 'active' at the flag, 'ended' after the beat.
    expect(engine.status(sim.state).phase).toBe('active');
    sim.run(6000);
    const status = engine.status(sim.state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.winners).toEqual(['p0']);
      expect(status.summary).toContain('Racer 0');
    }
  });

  it('a solo race ends the moment the driver takes the flag', () => {
    const sim = makeSim(1);
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 240_000, (s) => s.ended);
    expect(sim.state.ended).toBe(true);
    expect(sim.state.winner).toBe('p0');
  });

  it('item boxes arm a roulette; the item fires only after the reveal', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 60_000, (s) => s.karts.find((k) => k.id === 'p0')!.item !== null);
    const armed = sim.state.karts.find((k) => k.id === 'p0')!;
    expect(armed.item).not.toBeNull();
    expect(sim.events.some((e) => e.type === 'itemBox' && e.player === 'p0')).toBe(true);

    // Still spinning — using it is a silent no-op.
    sim.act('p0', { type: 'useItem' });
    expect(sim.state.karts.find((k) => k.id === 'p0')!.item).toBe(armed.item);

    // After the reveal it fires and the slot empties.
    sim.run(1500);
    sim.act('p0', { type: 'useItem' });
    expect(sim.state.karts.find((k) => k.id === 'p0')!.item).toBeNull();
    expect(sim.events.some((e) => e.type === 'useItem' && e.player === 'p0')).toBe(true);
  });

  it('an item box goes dark after pickup and respawns later', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 60_000, (s) => s.karts.find((k) => k.id === 'p0')!.item !== null);
    const dark = engine.view(sim.state, 'p0').boxes.filter((b) => !b).length;
    expect(dark).toBeGreaterThan(0);
    sim.run(4000);
    expect(engine.view(sim.state, 'p0').boxes.every((b) => b)).toBe(true);
  });

  it('rejects bad input: unknown players, malformed actions, play after the flag', () => {
    const sim = makeSim(2);
    expect(() => sim.act('ghost', { type: 'input', throttle: true })).toThrow(IllegalActionError);
    expect(() =>
      sim.act('p0', { type: 'wat' } as unknown as { type: 'useItem' }),
    ).toThrow(IllegalActionError);

    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 240_000, (s) => s.karts.find((k) => k.id === 'p0')!.finished);
    sim.run(FINISH_GRACE_MS + 200);
    expect(sim.state.ended).toBe(true);
    expect(() => sim.act('p0', { type: 'input', throttle: false })).toThrow(IllegalActionError);
  });

  it('clamps steer and treats junk fields as "keep the old value"', () => {
    const sim = makeSim(2);
    sim.act('p0', { type: 'input', throttle: true, steer: 99 });
    expect(sim.state.karts[0]!.input.steer).toBe(1);
    sim.act('p0', { type: 'input', steer: Number.NaN, throttle: undefined });
    expect(sim.state.karts[0]!.input.steer).toBe(1);
    expect(sim.state.karts[0]!.input.throttle).toBe(true);
  });

  it('views are JSON-serializable for players and spectators, with coherent places', () => {
    const sim = makeSim(5);
    sim.run(COUNTDOWN_MS);
    sim.drive('p2', 8000);
    for (const viewer of ['p0', null] as const) {
      const v = engine.view(sim.state, viewer);
      const json = JSON.parse(JSON.stringify(v)) as typeof v;
      expect(json.karts).toHaveLength(5);
      const places = [...v.karts].map((k) => k.place).sort((a, b) => a - b);
      expect(places).toEqual([1, 2, 3, 4, 5]);
      expect(v.karts.find((k) => k.id === 'p2')!.place).toBe(1);
    }
  });

  it('is deterministic: same seed and script, same final state', () => {
    const script = (seed: number): string => {
      const sim = makeSim(3, seed);
      sim.act('p1', { type: 'input', throttle: true });
      sim.run(COUNTDOWN_MS + 2000);
      sim.drive('p0', 6000);
      sim.drive('p1', 4000);
      sim.act('p0', { type: 'useItem' });
      sim.run(3000);
      return JSON.stringify(sim.state);
    };
    expect(script(9)).toBe(script(9));
    expect(script(9)).not.toBe(script(10)); // different seed, different race
  });

  it('meta stays within the engine contract', () => {
    expect(engine.meta.id).toBe('karts');
    expect(engine.meta.tickIntervalMs).toBe(50);
    expect(engine.meta.minPlayers).toBe(1);
    expect(engine.meta.maxPlayers).toBeGreaterThanOrEqual(6);
    // init respects seats out of order.
    const shuffled = players(3).reverse();
    const rngSeeded = makeSim(1).rng;
    const state = engine.init(shuffled, { now: 5, rng: rngSeeded });
    expect(state.karts.map((k) => k.seat)).toEqual([0, 1, 2]);
  });
});
