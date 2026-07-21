import type { Track } from './track.js';
import { lateralOffset, nearestSampleIndex, wrapAngle } from './track.js';

/**
 * Kart handling model — scalar forward speed + heading, with a drift state
 * machine (Mario-Kart-style hop → slide → mini-turbo). Pure: one substep in,
 * one new body out. Shared verbatim by the server engine and the client's
 * local prediction, which is what keeps prediction honest.
 */

export interface KartInput {
  readonly throttle: boolean;
  readonly brake: boolean;
  /** -1..1, left negative (screen-left when driving "up" the heading). */
  readonly steer: number;
  readonly drift: boolean;
}

export const IDLE_INPUT: KartInput = { throttle: false, brake: false, steer: 0, drift: false };

export interface KartBody {
  readonly x: number;
  readonly y: number;
  /** Radians; 0 = +x. */
  readonly heading: number;
  /** Forward speed, units/s (negative = reversing). */
  readonly speed: number;
  readonly driftDir: -1 | 0 | 1;
  /** Accumulated drift charge, ms. */
  readonly driftCharge: number;
  readonly boostMs: number;
  readonly spinMs: number;
  readonly starMs: number;
  readonly shrinkMs: number;
  readonly offroad: boolean;
  /** Nearest-sample hint for O(window) track lookups. */
  readonly trackIdx: number;
}

export interface StepResult {
  readonly body: KartBody;
  readonly bonked: boolean;
  readonly padBoosted: boolean;
  readonly driftBoostTier: 0 | 1 | 2;
  /** Void tracks only: the kart left the ribbon and is now falling. */
  readonly fell: boolean;
}

/** Driver-class multipliers over the base handling model. */
export interface DriverStats {
  readonly accel: number;
  readonly top: number;
  readonly turn: number;
}

export const NEUTRAL_STATS: DriverStats = { accel: 1, top: 1, turn: 1 };

// ── Tuning ─────────────────────────────────────────────────────────────────
export const MAX_SPEED = 340; // units/s on asphalt
export const REVERSE_SPEED = 110;
export const ACCEL_RATE = 1.35; // exponential approach constants, 1/s
export const COAST_RATE = 1.1;
export const BRAKE_RATE = 3.4;
export const STEER_RATE = 2.55; // rad/s at full grip
export const OFFROAD_FACTOR = 0.42; // default; tracks may override (Track.offroadFactor)
export const BOOST_FACTOR = 1.34;
export const STAR_FACTOR = 1.16;
export const SHRINK_FACTOR = 0.72;
export const DRIFT_MIN_SPEED = 0.5 * MAX_SPEED;
export const DRIFT_KEEP_SPEED = 0.3 * MAX_SPEED;
export const DRIFT_SLIP = 0.32; // rad the velocity lags the nose while sliding
export const DRIFT_TURN = 1.9; // rad/s baseline while sliding
export const DRIFT_STEER_MOD = 1.5; // extra rad/s steering into the slide
export const MINI_TURBO_MS = 700; // tier 1 charge
export const SUPER_TURBO_MS = 1650; // tier 2 charge
export const MINI_TURBO_BOOST_MS = 620;
export const SUPER_TURBO_BOOST_MS = 1150;
export const PAD_BOOST_MS = 800;
export const WALL_BOUNCE_KEEP = 0.45; // speed retained on a wall bonk
export const BONK_MIN_SPEED = 130; // below this a wall touch is a scrape, not a bonk
export const KART_RADIUS = 16;

/** Drift charge tier for a charge value (0 = none yet). */
export function turboTier(chargeMs: number): 0 | 1 | 2 {
  if (chargeMs >= SUPER_TURBO_MS) return 2;
  if (chargeMs >= MINI_TURBO_MS) return 1;
  return 0;
}

/** Top speed multiplier for the body's current modifiers (offroad aside). */
export function speedFactor(body: KartBody): number {
  let f = 1;
  if (body.boostMs > 0) f *= BOOST_FACTOR;
  if (body.starMs > 0) f *= STAR_FACTOR;
  if (body.shrinkMs > 0) f *= SHRINK_FACTOR;
  return f;
}

const approach = (value: number, target: number, rate: number, dt: number): number =>
  value + (target - value) * (1 - Math.exp(-rate * dt));

/** Advance one kart by `dtMs` (call with substeps ≤ ~35ms). */
export function stepKart(
  body: KartBody,
  input: KartInput,
  track: Track,
  dtMs: number,
  stats: DriverStats = NEUTRAL_STATS,
): StepResult {
  const dt = dtMs / 1000;
  let { heading, speed, driftDir, driftCharge, boostMs, spinMs, starMs, shrinkMs } = body;
  let bonked = false;
  let padBoosted = false;
  let driftBoostTier: 0 | 1 | 2 = 0;

  const spinning = spinMs > 0;
  const steer = spinning ? 0 : Math.max(-1, Math.min(1, input.steer));
  const throttle = !spinning && input.throttle;
  const brake = !spinning && input.brake;

  // ── Drift state machine ──────────────────────────────────────────────────
  const wantsDrift = !spinning && input.drift;
  if (driftDir === 0) {
    if (wantsDrift && steer !== 0 && speed > DRIFT_MIN_SPEED) {
      driftDir = steer > 0 ? 1 : -1;
      driftCharge = 0;
    }
  } else if (!wantsDrift || speed < DRIFT_KEEP_SPEED || spinning) {
    // Release (or fumble): cash in the charge as a boost.
    driftBoostTier = turboTier(driftCharge);
    if (driftBoostTier === 2) boostMs = Math.max(boostMs, SUPER_TURBO_BOOST_MS);
    else if (driftBoostTier === 1) boostMs = Math.max(boostMs, MINI_TURBO_BOOST_MS);
    if (speed < DRIFT_KEEP_SPEED || spinning) driftBoostTier = 0; // fumbled, no spark payoff
    driftDir = 0;
    driftCharge = 0;
  } else {
    const leaning = steer * driftDir > 0;
    driftCharge += dtMs * (leaning ? 1.7 : 1);
  }

  // ── Steering ─────────────────────────────────────────────────────────────
  const grip = Math.min(1, Math.abs(speed) / 150) * track.steerGrip * stats.turn;
  if (driftDir !== 0) {
    heading += driftDir * (DRIFT_TURN + Math.max(0, steer * driftDir) * DRIFT_STEER_MOD) * grip * dt;
  } else if (steer !== 0 && speed !== 0) {
    heading += steer * STEER_RATE * grip * Math.sign(speed) * dt;
  }
  heading = wrapAngle(heading);

  // ── Longitudinal ─────────────────────────────────────────────────────────
  const factor = speedFactor(body);
  const surface = body.offroad && body.boostMs <= 0 && body.starMs <= 0 ? track.offroadFactor : 1;
  const top = MAX_SPEED * stats.top * factor * surface;
  if (boostMs > 0) {
    speed = approach(speed, top, ACCEL_RATE * stats.accel * 2.2, dt);
  } else if (throttle && !brake) {
    speed = approach(speed, top, ACCEL_RATE * stats.accel, dt);
  } else if (brake) {
    speed = approach(speed, -REVERSE_SPEED * surface, BRAKE_RATE, dt);
  } else {
    speed = approach(speed, 0, COAST_RATE * (spinning ? 3 : 1), dt);
  }
  if (speed > top && surface < 1) speed = approach(speed, top, BRAKE_RATE, dt); // grass scrubs boost-less overspeed

  // ── Integrate position (drift slides the velocity behind the nose) ───────
  const moveDir = driftDir !== 0 ? heading - driftDir * DRIFT_SLIP : heading;
  let x = body.x + Math.cos(moveDir) * speed * dt;
  let y = body.y + Math.sin(moveDir) * speed * dt;

  // ── Track surface / wall (or, on void tracks, the drop) ─────────────────
  let fell = false;
  let trackIdx = nearestSampleIndex(track, x, y, body.trackIdx);
  const sample = track.samples[trackIdx]!;
  const off = lateralOffset(track, trackIdx, x, y);
  const wallAt = sample.halfWidth + track.offroadWidth;
  const offroad = Math.abs(off) > sample.halfWidth;
  if (Math.abs(off) > wallAt) {
    if (track.theme.void) {
      fell = true; // no rail out there — Lakitu's problem now
    } else {
      // Clamp back to the wall along the lateral normal and scrub speed.
      const clampedOff = Math.sign(off) * wallAt;
      x += -sample.dy * (clampedOff - off);
      y += sample.dx * (clampedOff - off);
      if (Math.abs(speed) > BONK_MIN_SPEED) {
        bonked = true;
        speed *= WALL_BOUNCE_KEEP;
      } else {
        speed *= 0.92;
      }
      trackIdx = nearestSampleIndex(track, x, y, trackIdx);
    }
  }

  // ── Boost pads ───────────────────────────────────────────────────────────
  for (const pad of track.boostPads) {
    const d2 = (pad.x - x) * (pad.x - x) + (pad.y - y) * (pad.y - y);
    if (d2 < pad.radius * pad.radius) {
      const along = Math.cos(heading) * pad.dx + Math.sin(heading) * pad.dy;
      if (along > 0.2 && boostMs < PAD_BOOST_MS) {
        boostMs = PAD_BOOST_MS;
        padBoosted = true;
      }
    }
  }

  // ── Timers ───────────────────────────────────────────────────────────────
  boostMs = Math.max(0, boostMs - dtMs);
  spinMs = Math.max(0, spinMs - dtMs);
  starMs = Math.max(0, starMs - dtMs);
  shrinkMs = Math.max(0, shrinkMs - dtMs);

  return {
    body: {
      x,
      y,
      heading,
      speed,
      driftDir,
      driftCharge,
      boostMs,
      spinMs,
      starMs,
      shrinkMs,
      offroad,
      trackIdx,
    },
    bonked,
    padBoosted,
    driftBoostTier,
    fell,
  };
}

/** A fresh body at a start-grid pose. */
export function bodyAt(x: number, y: number, heading: number, trackIdx: number): KartBody {
  return {
    x,
    y,
    heading,
    speed: 0,
    driftDir: 0,
    driftCharge: 0,
    boostMs: 0,
    spinMs: 0,
    starMs: 0,
    shrinkMs: 0,
    offroad: false,
    trackIdx,
  };
}
