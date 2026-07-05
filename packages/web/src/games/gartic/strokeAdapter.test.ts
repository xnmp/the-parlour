import { describe, expect, it } from 'vitest';
import { CLEAR, UNDO } from '../../lib/strokes';
import { toStrokeInputs, toWebStrokes } from './strokeAdapter';

describe('toStrokeInputs', () => {
  it('converts a plain stroke, rounding tuple points into {x,y} objects', () => {
    const out = toStrokeInputs([{ color: '#111', size: 4, points: [[1.4, 2.6], [3, 4]] }]);
    expect(out).toEqual([
      { color: '#111', size: 4, points: [{ x: 1, y: 3 }, { x: 3, y: 4 }] },
    ]);
  });

  it('maps the undo sentinel to the string "undo"', () => {
    expect(toStrokeInputs([UNDO])).toEqual(['undo']);
  });

  it('maps the clear sentinel to the string "clear"', () => {
    expect(toStrokeInputs([CLEAR])).toEqual(['clear']);
  });

  it('preserves the fill kind so it round-trips as a flood fill, not a dot', () => {
    const fill = { kind: 'fill' as const, color: '#abc', size: 0, points: [[10, 20]] as [number, number][] };
    expect(toStrokeInputs([fill])).toEqual([{ kind: 'fill', color: '#abc', size: 0, points: [{ x: 10, y: 20 }] }]);
  });

  it('preserves stream order across a mix of strokes and sentinels', () => {
    const s1 = { color: 'a', size: 1, points: [[0, 0]] as [number, number][] };
    const s2 = { color: 'b', size: 2, points: [[5, 5]] as [number, number][] };
    expect(toStrokeInputs([s1, UNDO, s2, CLEAR])).toEqual([
      { color: 'a', size: 1, points: [{ x: 0, y: 0 }] },
      'undo',
      { color: 'b', size: 2, points: [{ x: 5, y: 5 }] },
      'clear',
    ]);
  });
});

describe('toWebStrokes', () => {
  it('converts committed engine strokes into tuple-point web ops', () => {
    const out = toWebStrokes([
      { color: '#fff', size: 8, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] },
    ]);
    expect(out).toEqual([{ color: '#fff', size: 8, points: [[1, 2], [3, 4]] }]);
  });

  it('returns an empty array for a blank (timed-out) drawing', () => {
    expect(toWebStrokes([])).toEqual([]);
  });

  it('preserves the fill kind so StrokePlayer replays it as a flood fill', () => {
    const out = toWebStrokes([{ kind: 'fill', color: '#0a0', size: 0, points: [{ x: 9, y: 9 }] }]);
    expect(out).toEqual([{ kind: 'fill', color: '#0a0', size: 0, points: [[9, 9]] }]);
  });

  it('round-trips through toStrokeInputs back to the same {x,y} shape', () => {
    const engineStrokes = [{ color: '#0a0', size: 6, points: [{ x: 9, y: 9 }] }];
    const web = toWebStrokes(engineStrokes);
    expect(toStrokeInputs(web)).toEqual(engineStrokes);
  });

  it('round-trips a fill op through toStrokeInputs, kind intact', () => {
    const engineStrokes = [{ kind: 'fill' as const, color: '#0a0', size: 0, points: [{ x: 9, y: 9 }] }];
    const web = toWebStrokes(engineStrokes);
    expect(toStrokeInputs(web)).toEqual(engineStrokes);
  });
});
