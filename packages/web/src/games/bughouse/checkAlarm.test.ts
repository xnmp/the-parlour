import { describe, expect, it } from 'vitest';
import { enteredCheck } from './checkAlarm';

describe('enteredCheck', () => {
  it('fires on false -> true (newly checked)', () => {
    expect(enteredCheck(false, true)).toBe(true);
  });

  it('fires on undefined -> true (mount straight into check)', () => {
    expect(enteredCheck(undefined, true)).toBe(true);
  });

  it('stays silent on true -> true (still in check)', () => {
    expect(enteredCheck(true, true)).toBe(false);
  });

  it('stays silent on true -> false (check resolved)', () => {
    expect(enteredCheck(true, false)).toBe(false);
  });

  it('stays silent on false -> false', () => {
    expect(enteredCheck(false, false)).toBe(false);
  });

  it('stays silent on undefined -> false', () => {
    expect(enteredCheck(undefined, false)).toBe(false);
  });
});
