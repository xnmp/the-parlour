import { describe, expect, it } from 'vitest';
import { countUpValue } from './useCountUp';

describe('countUpValue', () => {
  it('starts at 0 for a positive target', () => {
    expect(countUpValue(50, 0, 700)).toBe(0);
  });

  it('reaches the exact target once elapsed meets the duration', () => {
    expect(countUpValue(50, 700, 700)).toBe(50);
  });

  it('reaches the exact target past the duration too', () => {
    expect(countUpValue(50, 5000, 700)).toBe(50);
  });

  it('counts down toward a negative target (drawer scoring zero guesses)', () => {
    expect(countUpValue(-5, 0, 700)).toBe(0);
    expect(countUpValue(-5, 700, 700)).toBe(-5);
  });

  it('is monotonic toward the target as time advances', () => {
    const a = countUpValue(50, 100, 700);
    const b = countUpValue(50, 400, 700);
    const c = countUpValue(50, 700, 700);
    expect(a).toBeLessThanOrEqual(b);
    expect(b).toBeLessThanOrEqual(c);
  });

  it('returns the target immediately when duration is zero or negative', () => {
    expect(countUpValue(42, 0, 0)).toBe(42);
    expect(countUpValue(42, 0, -10)).toBe(42);
  });
});
