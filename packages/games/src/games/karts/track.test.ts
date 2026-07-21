import { describe, expect, it } from 'vitest';

import {
  CHECKPOINT_COUNT,
  TRACKS,
  TRACK_IDS,
  arcAhead,
  arcAt,
  lateralOffset,
  nearestSampleIndex,
  startSlot,
} from './track.js';

describe('track geometry', () => {
  it('every track is a closed, evenly-sampled loop wide enough to race', () => {
    for (const id of TRACK_IDS) {
      const t = TRACKS[id];
      expect(t.samples.length).toBeGreaterThan(300);
      for (let i = 0; i < t.samples.length; i++) {
        const a = t.samples[i]!;
        const b = t.samples[(i + 1) % t.samples.length]!;
        const gap = Math.hypot(b.x - a.x, b.y - a.y);
        expect(gap).toBeLessThan(t.spacing * 2.5); // closed — no seam jump
        expect(a.halfWidth).toBeGreaterThanOrEqual(50);
        expect(Math.hypot(a.dx, a.dy)).toBeCloseTo(1, 5);
      }
    }
  });

  it('checkpoints are ordered and roughly evenly spread', () => {
    for (const id of TRACK_IDS) {
      const t = TRACKS[id];
      expect(t.checkpoints.length).toBe(CHECKPOINT_COUNT);
      const arcs = t.checkpoints.map((i) => i * t.spacing);
      for (let j = 1; j < arcs.length; j++) {
        const gap = arcAhead(t, arcs[j - 1]!, arcs[j]!);
        expect(gap).toBeGreaterThan(t.totalLength / CHECKPOINT_COUNT / 2);
        expect(gap).toBeLessThan((t.totalLength / CHECKPOINT_COUNT) * 2);
      }
    }
  });

  it('item boxes and boost pads sit on the road', () => {
    for (const id of TRACK_IDS) {
      const t = TRACKS[id];
      expect(t.itemBoxes.length).toBeGreaterThanOrEqual(6);
      expect(t.boostPads.length).toBeGreaterThanOrEqual(2);
      for (const p of [...t.itemBoxes, ...t.boostPads]) {
        const idx = nearestSampleIndex(t, p.x, p.y);
        expect(Math.abs(lateralOffset(t, idx, p.x, p.y))).toBeLessThanOrEqual(
          t.samples[idx]!.halfWidth,
        );
      }
    }
  });

  it('start grid slots are on the road, behind the start line, facing forward', () => {
    for (const id of TRACK_IDS) {
      const t = TRACKS[id];
      const startArc = t.checkpoints[0]! * t.spacing;
      for (let i = 0; i < 8; i++) {
        const slot = startSlot(t, i);
        const idx = nearestSampleIndex(t, slot.x, slot.y);
        const s = t.samples[idx]!;
        expect(Math.abs(lateralOffset(t, idx, slot.x, slot.y))).toBeLessThan(s.halfWidth);
        // Behind the line: a short forward arc distance to the start.
        const d = arcAhead(t, arcAt(t, idx, slot.x, slot.y), startArc);
        expect(d).toBeGreaterThan(20);
        expect(d).toBeLessThan(400);
        // Facing along the track.
        const dot = Math.cos(slot.heading) * s.dx + Math.sin(slot.heading) * s.dy;
        expect(dot).toBeGreaterThan(0.9);
      }
    }
  });

  it('hinted nearest-sample lookup agrees with the full scan as a point walks the lap', () => {
    const t = TRACKS.circuit;
    let hint = 0;
    for (let i = 0; i < t.samples.length; i += 5) {
      const s = t.samples[i]!;
      // Wobble off the centerline to make it a real query.
      const x = s.x - s.dy * 30;
      const y = s.y + s.dx * 30;
      const full = nearestSampleIndex(t, x, y);
      hint = nearestSampleIndex(t, x, y, hint);
      expect(hint).toBe(full);
    }
  });

  it('arc positions increase monotonically walking the centerline', () => {
    const t = TRACKS.donut;
    let prev = arcAt(t, 0, t.samples[0]!.x, t.samples[0]!.y);
    for (let i = 1; i < t.samples.length; i++) {
      const s = t.samples[i]!;
      const arc = arcAt(t, i, s.x, s.y);
      const step = arcAhead(t, prev, arc);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(t.spacing * 3);
      prev = arc;
    }
  });
});
