import type { Rng } from '@parlour/shared';
import type { Track } from './track.js';
import { arcAhead, arcAt, lateralOffset, nearestSampleIndex, wrapAngle } from './track.js';

/**
 * Items: the roulette (rank-weighted, rubber-band style) and projectile
 * flight. Hit resolution lives in the engine, which owns the kart list.
 */

export type ItemKind = 'mushroom' | 'green' | 'red' | 'banana' | 'star' | 'lightning';

export const ITEM_REVEAL_MS = 1400; // roulette spin before the item is usable

/**
 * Rank-weighted roll. `place` is 1-based, `count` the field size. Leaders get
 * defensive junk; the back of the pack gets comeback power. Invariants the
 * tests pin down: 1st never rolls star/lightning, last never rolls banana.
 */
export function rollItem(rng: Rng, place: number, count: number): ItemKind {
  const f = count <= 1 ? 0 : (place - 1) / (count - 1);
  let weights: [ItemKind, number][];
  if (f < 1 / 3) {
    weights = [
      ['banana', 4],
      ['green', 4],
      ['mushroom', 1.5],
      ['red', 1],
    ];
  } else if (f < 2 / 3) {
    weights = [
      ['green', 3],
      ['red', 3],
      ['mushroom', 2.5],
      ['banana', 1],
      ['star', 0.5],
    ];
  } else {
    weights = [
      ['mushroom', 3.5],
      ['red', 2.5],
      ['star', 1.5],
      ['lightning', 1],
      ['green', 1],
    ];
  }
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
export const GREEN_TTL_MS = 7000;
export const RED_TTL_MS = 9000;
export const GREEN_MAX_BOUNCES = 5;
export const SHELL_RADIUS = 10;
/** Straight-line range at which a red shell stops track-following and homes. */
export const RED_HOMING_RANGE = 240;

export interface Shell {
  readonly id: number;
  readonly kind: 'green' | 'red';
  readonly x: number;
  readonly y: number;
  /** Flight direction, radians. */
  readonly dir: number;
  readonly ttlMs: number;
  readonly owner: string;
  readonly bounces: number;
  /** Red only: the kart it hunts (null = fired from 1st, flies straight). */
  readonly targetId: string | null;
  readonly trackIdx: number;
}

export interface BananaDrop {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly owner: string;
}

export type ShellStep = { alive: true; shell: Shell; bounced: boolean } | { alive: false };

/**
 * Advance one shell by dtMs. Greens fly straight and bounce off the wall;
 * reds follow the track toward `target` until close, then home directly.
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
  const speed = shell.kind === 'green' ? GREEN_SPEED : RED_SPEED;

  if (shell.kind === 'red' && target) {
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

  return { alive: true, shell: { ...shell, x, y, dir, ttlMs, bounces, trackIdx }, bounced };
}
