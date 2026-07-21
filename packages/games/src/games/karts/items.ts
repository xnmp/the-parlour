import type { Rng } from '@parlour/shared';
import type { Track } from './track.js';
import { arcAhead, arcAt, lateralOffset, nearestSampleIndex, wrapAngle } from './track.js';

/**
 * The full MK64-parity arsenal: singles and triples of shells and mushrooms,
 * banana bunches, the golden mushroom, the spiny blue shell, the fake item
 * box, Boo, star and lightning. This module owns the roulette (rank-weighted
 * rubber-banding) and projectile flight; hit resolution lives in the engine.
 */

export type ItemKind =
  | 'mushroom'
  | 'mushroom3'
  | 'goldenMushroom'
  | 'green'
  | 'green3'
  | 'red'
  | 'red3'
  | 'banana'
  | 'banana3'
  | 'star'
  | 'lightning'
  | 'blue'
  | 'fakeBox'
  | 'boo';

export const ITEM_REVEAL_MS = 1400; // roulette spin before the item is usable

/** Stock granted on pickup (golden mushroom is time-limited, not use-limited). */
export const ITEM_USES: Record<ItemKind, number> = {
  mushroom: 1,
  mushroom3: 3,
  goldenMushroom: 99,
  green: 1,
  green3: 3,
  red: 1,
  red3: 3,
  banana: 1,
  banana3: 3,
  star: 1,
  lightning: 1,
  blue: 1,
  fakeBox: 1,
  boo: 1,
};

/** How long the golden mushroom keeps giving after its first press. */
export const GOLDEN_MS = 7500;

type WeightRow = readonly [ItemKind, number];

const FRONT: readonly WeightRow[] = [
  ['banana', 3.5],
  ['green', 3],
  ['fakeBox', 2],
  ['banana3', 1],
  ['red', 1],
  ['mushroom', 0.5],
  ['boo', 0.5],
];

const MID: readonly WeightRow[] = [
  ['red', 2.5],
  ['green', 2],
  ['mushroom', 2],
  ['green3', 1.5],
  ['red3', 1],
  ['banana', 1],
  ['banana3', 1],
  ['boo', 1],
  ['fakeBox', 0.5],
  ['star', 0.3],
];

const BACK: readonly WeightRow[] = [
  ['mushroom3', 3],
  ['red3', 1.5],
  ['star', 1.5],
  ['goldenMushroom', 1.5],
  ['blue', 1.2],
  ['lightning', 1],
  ['mushroom', 1],
  ['boo', 0.8],
  ['green3', 0.5],
];

/**
 * Rank-weighted roll. `place` is 1-based, `count` the field size. Leaders get
 * defensive junk; the back of the pack gets comeback power. Invariants the
 * tests pin down: 1st never rolls the comeback set (star, lightning, blue,
 * golden, triple mushrooms); last never rolls the leader set (single banana,
 * fake box, single green).
 */
export function rollItem(rng: Rng, place: number, count: number): ItemKind {
  const f = count <= 1 ? 0 : (place - 1) / (count - 1);
  const weights = f < 1 / 3 ? FRONT : f < 2 / 3 ? MID : BACK;
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [kind, w] of weights) {
    r -= w;
    if (r < 0) return kind;
  }
  return weights[weights.length - 1]![0];
}

// ── Projectiles ────────────────────────────────────────────────────────────

export const GREEN_SPEED = 470;
export const RED_SPEED = 430;
export const BLUE_SPEED = 600;
export const GREEN_TTL_MS = 7000;
export const RED_TTL_MS = 9000;
export const BLUE_TTL_MS = 20_000;
export const GREEN_MAX_BOUNCES = 5;
export const SHELL_RADIUS = 10;
/** Straight-line range at which a homing shell stops track-following. */
export const RED_HOMING_RANGE = 240;

export type ShellKind = 'green' | 'red' | 'blue';

export interface Shell {
  readonly id: number;
  readonly kind: ShellKind;
  readonly x: number;
  readonly y: number;
  /** Flight direction, radians. */
  readonly dir: number;
  readonly ttlMs: number;
  readonly owner: string;
  readonly bounces: number;
  /** Homing shells: the kart hunted (red = next ahead, blue = the leader). */
  readonly targetId: string | null;
  readonly trackIdx: number;
}

/** A dropped hazard: banana peel or fake item box. */
export interface Hazard {
  readonly id: number;
  readonly kind: 'banana' | 'fakeBox';
  readonly x: number;
  readonly y: number;
  readonly owner: string;
}

export type ShellStep = { alive: true; shell: Shell; bounced: boolean } | { alive: false };

/**
 * Advance one shell by dtMs. Greens fly straight and bounce off the wall;
 * reds follow the track toward their target until close, then home; blues do
 * the same but faster, and no wall can stop them.
 */
export function stepShell(
  shell: Shell,
  track: Track,
  target: { x: number; y: number } | null,
  dtMs: number,
): ShellStep {
  const dt = dtMs / 1000;
  const ttlMs = shell.ttlMs - dtMs;
  if (ttlMs <= 0) return { alive: false };

  let dir = shell.dir;
  const speed = shell.kind === 'green' ? GREEN_SPEED : shell.kind === 'red' ? RED_SPEED : BLUE_SPEED;

  if (shell.kind !== 'green' && target) {
    const dx = target.x - shell.x;
    const dy = target.y - shell.y;
    if (dx * dx + dy * dy < RED_HOMING_RANGE * RED_HOMING_RANGE) {
      dir = Math.atan2(dy, dx);
    } else {
      // Follow the road: head along the tangent, signed toward the target's
      // shorter way round, gently pulled to the centerline so corners work.
      const idx = shell.trackIdx;
      const s = track.samples[idx]!;
      const shellArc = arcAt(track, idx, shell.x, shell.y);
      const tIdx = nearestSampleIndex(track, target.x, target.y, idx);
      const targetArc = arcAt(track, tIdx, target.x, target.y);
      const fwd = arcAhead(track, shellArc, targetArc) <= track.totalLength / 2 ? 1 : -1;
      const tangent = Math.atan2(s.dy * fwd, s.dx * fwd);
      const centerPull = Math.max(-0.5, Math.min(0.5, -lateralOffset(track, idx, shell.x, shell.y) / 80));
      dir = tangent + centerPull * -fwd * 0.6;
      // Steer smoothly rather than snapping.
      dir = shell.dir + wrapAngle(dir - shell.dir) * Math.min(1, dt * 8);
    }
  }

  let x = shell.x + Math.cos(dir) * speed * dt;
  let y = shell.y + Math.sin(dir) * speed * dt;
  let bounces = shell.bounces;
  let bounced = false;

  let trackIdx = nearestSampleIndex(track, x, y, shell.trackIdx);
  const sample = track.samples[trackIdx]!;
  const off = lateralOffset(track, trackIdx, x, y);
  const wallAt = sample.halfWidth + track.offroadWidth;
  if (Math.abs(off) > wallAt) {
    if (shell.kind === 'red') return { alive: false };
    if (shell.kind === 'blue') {
      // Nothing stops a spiny shell: slide back onto the ribbon.
      const clampedOff = Math.sign(off) * (wallAt - 4);
      x += -sample.dy * (clampedOff - off);
      y += sample.dx * (clampedOff - off);
      trackIdx = nearestSampleIndex(track, x, y, trackIdx);
    } else {
      bounces += 1;
      if (bounces > GREEN_MAX_BOUNCES) return { alive: false };
      bounced = true;
      // Reflect across the wall tangent: flip the lateral velocity component.
      const nx = -sample.dy * Math.sign(off);
      const ny = sample.dx * Math.sign(off);
      const vx = Math.cos(dir);
      const vy = Math.sin(dir);
      const dot = vx * nx + vy * ny;
      dir = Math.atan2(vy - 2 * dot * ny, vx - 2 * dot * nx);
      const clampedOff = Math.sign(off) * (wallAt - 2);
      x += -sample.dy * (clampedOff - off);
      y += sample.dx * (clampedOff - off);
      trackIdx = nearestSampleIndex(track, x, y, trackIdx);
    }
  }

  return { alive: true, shell: { ...shell, x, y, dir, ttlMs, bounces, trackIdx }, bounced };
}
