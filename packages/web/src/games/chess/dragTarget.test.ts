import { describe, expect, it } from 'vitest';
import { isLegalDropTarget } from './dragTarget';
import type { Square } from './moves';

describe('isLegalDropTarget', () => {
  it('returns true when the square is a key in targetInfo', () => {
    const targetInfo = new Map<Square, boolean>([
      ['e4', false],
      ['d5', true],
    ]);
    expect(isLegalDropTarget('e4', targetInfo)).toBe(true);
    expect(isLegalDropTarget('d5', targetInfo)).toBe(true);
  });

  it('returns false when the square is absent from targetInfo', () => {
    const targetInfo = new Map<Square, boolean>([['e4', false]]);
    expect(isLegalDropTarget('a1', targetInfo)).toBe(false);
  });

  it('returns false for an empty targetInfo map', () => {
    expect(isLegalDropTarget('e4', new Map())).toBe(false);
  });
});
