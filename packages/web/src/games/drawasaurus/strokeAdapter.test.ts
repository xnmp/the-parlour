import { describe, expect, it } from 'vitest';
import { CLEAR, UNDO } from '../../lib/strokes';
import { fromStrokeInput, toStrokeInput, toWebStrokes } from './strokeAdapter';

describe('toStrokeInput', () => {
  it('converts a plain stroke, rounding tuple points into {x,y} objects', () => {
    expect(toStrokeInput({ color: '#111', size: 4, points: [[1.4, 2.6], [3, 4]] })).toEqual({
      color: '#111',
      size: 4,
      points: [{ x: 1, y: 3 }, { x: 3, y: 4 }],
    });
  });

  it('maps the undo sentinel to a {color:"undo"} object', () => {
    expect(toStrokeInput(UNDO)).toEqual({ color: 'undo' });
  });

  it('maps the clear sentinel to a {color:"clear"} object', () => {
    expect(toStrokeInput(CLEAR)).toEqual({ color: 'clear' });
  });

  it('converts a fill op into a single-point payload with no size', () => {
    const fill = { kind: 'fill' as const, color: '#abc', size: 0, points: [[10.2, 20.9]] as [number, number][] };
    expect(toStrokeInput(fill)).toEqual({ color: '#abc', points: [{ x: 10, y: 21 }] });
  });
});

describe('toWebStrokes', () => {
  it('converts committed engine strokes into tuple-point web ops', () => {
    expect(
      toWebStrokes([{ kind: 'stroke', color: '#fff', size: 8, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }]),
    ).toEqual([{ color: '#fff', size: 8, points: [[1, 2], [3, 4]] }]);
  });

  it('converts committed engine fills into kind:"fill" web ops', () => {
    expect(toWebStrokes([{ kind: 'fill', color: '#0a0', points: [{ x: 9, y: 9 }] }])).toEqual([
      { kind: 'fill', color: '#0a0', size: 0, points: [[9, 9]] },
    ]);
  });

  it('returns an empty array for a blank canvas', () => {
    expect(toWebStrokes([])).toEqual([]);
  });

  it('round-trips a stroke through toStrokeInput back to the same {x,y} shape', () => {
    const engineOps = [{ kind: 'stroke' as const, color: '#0a0', size: 6, points: [{ x: 9, y: 9 }] }];
    const [web] = toWebStrokes(engineOps);
    expect(toStrokeInput(web!)).toEqual({ color: '#0a0', size: 6, points: [{ x: 9, y: 9 }] });
  });
});

describe('fromStrokeInput', () => {
  it('parses a plain stroke event payload into a web op', () => {
    expect(fromStrokeInput({ color: '#111', size: 4, points: [{ x: 1, y: 2 }] })).toEqual({
      color: '#111',
      size: 4,
      points: [[1, 2]],
    });
  });

  it('parses a fill event payload (no size) into a kind:"fill" web op', () => {
    expect(fromStrokeInput({ color: '#abc', points: [{ x: 5, y: 6 }] })).toEqual({
      kind: 'fill',
      color: '#abc',
      size: 0,
      points: [[5, 6]],
    });
  });

  it('parses the undo sentinel', () => {
    expect(fromStrokeInput({ color: 'undo' })).toBe(UNDO);
  });

  it('parses the clear sentinel', () => {
    expect(fromStrokeInput({ color: 'clear' })).toBe(CLEAR);
  });

  it('returns null for malformed payloads instead of throwing', () => {
    expect(fromStrokeInput(null)).toBeNull();
    expect(fromStrokeInput('nonsense')).toBeNull();
    expect(fromStrokeInput({ color: 123, points: [] })).toBeNull();
    expect(fromStrokeInput({ color: '#111', points: [{ x: 'a', y: 2 }] })).toBeNull();
    expect(fromStrokeInput({ color: '#111', points: [] })).toBeNull();
  });
});
