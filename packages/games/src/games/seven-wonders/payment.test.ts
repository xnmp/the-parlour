import { describe, expect, it } from 'vitest';
import {
  cheapestPayment,
  discountsOf,
  ownProduction,
  sellableProduction,
  unitPrice,
  type Discounts,
  type Production,
} from './payment.js';
import type { Resource } from './cards.js';

const NONE: Production = { fixed: [], choices: [] };
const NO_DISC: Discounts = { rawLeft: false, rawRight: false, manufactured: false };
const rc = (coins: number, ...resources: Resource[]) => ({ coins, resources });

describe('unitPrice', () => {
  it('is 2 by default and 1 with the matching discount', () => {
    expect(unitPrice('wood', 'left', NO_DISC)).toBe(2);
    expect(unitPrice('wood', 'left', { ...NO_DISC, rawLeft: true })).toBe(1);
    expect(unitPrice('wood', 'right', { ...NO_DISC, rawLeft: true })).toBe(2); // West is left-only
    expect(unitPrice('ore', 'right', { ...NO_DISC, rawRight: true })).toBe(1);
    expect(unitPrice('glass', 'left', { ...NO_DISC, manufactured: true })).toBe(1);
    expect(unitPrice('glass', 'right', { ...NO_DISC, manufactured: true })).toBe(1);
  });
});

describe('cheapestPayment — own resources', () => {
  it('covers a cost from own fixed production for free', () => {
    expect(cheapestPayment(rc(0, 'wood'), { fixed: ['wood'], choices: [] }, NONE, NONE)).toEqual({
      bank: 0,
      toLeft: 0,
      toRight: 0,
    });
  });

  it('sends the card coin cost to the bank', () => {
    expect(cheapestPayment(rc(1), { fixed: [], choices: [] }, NONE, NONE)).toEqual({ bank: 1, toLeft: 0, toRight: 0 });
  });

  it('uses a choice card for only one resource per turn', () => {
    const oneChoice: Production = { fixed: [], choices: [['clay', 'ore']] };
    // clay+ore needs two units, but one choice card yields only one → cannot self-supply.
    expect(cheapestPayment(rc(0, 'clay', 'ore'), oneChoice, NONE, NONE)).toBeNull();
    const twoChoices: Production = { fixed: [], choices: [['clay', 'ore'], ['clay', 'ore']] };
    expect(cheapestPayment(rc(0, 'clay', 'ore'), twoChoices, NONE, NONE)).toEqual({ bank: 0, toLeft: 0, toRight: 0 });
  });
});

describe('cheapestPayment — trading', () => {
  it('buys from a neighbour at 2 coins by default', () => {
    expect(cheapestPayment(rc(0, 'wood'), NONE, { fixed: ['wood'], choices: [] }, NONE)).toEqual({
      bank: 0,
      toLeft: 2,
      toRight: 0,
    });
  });

  it('applies the West Trading Post discount on the left', () => {
    const disc: Discounts = { ...NO_DISC, rawLeft: true };
    expect(cheapestPayment(rc(0, 'wood'), NONE, { fixed: ['wood'], choices: [] }, NONE, disc)).toEqual({
      bank: 0,
      toLeft: 1,
      toRight: 0,
    });
  });

  it('applies the Marketplace discount to manufactured goods from either side', () => {
    const disc: Discounts = { ...NO_DISC, manufactured: true };
    expect(cheapestPayment(rc(0, 'glass'), NONE, NONE, { fixed: ['glass'], choices: [] }, disc)).toEqual({
      bank: 0,
      toLeft: 0,
      toRight: 1,
    });
  });

  it('breaks cost ties toward fewer coins to the left neighbour', () => {
    // Both neighbours sell wood at 2; the solver prefers buying from the right.
    expect(
      cheapestPayment(rc(0, 'wood'), NONE, { fixed: ['wood'], choices: [] }, { fixed: ['wood'], choices: [] }),
    ).toEqual({ bank: 0, toLeft: 0, toRight: 2 });
  });

  it('returns null when a required resource is produced by nobody', () => {
    expect(cheapestPayment(rc(0, 'papyrus'), NONE, { fixed: ['wood'], choices: [] }, NONE)).toBeNull();
  });
});

describe('cheapestPayment — optimal beats greedy', () => {
  it('spends a choice card on the expensive resource, not the first one', () => {
    // Cost: wood, wood, clay. Own Tree Farm (wood|clay). West discount: raw from left = 1.
    // Left neighbour has a Sawmill (2 wood); right sells clay at 2. A greedy solver that
    // spends the choice card on the first-seen wood then buys wood(1)+clay(2) = 3. The
    // optimum spends the choice card on clay and buys two wood from the left = 2.
    const own: Production = { fixed: [], choices: [['wood', 'clay']] };
    const left: Production = { fixed: ['wood', 'wood'], choices: [] };
    const right: Production = { fixed: ['clay', 'wood'], choices: [] };
    const disc: Discounts = { ...NO_DISC, rawLeft: true };
    const p = cheapestPayment(rc(0, 'wood', 'wood', 'clay'), own, left, right, disc);
    expect(p).toEqual({ bank: 0, toLeft: 2, toRight: 0 });
  });
});

describe('production extraction', () => {
  it("does not expose a neighbour's choice yellow cards (Caravansery/Forum) as sellable", () => {
    const sell = sellableProduction(['Caravansery', 'Forum', 'Ore Vein'], 'gizah');
    // Only Ore Vein (ore) + Gizah start (stone) are sellable; no choice options.
    expect(sell.choices).toHaveLength(0);
    expect(sell.fixed.sort()).toEqual(['ore', 'stone']);
  });

  it('exposes own Caravansery/Forum choices and wonder-stage production to the owner', () => {
    const own = ownProduction(['Caravansery', 'Forum'], 'alexandria', 3);
    // Caravansery raw choice + Forum manufactured choice + Alexandria stage 2 raw choice.
    expect(own.choices).toHaveLength(3);
    expect(own.fixed).toContain('glass'); // Alexandria start
  });

  it('reads trading-post discounts from a city', () => {
    expect(discountsOf(['West Trading Post'])).toEqual({ rawLeft: true, rawRight: false, manufactured: false });
    expect(discountsOf(['East Trading Post'])).toEqual({ rawLeft: false, rawRight: true, manufactured: false });
    expect(discountsOf(['Marketplace'])).toEqual({ rawLeft: false, rawRight: false, manufactured: true });
  });

  it('treats a double-resource brown card as two purchasable units', () => {
    // Neighbour Sawmill (2 wood): buy both at 2 each.
    const left: Production = { fixed: ['wood', 'wood'], choices: [] };
    expect(cheapestPayment(rc(0, 'wood', 'wood'), NONE, left, NONE)).toEqual({ bank: 0, toLeft: 4, toRight: 0 });
  });
});
