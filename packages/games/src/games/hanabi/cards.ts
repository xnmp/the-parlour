import type { Card, Clue, Color, Knowledge, Rank } from './types.js';

/** Fixed color order — also the sort order used for the discard pile view. */
export const COLORS: readonly Color[] = ['red', 'yellow', 'green', 'blue', 'white'];

export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5];

/** Copies per rank, same across every color: three 1s, two each of 2-4, one 5. */
const RANK_COUNTS: Record<Rank, number> = { 1: 3, 2: 2, 3: 2, 4: 2, 5: 1 };

export const CLUE_TOKENS_MAX = 8;
export const FUSE_TOKENS_START = 3;

/** The full 50-card deck (5 colors x 10 cards), unshuffled. */
export function buildDeck(): Card[] {
  const cards: Card[] = [];
  for (const color of COLORS) {
    for (const rank of RANKS) {
      for (let i = 0; i < RANK_COUNTS[rank]; i++) {
        cards.push({ color, rank });
      }
    }
  }
  return cards;
}

/** 5 cards for 2-3 players, 4 cards for 4-5 players. */
export function handSizeFor(playerCount: number): number {
  return playerCount <= 3 ? 5 : 4;
}

export function freshKnowledge(): Knowledge {
  return { color: null, rank: null, notColors: [], notRanks: [] };
}

export function matchesClue(card: Card, clue: Clue): boolean {
  return clue.kind === 'color' ? card.color === clue.color : card.rank === clue.rank;
}

export function withPositiveClue(knowledge: Knowledge, clue: Clue): Knowledge {
  return clue.kind === 'color'
    ? { ...knowledge, color: clue.color }
    : { ...knowledge, rank: clue.rank };
}

export function withNegativeClue(knowledge: Knowledge, clue: Clue): Knowledge {
  if (clue.kind === 'color') {
    if (knowledge.notColors.includes(clue.color)) return knowledge;
    return { ...knowledge, notColors: [...knowledge.notColors, clue.color] };
  }
  if (knowledge.notRanks.includes(clue.rank)) return knowledge;
  return { ...knowledge, notRanks: [...knowledge.notRanks, clue.rank] };
}

export function describeCard(card: Card): string {
  return `a ${card.color} ${card.rank}`;
}

export function sumStacks(stacks: Record<Color, number>): number {
  return COLORS.reduce((total, color) => total + stacks[color], 0);
}

export function isComplete(stacks: Record<Color, number>): boolean {
  return COLORS.every((color) => stacks[color] === 5);
}

/** Discard pile for display: sorted by color (fixed order), then ascending rank. */
export function sortedDiscard(discard: readonly Card[]): Card[] {
  const colorRank = new Map(COLORS.map((color, i) => [color, i]));
  return [...discard].sort((a, b) => {
    const byColor = (colorRank.get(a.color) ?? 0) - (colorRank.get(b.color) ?? 0);
    return byColor !== 0 ? byColor : a.rank - b.rank;
  });
}
