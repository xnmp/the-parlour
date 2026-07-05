import { describe, expect, it } from 'vitest';
import { bestScienceScore, scoreFixed } from './science.js';

describe('scoreFixed', () => {
  it('scores count² per symbol plus 7 per complete triad', () => {
    expect(scoreFixed({ compass: 1, gear: 1, tablet: 1 })).toBe(1 + 1 + 1 + 7);
    expect(scoreFixed({ compass: 2, gear: 0, tablet: 0 })).toBe(4);
    expect(scoreFixed({ compass: 3, gear: 2, tablet: 1 })).toBe(9 + 4 + 1 + 7);
  });
});

describe('bestScienceScore wildcard assignment', () => {
  it('assigns a wildcard as a 4th of a symbol when that beats completing a triad', () => {
    // compass=4, gear=4, tablet=0. Completing the triad (→tablet) yields
    // 16+16+1+7 = 40; piling onto a symbol (→compass/gear) yields 16+25 = 41.
    expect(scoreFixed({ compass: 4, gear: 4, tablet: 1 })).toBe(40); // wild → tablet
    expect(scoreFixed({ compass: 5, gear: 4, tablet: 0 })).toBe(41); // wild → compass
    expect(bestScienceScore({ compass: 4, gear: 4, tablet: 0 }, 1)).toBe(41);
  });

  it('completes a triad when that is the better use of the wildcard', () => {
    // compass=3, gear=3, tablet=0: →tablet gives 9+9+1+7 = 26 > →gear 9+16 = 25.
    expect(bestScienceScore({ compass: 3, gear: 3, tablet: 0 }, 1)).toBe(26);
  });

  it('optimises two wildcards (Babylon + Scientists) jointly', () => {
    // From (1,1,1): best is dumping both on one symbol → (3,1,1) = 9+1+1+7 = 18.
    expect(bestScienceScore({ compass: 1, gear: 1, tablet: 1 }, 2)).toBe(18);
    // From (4,4,0): both onto one symbol → (6,4,0) = 36+16 = 52.
    expect(bestScienceScore({ compass: 4, gear: 4, tablet: 0 }, 2)).toBe(52);
  });

  it('falls back to the fixed score with no wildcards', () => {
    expect(bestScienceScore({ compass: 2, gear: 2, tablet: 2 }, 0)).toBe(12 + 14);
  });
});
