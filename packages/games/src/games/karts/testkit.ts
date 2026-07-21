import { createRng } from '@parlour/shared';
import type { EngineCtx, GameEvent, GamePlayer, Rng } from '@parlour/shared';

import type { Action, State } from './engine.js';
import { engine } from './engine.js';
import type { Track } from './track.js';
import { TRACKS, wrapAngle } from './track.js';

/**
 * Deterministic harness: a fake clock the tests advance by hand, plus a
 * centerline-following autopilot so races can be *driven* (through the real
 * engine API) rather than teleported.
 */

export interface Sim {
  state: State;
  now: number;
  rng: Rng;
  /** Every GameEvent emitted since construction, in order. */
  events: GameEvent[];
  ctx(): EngineCtx;
  /** Advance the fake clock and tick the engine in 50ms server beats. */
  run(ms: number): void;
  act(player: string, action: Action): void;
  /** Drive `player` along the centerline for `ms` (input refresh each beat). */
  drive(player: string, ms: number, opts?: { drift?: boolean }): void;
  /** Drive until `done(state)` or the time budget runs out. */
  driveUntil(player: string, maxMs: number, done: (s: State) => boolean): void;
}

export function players(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Racer ${i}`, seat: i }));
}

export const trackOf = (state: State): Track => TRACKS[state.trackId];

/** Steer toward a lookahead point on the centerline (the autopilot brain). */
export function steerAlong(
  track: Track,
  x: number,
  y: number,
  heading: number,
  idx: number,
): number {
  const n = track.samples.length;
  const ahead = track.samples[(idx + 12) % n]!;
  const err = wrapAngle(Math.atan2(ahead.y - y, ahead.x - x) - heading);
  return Math.max(-1, Math.min(1, err * 2.5));
}

export function makeSim(n: number, seed = 42): Sim {
  const rng = createRng(seed);
  const start = 1_000_000;
  const sim: Sim = {
    state: engine.init(players(n), { now: start, rng }),
    now: start,
    rng,
    events: [],
    ctx: () => ({ now: sim.now, rng }),
    run(ms: number): void {
      const end = sim.now + ms;
      while (sim.now < end) {
        sim.now = Math.min(sim.now + 50, end);
        const r = engine.tick!(sim.state, sim.ctx());
        if (r) {
          sim.state = r.state;
          if (r.events) sim.events.push(...r.events);
        }
      }
    },
    act(player: string, action: Action): void {
      const r = engine.applyAction(sim.state, player, action, sim.ctx());
      sim.state = r.state;
      if (r.events) sim.events.push(...r.events);
    },
    drive(player: string, ms: number, opts?: { drift?: boolean }): void {
      sim.driveUntil(player, ms, () => false);
      void opts;
    },
    driveUntil(player: string, maxMs: number, done: (s: State) => boolean): void {
      const end = sim.now + maxMs;
      while (sim.now < end && !done(sim.state)) {
        const k = sim.state.karts.find((p) => p.id === player)!;
        const track = trackOf(sim.state);
        const steer = steerAlong(track, k.body.x, k.body.y, k.body.heading, k.body.trackIdx);
        sim.act(player, { type: 'input', throttle: true, steer });
        sim.run(50);
      }
    },
  };
  return sim;
}
