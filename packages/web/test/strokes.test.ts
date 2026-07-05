import { describe, expect, it } from 'vitest';
import {
  appendSampled,
  CLEAR,
  distance,
  fillOp,
  MIN_SAMPLE_DIST,
  opKind,
  resolveStrokes,
  UNDO,
  type Point,
  type Stroke,
} from '../src/lib/strokes';

const stroke = (color: string): Stroke => ({ color, size: 4, points: [[1, 1], [2, 2]] });

describe('distance', () => {
  it('measures euclidean distance', () => {
    expect(distance([0, 0], [3, 4])).toBe(5);
  });
  it('is zero for identical points', () => {
    expect(distance([7, 7], [7, 7])).toBe(0);
  });
});

describe('appendSampled', () => {
  it('rounds and appends the first point', () => {
    expect(appendSampled([], 3.2, 4.8)).toEqual([[3, 5]]);
  });

  it('skips a point closer than the default sample distance', () => {
    const pts: Point[] = [[0, 0]];
    expect(appendSampled(pts, MIN_SAMPLE_DIST - 1, 0)).toBe(pts);
  });

  it('appends a point at or beyond the sample distance (new array)', () => {
    const pts: Point[] = [[0, 0]];
    const next = appendSampled(pts, 5, 0);
    expect(next).toEqual([[0, 0], [5, 0]]);
    expect(next).not.toBe(pts);
  });

  it('honors a custom minimum distance', () => {
    const pts: Point[] = [[0, 0]];
    expect(appendSampled(pts, 3, 0, 2)).toEqual([[0, 0], [3, 0]]);
  });
});

describe('opKind + sentinels', () => {
  it('treats an absent kind as a normal stroke', () => {
    expect(opKind({ color: 'x', size: 2, points: [] })).toBe('stroke');
  });

  it('fillOp carries the rounded point and fill kind', () => {
    expect(fillOp('#abc', 10.6, 20.2)).toEqual({
      kind: 'fill',
      color: '#abc',
      size: 0,
      points: [[11, 20]],
    });
  });
});

describe('resolveStrokes', () => {
  it('keeps normal strokes in order', () => {
    expect(resolveStrokes([stroke('a'), stroke('b')]).map((s) => s.color)).toEqual(['a', 'b']);
  });

  it('undo pops the most recent paintable op', () => {
    expect(resolveStrokes([stroke('a'), stroke('b'), UNDO]).map((s) => s.color)).toEqual(['a']);
  });

  it('clear empties the whole canvas', () => {
    expect(resolveStrokes([stroke('a'), stroke('b'), CLEAR])).toEqual([]);
  });

  it('clear then draw keeps only the later stroke', () => {
    expect(resolveStrokes([stroke('a'), CLEAR, stroke('b')]).map((s) => s.color)).toEqual(['b']);
  });

  it('retains fill ops as paintable, in sequence', () => {
    const out = resolveStrokes([stroke('a'), fillOp('#fff', 10, 20)]);
    expect(out).toHaveLength(2);
    expect(opKind(out[1]!)).toBe('fill');
  });

  it('undo pops a fill op just like a stroke', () => {
    expect(resolveStrokes([stroke('a'), fillOp('#fff', 1, 2), UNDO]).map((s) => s.color)).toEqual([
      'a',
    ]);
  });

  it('undo on an empty canvas is a no-op', () => {
    expect(resolveStrokes([UNDO])).toEqual([]);
  });

  it('does not mutate the input array', () => {
    const raw: Stroke[] = [stroke('a'), UNDO];
    const before = raw.length;
    resolveStrokes(raw);
    expect(raw).toHaveLength(before);
  });
});
