import { describe, expect, it } from 'vitest';

import type { KartBody, KartInput } from './physics.js';
import {
  DRIFT_MIN_SPEED,
  IDLE_INPUT,
  MAX_SPEED,
  MINI_TURBO_MS,
  OFFROAD_FACTOR,
  SUPER_TURBO_MS,
  bodyAt,
  stepKart,
  turboTier,
} from './physics.js';
import { TRACKS, lateralOffset, nearestSampleIndex } from './track.js';

const track = TRACKS.circuit;

/** A body on the centerline at sample `idx`, aimed along the track. */
function onTrack(idx: number, speed = 0): KartBody {
  const s = track.samples[idx]!;
  return { ...bodyAt(s.x, s.y, Math.atan2(s.dy, s.dx), idx), speed };
}

function runSteps(body: KartBody, input: KartInput, steps: number, dtMs = 25): KartBody {
  let b = body;
  for (let i = 0; i < steps; i++) b = stepKart(b, input, track, dtMs).body;
  return b;
}

const THROTTLE: KartInput = { ...IDLE_INPUT, throttle: true };

describe('kart physics', () => {
  it('accelerates on the road toward (and never past) top speed', () => {
    // A long straight: keep re-aiming down the track so we stay on asphalt.
    let b = onTrack(20);
    for (let i = 0; i < 400; i++) {
      const s = track.samples[b.trackIdx]!;
      b = stepKart({ ...b, heading: Math.atan2(s.dy, s.dx) }, THROTTLE, track, 25).body;
    }
    expect(b.speed).toBeGreaterThan(MAX_SPEED * 0.95);
    expect(b.speed).toBeLessThanOrEqual(MAX_SPEED + 1);
  });

  it('coasts to a stop with no input', () => {
    let b = onTrack(20, MAX_SPEED);
    b = runSteps(b, IDLE_INPUT, 200);
    expect(Math.abs(b.speed)).toBeLessThan(20);
  });

  it('brake reverses the kart', () => {
    const b = runSteps(onTrack(20), { ...IDLE_INPUT, brake: true }, 120);
    expect(b.speed).toBeLessThan(-30);
  });

  it('steering turns the nose; straight input does not', () => {
    const straight = runSteps(onTrack(20, 200), THROTTLE, 20);
    const turned = runSteps(onTrack(20, 200), { ...THROTTLE, steer: 1 }, 20);
    expect(straight.heading).toBeCloseTo(onTrack(20).heading, 2);
    expect(turned.heading).not.toBeCloseTo(onTrack(20).heading, 2);
  });

  it('grass caps speed well below asphalt speed', () => {
    // Aim straight off the side of the track and floor it.
    const s = track.samples[40]!;
    const outward = Math.atan2(s.dx, -s.dy); // lateral direction
    let b = { ...bodyAt(s.x, s.y, outward, 40), speed: MAX_SPEED };
    b = runSteps(b, THROTTLE, 100);
    expect(b.offroad).toBe(true);
    expect(b.speed).toBeLessThanOrEqual(MAX_SPEED * OFFROAD_FACTOR * 1.1);
  });

  it('the wall keeps karts inside the boundary and scrubs speed', () => {
    const s = track.samples[60]!;
    const outward = Math.atan2(s.dx, -s.dy);
    let b = { ...bodyAt(s.x, s.y, outward, 60), speed: MAX_SPEED };
    let bonked = false;
    for (let i = 0; i < 200; i++) {
      const r = stepKart(b, THROTTLE, track, 25);
      b = r.body;
      bonked ||= r.bonked;
      const idx = nearestSampleIndex(track, b.x, b.y);
      const off = Math.abs(lateralOffset(track, idx, b.x, b.y));
      expect(off).toBeLessThanOrEqual(track.samples[idx]!.halfWidth + track.offroadWidth + 2);
    }
    expect(bonked).toBe(true);
  });

  it('drift charges through both turbo tiers and pays out a boost on release', () => {
    let b = onTrack(20, MAX_SPEED);
    expect(b.speed).toBeGreaterThan(DRIFT_MIN_SPEED);
    const drifting: KartInput = { ...THROTTLE, steer: 1, drift: true };

    b = stepKart(b, drifting, track, 25).body;
    expect(b.driftDir).toBe(1);

    // Hold to tier 1.
    while (b.driftCharge < MINI_TURBO_MS) b = stepKart(b, drifting, track, 25).body;
    expect(turboTier(b.driftCharge)).toBe(1);

    // Hold to tier 2, then release.
    while (b.driftCharge < SUPER_TURBO_MS) b = stepKart(b, drifting, track, 25).body;
    const r = stepKart(b, THROTTLE, track, 25);
    expect(r.driftBoostTier).toBe(2);
    expect(r.body.driftDir).toBe(0);
    expect(r.body.boostMs).toBeGreaterThan(1000);

    // Boost lifts speed beyond the normal cap.
    let boosted = r.body;
    for (let i = 0; i < 30 && boosted.boostMs > 0; i++) {
      const s = track.samples[boosted.trackIdx]!;
      boosted = stepKart({ ...boosted, heading: Math.atan2(s.dy, s.dx) }, THROTTLE, track, 25).body;
    }
    expect(boosted.speed).toBeGreaterThan(MAX_SPEED * 1.05);
  });

  it('no drift below the entry speed', () => {
    const b = stepKart(onTrack(20, DRIFT_MIN_SPEED * 0.5), { ...THROTTLE, steer: 1, drift: true }, track, 25).body;
    expect(b.driftDir).toBe(0);
  });

  it('spinning karts ignore steering and shed speed', () => {
    const spun: KartBody = { ...onTrack(20, MAX_SPEED), spinMs: 1000 };
    const after = runSteps(spun, { ...THROTTLE, steer: 1 }, 20);
    expect(after.heading).toBeCloseTo(spun.heading, 5);
    expect(after.speed).toBeLessThan(MAX_SPEED * 0.7);
    expect(after.spinMs).toBe(500);
  });

  it('driver classes matter: lights launch harder, heavies run faster flat-out', () => {
    const light = { accel: 1.16, top: 0.965, turn: 1.1 };
    const heavy = { accel: 0.85, top: 1.06, turn: 0.9 };
    const launch = (stats: typeof light, steps: number): number => {
      let b = onTrack(20);
      for (let i = 0; i < steps; i++) {
        const s = track.samples[b.trackIdx]!;
        b = stepKart({ ...b, heading: Math.atan2(s.dy, s.dx) }, THROTTLE, track, 25, stats).body;
      }
      return b.speed;
    };
    expect(launch(light, 20)).toBeGreaterThan(launch(heavy, 20)); // off the line
    expect(launch(heavy, 500)).toBeGreaterThan(launch(light, 500)); // terminal
  });

  it('void tracks report a fall instead of a wall bonk', () => {
    const ghost = TRACKS.ghost;
    const s = ghost.samples[80]!;
    const outward = Math.atan2(s.dx, -s.dy);
    let b = { ...bodyAt(s.x, s.y, outward, 80), speed: MAX_SPEED };
    let fell = false;
    for (let i = 0; i < 200 && !fell; i++) {
      const r = stepKart(b, THROTTLE, ghost, 25);
      b = r.body;
      fell = r.fell;
      expect(r.bonked).toBe(false);
    }
    expect(fell).toBe(true);
  });

  it('boost pads grant a boost when crossed forward', () => {
    const pad = track.boostPads[0]!;
    const heading = Math.atan2(pad.dy, pad.dx);
    const idx = nearestSampleIndex(track, pad.x, pad.y);
    const start = bodyAt(pad.x - pad.dx * 60, pad.y - pad.dy * 60, heading, idx);
    let b: KartBody = { ...start, speed: 250 };
    let boosted = false;
    for (let i = 0; i < 40; i++) {
      const r = stepKart(b, THROTTLE, track, 25);
      b = r.body;
      boosted ||= r.padBoosted;
    }
    expect(boosted).toBe(true);
  });
});
