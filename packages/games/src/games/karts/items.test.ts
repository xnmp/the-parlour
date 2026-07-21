import { describe, expect, it } from 'vitest';
import { createRng } from '@parlour/shared';

import type { Shell } from './items.js';
import { GREEN_MAX_BOUNCES, GREEN_TTL_MS, rollItem, stepShell } from './items.js';
import { TRACKS, lateralOffset, nearestSampleIndex } from './track.js';

const track = TRACKS.circuit;

function greenAt(idx: number, dir: number): Shell {
  const s = track.samples[idx]!;
  return {
    id: 1,
    kind: 'green',
    x: s.x,
    y: s.y,
    dir,
    ttlMs: GREEN_TTL_MS,
    owner: 'p0',
    bounces: 0,
    targetId: null,
    trackIdx: idx,
  };
}

describe('item roulette', () => {
  it('rubber-bands: no comeback items up front, no leader junk at the back', () => {
    const rng = createRng(7);
    const comeback = ['star', 'lightning', 'blue', 'goldenMushroom', 'mushroom3'];
    const leaderJunk = ['banana', 'fakeBox', 'green'];
    for (let i = 0; i < 600; i++) {
      const leader = rollItem(rng, 1, 8);
      expect(comeback).not.toContain(leader);
      const tail = rollItem(rng, 8, 8);
      expect(leaderJunk).not.toContain(tail);
    }
  });

  it('the back of the pack sees the whole comeback arsenal', () => {
    const rng = createRng(11);
    const rolls = Array.from({ length: 800 }, () => rollItem(rng, 8, 8));
    for (const kind of ['star', 'lightning', 'blue', 'goldenMushroom', 'mushroom3', 'boo']) {
      expect(rolls).toContain(kind);
    }
  });

  it('is deterministic for a given seed', () => {
    const a = createRng(3);
    const b = createRng(3);
    for (let i = 0; i < 50; i++) expect(rollItem(a, 4, 8)).toBe(rollItem(b, 4, 8));
  });
});

describe('shells', () => {
  it('a green shell flies straight down the road', () => {
    const s = track.samples[30]!;
    let shell = greenAt(30, Math.atan2(s.dy, s.dx));
    const x0 = shell.x;
    const y0 = shell.y;
    for (let i = 0; i < 20; i++) {
      const r = stepShell(shell, track, null, 25);
      expect(r.alive).toBe(true);
      if (r.alive) shell = r.shell;
    }
    expect(Math.hypot(shell.x - x0, shell.y - y0)).toBeGreaterThan(200);
    expect(shell.bounces).toBe(0);
  });

  it('a green shell bounces off the wall and stays in bounds, then dies after max bounces', () => {
    // Fire one straight at the wall.
    const s = track.samples[80]!;
    let shell = greenAt(80, Math.atan2(s.dx, -s.dy));
    let alive = true;
    let bounces = 0;
    for (let i = 0; i < 4000 && alive; i++) {
      const r = stepShell(shell, track, null, 25);
      if (!r.alive) {
        alive = false;
        break;
      }
      shell = r.shell;
      bounces = shell.bounces;
      const idx = nearestSampleIndex(track, shell.x, shell.y);
      const off = Math.abs(lateralOffset(track, idx, shell.x, shell.y));
      expect(off).toBeLessThanOrEqual(track.samples[idx]!.halfWidth + track.offroadWidth + 2);
    }
    expect(alive).toBe(false); // ttl or bounce cap got it
    expect(bounces).toBeLessThanOrEqual(GREEN_MAX_BOUNCES);
    expect(bounces).toBeGreaterThan(0);
  });

  it('a blue shell shrugs off walls and crosses half the course to its prey', () => {
    const startIdx = 10;
    const targetIdx = Math.floor(track.samples.length / 2);
    const s = track.samples[startIdx]!;
    const t = track.samples[targetIdx]!;
    // Fire it straight at the wall — a spiny shell must not die there.
    let shell: Shell = {
      ...greenAt(startIdx, Math.atan2(s.dx, -s.dy)),
      kind: 'blue',
      ttlMs: 20_000,
      targetId: 'leader',
    };
    const target = { x: t.x, y: t.y };
    let minDist = Infinity;
    for (let i = 0; i < 2000; i++) {
      const r = stepShell(shell, track, target, 25);
      if (!r.alive) throw new Error('blue shell died en route');
      shell = r.shell;
      minDist = Math.min(minDist, Math.hypot(shell.x - target.x, shell.y - target.y));
      if (minDist < 10) break;
    }
    expect(minDist).toBeLessThan(10);
  });

  it('a red shell closes in on its target along the track', () => {
    const startIdx = 30;
    const targetIdx = 90; // well ahead, around track curvature
    const s = track.samples[startIdx]!;
    const t = track.samples[targetIdx]!;
    let shell: Shell = {
      ...greenAt(startIdx, Math.atan2(s.dy, s.dx)),
      kind: 'red',
      ttlMs: 9000,
      targetId: 'victim',
    };
    const target = { x: t.x, y: t.y };
    let minDist = Infinity;
    for (let i = 0; i < 600; i++) {
      const r = stepShell(shell, track, target, 25);
      if (!r.alive) break;
      shell = r.shell;
      minDist = Math.min(minDist, Math.hypot(shell.x - target.x, shell.y - target.y));
      if (minDist < 10) break;
    }
    expect(minDist).toBeLessThan(10);
  });
});
