import { describe, expect, it } from 'vitest';
import {
  AGE_I,
  AGE_II,
  AGE_III_BASE,
  buildAgeDeck,
  CARDS,
  countFor,
  GUILD_NAMES,
  type DeckEntry,
} from './cards.js';
import { WONDERS, WONDER_IDS } from './wonders.js';

const uniqueNames = (entries: readonly DeckEntry[]): string[] => entries.map((e) => e.name);

describe('card database integrity', () => {
  it('Age I and Age II decks sum to exactly 7N for N in 3..7', () => {
    for (let n = 3; n <= 7; n++) {
      expect(buildAgeDeck(1, n)).toHaveLength(7 * n);
      expect(buildAgeDeck(2, n)).toHaveLength(7 * n);
    }
  });

  it('Age III deck sums to 7N with exactly N+2 guilds', () => {
    for (let n = 3; n <= 7; n++) {
      const base = AGE_III_BASE.reduce((s, e) => s + countFor(e, n), 0);
      expect(base).toBe(6 * n - 2);
      const guilds = GUILD_NAMES.slice(0, n + 2);
      const deck = buildAgeDeck(3, n, guilds);
      expect(deck).toHaveLength(7 * n);
      expect(deck.filter((name) => GUILD_NAMES.includes(name))).toHaveLength(n + 2);
    }
  });

  it('has unique card-type names within each age table', () => {
    for (const table of [AGE_I, AGE_II, AGE_III_BASE]) {
      const names = uniqueNames(table);
      expect(new Set(names).size).toBe(names.length);
    }
    expect(new Set(GUILD_NAMES).size).toBe(GUILD_NAMES.length);
    expect(GUILD_NAMES).toHaveLength(10);
  });

  it('has 75 unique card definitions', () => {
    expect(Object.keys(CARDS)).toHaveLength(75);
  });

  it('shares the three gray cards across Age I and Age II (same name, both decks)', () => {
    for (const gray of ['Loom', 'Glassworks', 'Press']) {
      expect(uniqueNames(AGE_I)).toContain(gray);
      expect(uniqueNames(AGE_II)).toContain(gray);
    }
  });

  it('resolves every referenced deck name to a real card', () => {
    for (const table of [AGE_I, AGE_II, AGE_III_BASE]) {
      for (const entry of table) expect(CARDS[entry.name]).toBeDefined();
    }
    for (const g of GUILD_NAMES) expect(CARDS[g]).toBeDefined();
  });

  it('resolves every chain child to a real card', () => {
    for (const def of Object.values(CARDS)) {
      for (const child of def.chainTo) expect(CARDS[child], `${def.name} -> ${child}`).toBeDefined();
    }
  });

  it('excludes low-player-count cards at N=3', () => {
    const age1 = buildAgeDeck(1, 3);
    for (const excluded of ['Tavern', 'Excavation', 'Forest Cave', 'Mine', 'Tree Farm', 'Pawnshop']) {
      expect(age1).not.toContain(excluded);
    }
    expect(buildAgeDeck(2, 3)).not.toContain('Bazar');
    const age3 = buildAgeDeck(3, 3, GUILD_NAMES.slice(0, 5));
    expect(age3).not.toContain('Chamber of Commerce');
    expect(age3).not.toContain('Circus');
  });

  it('defines all seven wonders with three stages and a start resource', () => {
    expect(WONDER_IDS).toHaveLength(7);
    for (const id of WONDER_IDS) {
      const w = WONDERS[id];
      expect(w.stages).toHaveLength(3);
      expect(w.start).toBeTruthy();
    }
  });
});
