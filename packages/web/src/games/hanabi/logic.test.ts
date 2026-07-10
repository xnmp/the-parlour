import { describe, expect, it } from 'vitest';
import type { Knowledge, OtherViewCard } from '@parlour/games/hanabi/engine.js';
import {
  COLORS,
  MAX_SCORE,
  RANKS,
  fireworkVolley,
  groupDiscardByColor,
  hasAnyKnowledge,
  isOtherCard,
  knowledgeSummary,
  legalColorClues,
  legalRankClues,
  matchesClue,
} from './logic';

const freshKnowledge = (): Knowledge => ({ color: null, rank: null, notColors: [], notRanks: [] });

const other = (color: OtherViewCard['color'], rank: OtherViewCard['rank']): OtherViewCard => ({
  color,
  rank,
  knowledge: freshKnowledge(),
});

describe('hanabi UI logic — matchesClue', () => {
  it('matches by color, ignoring rank', () => {
    expect(matchesClue({ color: 'red', rank: 3 }, { kind: 'color', color: 'red' })).toBe(true);
    expect(matchesClue({ color: 'blue', rank: 3 }, { kind: 'color', color: 'red' })).toBe(false);
  });

  it('matches by rank, ignoring color', () => {
    expect(matchesClue({ color: 'green', rank: 4 }, { kind: 'rank', rank: 4 })).toBe(true);
    expect(matchesClue({ color: 'green', rank: 2 }, { kind: 'rank', rank: 4 })).toBe(false);
  });
});

describe('hanabi UI logic — legal clue prediction', () => {
  const hand = [other('red', 1), other('red', 3), other('blue', 1)];

  it('reports only colors actually present in the hand', () => {
    const legal = legalColorClues(hand);
    expect([...legal].sort()).toEqual(['blue', 'red']);
    expect(legal.has('yellow')).toBe(false);
  });

  it('reports only ranks actually present in the hand', () => {
    const legal = legalRankClues(hand);
    expect([...legal].sort()).toEqual([1, 3]);
    expect(legal.has(5)).toBe(false);
  });

  it('an empty hand has no legal clues of either kind', () => {
    expect(legalColorClues([]).size).toBe(0);
    expect(legalRankClues([]).size).toBe(0);
  });
});

describe('hanabi UI logic — discard grouping', () => {
  it('groups by the fixed color order and sorts each group by rank', () => {
    const discard = [
      { color: 'blue' as const, rank: 2 as const },
      { color: 'red' as const, rank: 3 as const },
      { color: 'red' as const, rank: 1 as const },
    ];
    const groups = groupDiscardByColor(discard);
    expect(groups.map((g) => g.color)).toEqual([...COLORS]);
    const red = groups.find((g) => g.color === 'red')!;
    expect(red.cards.map((c) => c.rank)).toEqual([1, 3]);
    const yellow = groups.find((g) => g.color === 'yellow')!;
    expect(yellow.cards).toEqual([]);
  });
});

describe('hanabi UI logic — knowledge formatting', () => {
  it('reports "no clues yet" when nothing is known', () => {
    expect(hasAnyKnowledge(freshKnowledge())).toBe(false);
    expect(knowledgeSummary(freshKnowledge())).toBe('no clues yet');
  });

  it('summarizes positive and negative info together', () => {
    const k = { color: 'red' as const, rank: null, notColors: ['blue' as const], notRanks: [1 as const, 2 as const] };
    expect(hasAnyKnowledge(k)).toBe(true);
    expect(knowledgeSummary(k)).toBe('told: red · not blue · not rank 1, 2');
  });
});

describe('hanabi UI logic — card type guard', () => {
  it('distinguishes own (hidden) cards from other (revealed) cards', () => {
    expect(isOtherCard({ knowledge: freshKnowledge() })).toBe(false);
    expect(isOtherCard(other('white', 5))).toBe(true);
  });
});

it('RANKS covers exactly 1 through 5', () => {
  expect(RANKS).toEqual([1, 2, 3, 4, 5]);
});

describe('hanabi UI logic — end-screen finale volley', () => {
  it('fires nothing for a score of zero — a quiet ending', () => {
    expect(fireworkVolley(0)).toEqual([]);
  });

  it('fires exactly one shot for a low but nonzero score', () => {
    expect(fireworkVolley(1)).toHaveLength(1);
    expect(fireworkVolley(4)).toHaveLength(1);
  });

  it('scales roughly one shot per 5 points, capped at 6 below a perfect score', () => {
    expect(fireworkVolley(5)).toHaveLength(1);
    expect(fireworkVolley(6)).toHaveLength(2);
    expect(fireworkVolley(15)).toHaveLength(3);
    expect(fireworkVolley(24)).toHaveLength(5);
  });

  it('gives a perfect score a clearly bigger show cycling every suit color', () => {
    const shots = fireworkVolley(MAX_SCORE);
    expect(shots.length).toBeGreaterThan(6);
    const colorsUsed = new Set(shots.map((s) => s.color));
    expect(colorsUsed).toEqual(new Set(COLORS));
  });

  it('stages delays in strictly increasing order', () => {
    for (const score of [1, 6, 15, 24, MAX_SCORE]) {
      const delays = fireworkVolley(score).map((s) => s.delayMs);
      for (let i = 1; i < delays.length; i++) {
        expect(delays[i]!).toBeGreaterThan(delays[i - 1]!);
      }
    }
  });

  it('spreads shots across varied, in-bounds x positions', () => {
    const shots = fireworkVolley(MAX_SCORE);
    for (const shot of shots) {
      expect(shot.x).toBeGreaterThanOrEqual(0);
      expect(shot.x).toBeLessThanOrEqual(1);
    }
    expect(new Set(shots.map((s) => s.x)).size).toBeGreaterThan(1);
  });

  it('is a pure function: identical score produces an identical schedule', () => {
    expect(fireworkVolley(20)).toEqual(fireworkVolley(20));
  });

  it('clamps out-of-range and non-integer scores', () => {
    expect(fireworkVolley(-5)).toEqual([]);
    expect(fireworkVolley(999)).toEqual(fireworkVolley(MAX_SCORE));
    expect(fireworkVolley(4.6)).toEqual(fireworkVolley(5));
  });
});
