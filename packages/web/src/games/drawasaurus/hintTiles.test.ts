import { describe, expect, it } from 'vitest';
import { parseHintMask } from './hintTiles';

describe('parseHintMask', () => {
  it('maps underscores to blank tiles', () => {
    expect(parseHintMask('___')).toEqual([{ kind: 'blank' }, { kind: 'blank' }, { kind: 'blank' }]);
  });

  it('maps revealed letters to revealed tiles carrying the letter', () => {
    expect(parseHintMask('D_G')).toEqual([
      { kind: 'revealed', char: 'D' },
      { kind: 'blank' },
      { kind: 'revealed', char: 'G' },
    ]);
  });

  it('preserves a multi-word space as a gap, not a blank', () => {
    expect(parseHintMask('___ ______')).toEqual([
      { kind: 'blank' },
      { kind: 'blank' },
      { kind: 'blank' },
      { kind: 'space' },
      ...Array(6).fill({ kind: 'blank' }),
    ]);
  });

  it('returns an empty array for an empty mask', () => {
    expect(parseHintMask('')).toEqual([]);
  });
});
