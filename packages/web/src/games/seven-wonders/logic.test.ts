import { describe, expect, it } from 'vitest';
import type { HandCardView, ScoreBreakdown } from '@parlour/games/seven-wonders/engine.js';
import {
  affordOf,
  buildableDiscards,
  categoriesRevealedBetween,
  describeCard,
  groupCity,
  neighbors,
  parseMilitaryResults,
  rankedScores,
  roman,
  tugFraction,
  viewerMilitary,
  type MilitaryLine,
} from './logic';
import { countUpValue } from './hooks';

/** Minimal hand-card view; only the affordability fields drive `affordOf`. */
function hc(over: Partial<HandCardView>): HandCardView {
  return {
    handIndex: 0,
    card: { name: 'Lumber Yard', color: 'brown', cost: { coins: 0, resources: [] }, chainTo: [] },
    isDuplicate: false,
    canBuild: false,
    canChain: false,
    canWonder: false,
    buildCost: null,
    ...over,
  };
}

describe('roman', () => {
  it('maps ages to numerals and degrades gracefully', () => {
    expect(roman(1)).toBe('I');
    expect(roman(2)).toBe('II');
    expect(roman(3)).toBe('III');
    expect(roman(0)).toBe('');
    expect(roman(9)).toBe('9');
  });
});

describe('neighbors', () => {
  it('matches the engine: left is seat+1, right is seat-1, wrapping', () => {
    expect(neighbors(0, 4)).toEqual({ left: 1, right: 3 });
    expect(neighbors(3, 4)).toEqual({ left: 0, right: 2 });
    expect(neighbors(2, 5)).toEqual({ left: 3, right: 1 });
  });
});

describe('affordOf', () => {
  it('flags a duplicate structure', () => {
    expect(affordOf(hc({ isDuplicate: true, canBuild: false }))).toBe('duplicate');
  });
  it('prefers the free chain link over any payment', () => {
    expect(affordOf(hc({ canChain: true, canBuild: true, buildCost: { bank: 0, toLeft: 0, toRight: 0 } }))).toBe('chain');
  });
  it('reports unaffordable when no payment exists', () => {
    expect(affordOf(hc({ canBuild: false, buildCost: null }))).toBe('unaffordable');
  });
  it('distinguishes a self-funded build from one needing a trade', () => {
    expect(affordOf(hc({ canBuild: true, buildCost: { bank: 1, toLeft: 0, toRight: 0 } }))).toBe('buildable');
    expect(affordOf(hc({ canBuild: true, buildCost: { bank: 0, toLeft: 2, toRight: 0 } }))).toBe('trade');
    expect(affordOf(hc({ canBuild: true, buildCost: { bank: 0, toLeft: 0, toRight: 2 } }))).toBe('trade');
  });
});

describe('describeCard', () => {
  it('summarises production, science, shields, VP and coins', () => {
    expect(describeCard('Lumber Yard')).toContain('Yields Wood');
    expect(describeCard('Apothecary')).toContain('Compass symbol');
    expect(describeCard('Stockade')).toContain('1 shield');
    expect(describeCard('Altar')).toContain('2 victory points');
    expect(describeCard('Tavern')).toContain('+5 coins');
  });
  it('summarises commercial and guild rules read from the card DB', () => {
    expect(describeCard('Vineyard')).toContain('1 coin per raw goods card');
    expect(describeCard("Workers' Guild")).toContain('1 VP per raw goods card among each neighbour');
  });
});

describe('groupCity', () => {
  it('groups by colour in canonical order, dropping empty colours', () => {
    const groups = groupCity(['Altar', 'Lumber Yard', 'Stockade']);
    expect(groups.map((g) => g.color)).toEqual(['brown', 'red', 'blue']);
    expect(groups[0]!.cards).toEqual(['Lumber Yard']);
  });
});

describe('buildableDiscards', () => {
  it('excludes cards already in the city while non-duplicates remain', () => {
    expect(buildableDiscards(['Altar', 'Stockade'], ['Altar'])).toEqual([false, true]);
  });
  it('forces a pick when every pile card duplicates the city (official FAQ)', () => {
    expect(buildableDiscards(['Altar'], ['Altar'])).toEqual([true]);
  });
});

describe('viewerMilitary', () => {
  const results: MilitaryLine[] = [
    { player: 'me', neighbor: 'westie', outcome: 'win', delta: 3 },
    { player: 'me', neighbor: 'eastie', outcome: 'loss', delta: -1 },
    { player: 'other', neighbor: 'me', outcome: 'loss', delta: -1 },
  ];
  it('returns the viewer’s left duel first, then right', () => {
    const { left, right } = viewerMilitary(results, 'me');
    expect(left?.neighbor).toBe('westie');
    expect(right?.neighbor).toBe('eastie');
  });
  it('returns nulls for a spectator', () => {
    expect(viewerMilitary(results, null)).toEqual({ left: null, right: null });
  });
});

describe('tugFraction', () => {
  it('centres when both sides are unarmed', () => {
    expect(tugFraction(0, 0)).toBe(0.5);
  });
  it('leans toward the stronger side', () => {
    expect(tugFraction(3, 1)).toBe(0.75);
    expect(tugFraction(1, 3)).toBe(0.25);
  });
});

describe('rankedScores', () => {
  const s = (player: string, total: number, coins: number): ScoreBreakdown => ({
    player,
    military: 0,
    treasury: 0,
    wonders: 0,
    civilian: 0,
    scientific: 0,
    commercial: 0,
    guilds: 0,
    total,
    coins,
  });
  it('orders by total, breaking ties on coins — the engine’s own rule', () => {
    const ranked = rankedScores([s('a', 40, 2), s('b', 55, 1), s('c', 55, 9)]);
    expect(ranked.map((r) => r.player)).toEqual(['c', 'b', 'a']);
  });
});

describe('parseMilitaryResults', () => {
  it('keeps well-formed rows and drops malformed ones', () => {
    const parsed = parseMilitaryResults([
      { player: 'a', neighbor: 'b', outcome: 'win', delta: 5 },
      { player: 'a', neighbor: 'b', outcome: 'sideways', delta: 5 },
      { player: 'a', delta: 'lots' },
      null,
      42,
    ]);
    expect(parsed).toEqual([{ player: 'a', neighbor: 'b', outcome: 'win', delta: 5 }]);
  });
  it('returns empty for non-arrays', () => {
    expect(parseMilitaryResults(undefined)).toEqual([]);
  });
});

describe('categoriesRevealedBetween', () => {
  it('is silent on the initial render (prev undefined)', () => {
    expect(categoriesRevealedBetween(undefined, 0, 7, 420)).toEqual([]);
  });

  it('is silent when the clock has not advanced', () => {
    expect(categoriesRevealedBetween(500, 500, 7, 420)).toEqual([]);
  });

  it('fires once for the single column crossed', () => {
    // Column 1's threshold (420ms) falls inside (100, 500].
    expect(categoriesRevealedBetween(100, 500, 7, 420)).toEqual([1]);
  });

  it('fires for every column crossed in one jump (e.g. a dropped frame)', () => {
    // Columns 0, 1, 2 thresholds (0, 420, 840) all fall inside (-1, 900].
    expect(categoriesRevealedBetween(-1, 900, 7, 420)).toEqual([0, 1, 2]);
  });

  it('does not re-fire for a column already crossed', () => {
    expect(categoriesRevealedBetween(420, 419, 7, 420)).toEqual([]);
  });

  it('ignores columns beyond categoryCount', () => {
    expect(categoriesRevealedBetween(-1, 10_000, 2, 420)).toEqual([0, 1]);
  });
});

describe('countUpValue', () => {
  it('starts at zero and lands exactly on target', () => {
    expect(countUpValue(60, 0, 600)).toBe(0);
    expect(countUpValue(60, 600, 600)).toBe(60);
    expect(countUpValue(60, 9999, 600)).toBe(60);
  });
  it('handles negative targets without producing -0', () => {
    expect(Object.is(countUpValue(-5, 0, 600), 0)).toBe(true);
    expect(countUpValue(-5, 600, 600)).toBe(-5);
  });
});
