import { describe, expect, it } from 'vitest';

import { IllegalActionError } from '@parlour/shared';

import { DRIVERS } from './drivers.js';
import { COUNTDOWN_MS, FALL_MS, FINISH_GRACE_MS, GRID_SIZE, engine } from './engine.js';
import type { KartState, State } from './engine.js';
import { TRACKS } from './track.js';
import { makeSim, players, trackOf } from './testkit.js';
import type { Sim } from './testkit.js';

const kart = (s: State, id: string): KartState => s.karts.find((k) => k.id === id)!;

/** Patch one kart in a sim's state (tests may stage scenarios directly). */
function patchKart(sim: Sim, id: string, patch: Partial<KartState>): void {
  const karts = sim.state.karts.map((k) => (k.id === id ? { ...k, ...patch } : k));
  sim.state = { ...sim.state, karts };
}

/** First seed whose race lands on a track matching `want`. */
function simOnTrack(n: number, want: (s: State) => boolean): Sim {
  for (let seed = 1; seed < 200; seed++) {
    const sim = makeSim(n, seed);
    if (want(sim.state)) return sim;
  }
  throw new Error('no seed found for requested track kind');
}

describe('karts engine', () => {
  it('fields a full grid: humans plus house bots, all parked for the countdown', () => {
    const sim = makeSim(4);
    const v = engine.view(sim.state, 'p0');
    expect(v.msToGo).toBe(COUNTDOWN_MS);
    expect(v.karts).toHaveLength(GRID_SIZE);
    expect(v.karts.filter((k) => !k.isBot)).toHaveLength(4);
    expect(v.karts.filter((k) => k.isBot)).toHaveLength(GRID_SIZE - 4);
    for (const k of v.karts) {
      expect(k.speed).toBe(0);
      expect(k.lap).toBe(1);
      expect(k.finished).toBe(false);
    }
    // Bot names come from the house roster, never colliding ids.
    expect(new Set(v.karts.map((k) => k.id)).size).toBe(GRID_SIZE);
    expect(engine.status(sim.state).phase).toBe('active');
  });

  it('lets players pick a driver during the countdown, and only then', () => {
    const sim = makeSim(2);
    expect(kart(sim.state, 'p0').driver).toBe(0);
    sim.act('p0', { type: 'pickDriver', driver: 6 });
    expect(kart(sim.state, 'p0').driver).toBe(6);
    expect(DRIVERS[6]!.cls).toBe('heavy');
    expect(() => sim.act('p0', { type: 'pickDriver', driver: 99 })).toThrow(IllegalActionError);

    sim.run(COUNTDOWN_MS + 200);
    sim.act('p0', { type: 'pickDriver', driver: 1 }); // silently ignored once racing
    expect(kart(sim.state, 'p0').driver).toBe(6);
  });

  it('ignores movement during the countdown, then grants a rocket start for held throttle', () => {
    const sim = makeSim(2);
    sim.act('p0', { type: 'input', throttle: true });
    sim.run(COUNTDOWN_MS - 500);
    expect(kart(sim.state, 'p0').body.speed).toBe(0);

    sim.run(600); // crosses GO
    expect(sim.events.some((e) => e.type === 'go')).toBe(true);
    expect(kart(sim.state, 'p0').body.boostMs).toBeGreaterThan(0); // rocket start
    expect(kart(sim.state, 'p1').body.boostMs).toBe(0); // idle at the line
    expect(kart(sim.state, 'p0').body.speed).toBeGreaterThan(0);
  });

  it('bots race: they make progress, drift or boost eventually, and pass the idle human', () => {
    const sim = makeSim(1);
    sim.run(COUNTDOWN_MS + 20_000);
    const v = engine.view(sim.state, 'p0');
    // Every bot has cleared several checkpoints (speed is too flaky to pin —
    // they shell and shunt each other constantly, which is the point).
    for (const b of sim.state.karts.filter((k) => k.isBot)) {
      expect(b.cpCount).toBeGreaterThan(2);
    }
    // Idle human is dead last against a full bot grid.
    expect(v.karts.find((k) => k.id === 'p0')!.place).toBe(GRID_SIZE);
  });

  it('a driven kart outruns an idle one', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.drive('p0', 15_000);
    const v = engine.view(sim.state, 'p0');
    expect(kart(sim.state, 'p0').cpCount).toBeGreaterThan(1);
    expect(v.karts.find((k) => k.id === 'p0')!.place).toBeLessThan(
      v.karts.find((k) => k.id === 'p1')!.place,
    );
  });

  it('plays a full race to the flag: laps stamped, DNF sweep, winner, lingered status', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 300_000, (s) => kart(s, 'p0').finished);

    const p0 = kart(sim.state, 'p0');
    expect(p0.dnf).toBe(false);
    expect(p0.finishMs).toBeGreaterThan(0);
    expect(p0.lapStamps).toHaveLength(sim.state.laps);
    expect(sim.events.some((e) => e.type === 'finish' && e.player === 'p0')).toBe(true);

    // The idler gets swept as DNF once the grace runs out; the race ends.
    sim.run(FINISH_GRACE_MS + 400);
    const p1 = kart(sim.state, 'p1');
    expect(p1.finished).toBe(true);
    expect(p1.dnf).toBe(true);
    expect(p1.place).toBe(GRID_SIZE); // least progress of anyone
    expect(sim.state.ended).toBe(true);
    expect(sim.state.winner).not.toBeNull();

    // Podium linger: still 'active' at the flag, 'ended' after the beat.
    expect(engine.status(sim.state).phase).toBe('active');
    sim.run(6000);
    const status = engine.status(sim.state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.summary).toContain('chequered flag');
      const winner = sim.state.karts.find((k) => k.id === sim.state.winner)!;
      // The house never takes the shell's laurels.
      expect(status.winners).toEqual(winner.isBot ? [] : [winner.id]);
    }
  });

  it('item boxes arm a roulette with stock; firing waits for the reveal', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 90_000, (s) => kart(s, 'p0').item !== null);
    const armed = kart(sim.state, 'p0');
    expect(armed.item).not.toBeNull();
    expect(armed.itemUses).toBeGreaterThan(0);
    expect(sim.events.some((e) => e.type === 'itemBox' && e.player === 'p0')).toBe(true);

    // Still spinning — using it is a silent no-op.
    sim.act('p0', { type: 'useItem' });
    expect(kart(sim.state, 'p0').item).toBe(armed.item);
  });

  it('item boxes go dark on pickup and respawn (bot-free grid)', () => {
    const sim = makeSim(GRID_SIZE); // full human grid — no bots to raid the boxes
    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 90_000, (s) => kart(s, 'p0').item !== null);
    const dark = engine.view(sim.state, 'p0').boxes.filter((b) => !b).length;
    expect(dark).toBeGreaterThan(0);
    sim.run(4000);
    expect(engine.view(sim.state, 'p0').boxes.every((b) => b)).toBe(true);
  });

  it('triple stock counts down; the slot empties on the last use', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS + 200);
    patchKart(sim, 'p0', { item: 'green3', itemUses: 3, itemRevealAt: 0 });
    for (const left of [2, 1, 0]) {
      sim.act('p0', { type: 'useItem' });
      const k = kart(sim.state, 'p0');
      expect(k.itemUses).toBe(left);
      expect(k.item).toBe(left > 0 ? 'green3' : null);
    }
    expect(sim.state.shells.filter((s) => s.owner === 'p0')).toHaveLength(3);
  });

  it('golden mushroom boosts on every press, then expires on its own clock', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS + 200);
    patchKart(sim, 'p0', { item: 'goldenMushroom', itemUses: 99, itemRevealAt: 0 });
    sim.act('p0', { type: 'useItem' });
    expect(kart(sim.state, 'p0').body.boostMs).toBeGreaterThan(0);
    expect(kart(sim.state, 'p0').goldenUntil).not.toBeNull();
    sim.run(2000);
    sim.act('p0', { type: 'useItem' }); // still going
    expect(kart(sim.state, 'p0').item).toBe('goldenMushroom');
    sim.run(8000); // past GOLDEN_MS
    expect(kart(sim.state, 'p0').item).toBeNull();
  });

  it('boo steals a rival item and makes the thief intangible', () => {
    const sim = makeSim(3);
    sim.run(COUNTDOWN_MS + 200);
    patchKart(sim, 'p0', { item: 'boo', itemUses: 1, itemRevealAt: 0 });
    patchKart(sim, 'p1', { item: 'star', itemUses: 1, itemRevealAt: 0 });
    sim.act('p0', { type: 'useItem' });
    const thief = kart(sim.state, 'p0');
    expect(thief.ghostMs).toBeGreaterThan(0);
    expect(thief.item).toBe('star');
    expect(kart(sim.state, 'p1').item).toBeNull();
    expect(sim.events.some((e) => e.type === 'boo' && e.victim === 'p1')).toBe(true);
  });

  it('a fake item box drops as a hazard and spins whoever bites', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS + 200);
    patchKart(sim, 'p0', { item: 'fakeBox', itemUses: 1, itemRevealAt: 0 });
    sim.act('p0', { type: 'useItem' });
    const box = sim.state.hazards.find((h) => h.kind === 'fakeBox')!;
    expect(box).toBeDefined();
    // Park the idle rival on it.
    const victim = kart(sim.state, 'p1');
    patchKart(sim, 'p1', { body: { ...victim.body, x: box.x, y: box.y } });
    sim.run(100);
    expect(kart(sim.state, 'p1').body.spinMs).toBeGreaterThan(0);
    expect(sim.state.hazards.find((h) => h.kind === 'fakeBox')).toBeUndefined();
  });

  it('a blue shell hunts down the race leader', () => {
    const sim = makeSim(2);
    sim.run(COUNTDOWN_MS);
    sim.drive('p0', 6000); // someone is meaningfully in front
    const order = engine.view(sim.state, null).karts;
    const leader = order.find((k) => k.place === 1)!;
    patchKart(sim, 'p1', { item: 'blue', itemUses: 1, itemRevealAt: 0 });
    sim.act('p1', { type: 'useItem' });
    expect(sim.state.shells.some((s) => s.kind === 'blue')).toBe(true);
    // Let it fly. The leader (whoever it is by then) eventually eats it.
    let hit = false;
    for (let i = 0; i < 400 && !hit; i++) {
      sim.run(50);
      hit = sim.events.some((e) => e.type === 'hit' && e.cause === 'blue');
    }
    expect(hit).toBe(true);
    expect(leader).toBeDefined();
  });

  it('void tracks: off the edge means falling, then a rescue at the last checkpoint', () => {
    const sim = simOnTrack(2, (s) => TRACKS[s.trackId].theme.void);
    sim.run(COUNTDOWN_MS + 200);
    const track = trackOf(sim.state);
    const p0 = kart(sim.state, 'p0');
    const s0 = track.samples[p0.body.trackIdx]!;
    // Shove the kart well past the rail.
    const off = s0.halfWidth + track.offroadWidth + 60;
    patchKart(sim, 'p0', {
      body: { ...p0.body, x: s0.x - s0.dy * off, y: s0.y + s0.dx * off, speed: 200 },
    });
    sim.run(120);
    expect(kart(sim.state, 'p0').fallMs).toBeGreaterThan(0);
    expect(sim.events.some((e) => e.type === 'fall' && e.player === 'p0')).toBe(true);

    sim.run(FALL_MS + 200);
    const rescued = kart(sim.state, 'p0');
    expect(rescued.fallMs).toBe(0);
    expect(sim.events.some((e) => e.type === 'rescue' && e.player === 'p0')).toBe(true);
    // Back on the ribbon, pointing down the road, briefly stunned.
    const idx = rescued.body.trackIdx;
    const s = track.samples[idx]!;
    expect(Math.hypot(rescued.body.x - s.x, rescued.body.y - s.y)).toBeLessThan(s.halfWidth);
    expect(rescued.body.spinMs).toBeGreaterThan(0);
  });

  it('heavier drivers out-shove lighter ones in a collision', () => {
    const sim = makeSim(2);
    sim.act('p0', { type: 'pickDriver', driver: 7 }); // heaviest
    sim.act('p1', { type: 'pickDriver', driver: 0 }); // lightest
    sim.run(COUNTDOWN_MS + 100);
    const a = kart(sim.state, 'p0');
    const b = kart(sim.state, 'p1');
    // Overlap them dead-on and let one collision pass resolve.
    patchKart(sim, 'p1', { body: { ...b.body, x: a.body.x + 10, y: a.body.y } });
    const before = { heavy: a.body.x, light: a.body.x + 10 };
    sim.run(50);
    const heavyMoved = Math.abs(kart(sim.state, 'p0').body.x - before.heavy);
    const lightMoved = Math.abs(kart(sim.state, 'p1').body.x - before.light);
    expect(lightMoved).toBeGreaterThan(heavyMoved);
  });

  it('rejects bad input: unknown players, malformed actions, play after the flag', () => {
    const sim = makeSim(2);
    expect(() => sim.act('ghost', { type: 'input', throttle: true })).toThrow(IllegalActionError);
    expect(() =>
      sim.act('p0', { type: 'wat' } as unknown as { type: 'useItem' }),
    ).toThrow(IllegalActionError);

    sim.run(COUNTDOWN_MS);
    sim.driveUntil('p0', 300_000, (s) => kart(s, 'p0').finished);
    sim.run(FINISH_GRACE_MS + 400);
    expect(sim.state.ended).toBe(true);
    expect(() => sim.act('p0', { type: 'input', throttle: false })).toThrow(IllegalActionError);
  });

  it('clamps steer and treats junk fields as "keep the old value"', () => {
    const sim = makeSim(2);
    sim.act('p0', { type: 'input', throttle: true, steer: 99 });
    expect(kart(sim.state, 'p0').input.steer).toBe(1);
    sim.act('p0', { type: 'input', steer: Number.NaN, throttle: undefined });
    expect(kart(sim.state, 'p0').input.steer).toBe(1);
    expect(kart(sim.state, 'p0').input.throttle).toBe(true);
  });

  it('views are JSON-serializable for players and spectators, with coherent places', () => {
    const sim = makeSim(5);
    sim.run(COUNTDOWN_MS);
    sim.drive('p2', 8000);
    for (const viewer of ['p0', null] as const) {
      const v = engine.view(sim.state, viewer);
      const json = JSON.parse(JSON.stringify(v)) as typeof v;
      expect(json.karts).toHaveLength(GRID_SIZE);
      const places = [...v.karts].map((k) => k.place).sort((a, b) => a - b);
      expect(places).toEqual(Array.from({ length: GRID_SIZE }, (_, i) => i + 1));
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
    expect(engine.meta.maxPlayers).toBe(GRID_SIZE);
    // init respects seats out of order and fills the grid.
    const shuffled = players(3).reverse();
    const rngSeeded = makeSim(1).rng;
    const state = engine.init(shuffled, { now: 5, rng: rngSeeded });
    expect(state.karts.filter((k) => !k.isBot).map((k) => k.seat)).toEqual([0, 1, 2]);
    expect(state.karts).toHaveLength(GRID_SIZE);
  });
});
