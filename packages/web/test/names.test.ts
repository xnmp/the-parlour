import { describe, expect, it } from 'vitest';
import { ADJECTIVES, generateName, NAME_SPACE, NOUNS } from '../src/lib/names';

describe('generateName', () => {
  it('produces "Adjective Noun" from the head of each list at rand=0', () => {
    expect(generateName(() => 0)).toBe(`${ADJECTIVES[0]} ${NOUNS[0]}`);
  });

  it('draws adjective then noun on successive rand() calls', () => {
    let call = 0;
    const rand = () => (call++ === 0 ? 0.5 : 0);
    const adj = ADJECTIVES[Math.floor(0.5 * ADJECTIVES.length)];
    expect(generateName(rand)).toBe(`${adj} ${NOUNS[0]}`);
  });

  it('always yields two words, each drawn from its own list', () => {
    for (let i = 0; i < 300; i++) {
      const parts = generateName().split(' ');
      expect(parts).toHaveLength(2);
      expect(ADJECTIVES).toContain(parts[0]);
      expect(NOUNS).toContain(parts[1]);
    }
  });

  it('clamps a rand() of exactly 1 (outside the [0,1) contract)', () => {
    expect(generateName(() => 1)).toBe(`${ADJECTIVES.at(-1)} ${NOUNS.at(-1)}`);
  });

  it('does not throw on a NaN rand()', () => {
    expect(() => generateName(() => Number.NaN)).not.toThrow();
  });

  it('exposes ~40-word lists and their product as NAME_SPACE', () => {
    expect(ADJECTIVES).toHaveLength(40);
    expect(NOUNS).toHaveLength(40);
    expect(NAME_SPACE).toBe(ADJECTIVES.length * NOUNS.length);
  });
});
