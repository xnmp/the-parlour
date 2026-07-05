/**
 * Payment solver: the auto-cheapest trading algorithm.
 *
 * A resource cost is covered by (a) your own fixed production, (b) your own
 * choice production (one resource per choice card/wonder-stage per turn), and
 * (c) purchases from a neighbour's SELLABLE production (their brown/gray cards
 * + wonder start resource). Purchases cost 2 coins each, or 1 with the matching
 * discount card. The engine returns the cheapest total; ties break toward
 * fewer coins paid to the left neighbour.
 *
 * This module is pure data-in/data-out (no game State), so it is trivially
 * unit-testable with hand-built production profiles.
 */

import type { Resource, Side } from './cards.js';
import { CARDS, cardDef, isRaw } from './cards.js';
import type { WonderId } from './wonders.js';
import { WONDERS } from './wonders.js';

/** A production profile: unconditional resources plus one-of-each choice sets. */
export interface Production {
  /** Unconditional resources (a multiset). */
  fixed: Resource[];
  /** Each entry is a set of options; exactly one may be taken per turn. */
  choices: Resource[][];
}

/** Which discount cards the buyer owns. */
export interface Discounts {
  /** West Trading Post: raw from the left neighbour costs 1. */
  rawLeft: boolean;
  /** East Trading Post: raw from the right neighbour costs 1. */
  rawRight: boolean;
  /** Marketplace: manufactured from either neighbour costs 1. */
  manufactured: boolean;
}

/** A concrete payment: coins to the bank plus coins to each neighbour. */
export interface Payment {
  bank: number;
  toLeft: number;
  toRight: number;
}

export function totalCoins(p: Payment): number {
  return p.bank + p.toLeft + p.toRight;
}

const NO_DISCOUNTS: Discounts = { rawLeft: false, rawRight: false, manufactured: false };

/** Coin price to buy one unit of `resource` from a `side` neighbour. */
export function unitPrice(resource: Resource, side: Side, discounts: Discounts): number {
  if (isRaw(resource)) {
    if (side === 'left') return discounts.rawLeft ? 1 : 2;
    return discounts.rawRight ? 1 : 2;
  }
  return discounts.manufactured ? 1 : 2;
}

const RESOURCES: readonly Resource[] = ['wood', 'stone', 'ore', 'clay', 'glass', 'papyrus', 'loom'];
const RES_INDEX: Record<Resource, number> = {
  wood: 0,
  stone: 1,
  ore: 2,
  clay: 3,
  glass: 4,
  papyrus: 5,
  loom: 6,
};

interface SupplyGroup {
  /** Bitmask of resource indices this supply can provide. */
  mask: number;
  /** Total coin cost to use one unit of this supply. */
  cost: number;
  /** Portion of `cost` that goes to the left neighbour (for the tie-break). */
  left: number;
  /** How many interchangeable units of this supply exist. */
  count: number;
}

function maskOf(options: readonly Resource[]): number {
  let m = 0;
  for (const r of options) m |= 1 << RES_INDEX[r];
  return m;
}

function addGroup(groups: SupplyGroup[], mask: number, costC: number, left: number): void {
  const existing = groups.find((g) => g.mask === mask && g.cost === costC && g.left === left);
  if (existing) existing.count += 1;
  else groups.push({ mask, cost: costC, left, count: 1 });
}

/**
 * Cheapest way to cover `cost.resources`, or null if impossible at any price.
 * The returned payment's `bank` equals the card's coin cost; the caller checks
 * it against the player's coin budget.
 */
export function cheapestPayment(
  cost: { coins: number; resources: readonly Resource[] },
  own: Production,
  left: Production,
  right: Production,
  discounts: Discounts = NO_DISCOUNTS,
): Payment | null {
  // (a) Subtract own fixed production from the requirement.
  const req = new Array<number>(7).fill(0);
  for (const r of cost.resources) req[RES_INDEX[r]]! += 1;
  for (const r of own.fixed) {
    const i = RES_INDEX[r];
    if (req[i]! > 0) req[i]! -= 1;
  }

  // (b) + (c) Build interchangeable supply groups: own choices (free) and
  // neighbour purchases (priced).
  const groups: SupplyGroup[] = [];
  for (const options of own.choices) addGroup(groups, maskOf(options), 0, 0);
  for (const r of left.fixed) {
    const price = unitPrice(r, 'left', discounts);
    addGroup(groups, 1 << RES_INDEX[r], price, price);
  }
  for (const options of left.choices) {
    const price = unitPrice(options[0]!, 'left', discounts);
    addGroup(groups, maskOf(options), price, price);
  }
  for (const r of right.fixed) {
    const price = unitPrice(r, 'right', discounts);
    addGroup(groups, 1 << RES_INDEX[r], price, 0);
  }
  for (const options of right.choices) {
    const price = unitPrice(options[0]!, 'right', discounts);
    addGroup(groups, maskOf(options), price, 0);
  }

  const groupCounts = groups.map((g) => g.count);
  const memo = new Map<string, { total: number; left: number } | null>();

  const solve = (): { total: number; left: number } | null => {
    let ri = -1;
    for (let i = 0; i < 7; i++) {
      if (req[i]! > 0) {
        ri = i;
        break;
      }
    }
    if (ri === -1) return { total: 0, left: 0 };

    const key = req.join(',') + '|' + groupCounts.join(',');
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    let best: { total: number; left: number } | null = null;
    const bit = 1 << ri;
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi]!;
      if (groupCounts[gi]! <= 0 || (g.mask & bit) === 0) continue;
      groupCounts[gi]! -= 1;
      req[ri]! -= 1;
      const sub = solve();
      req[ri]! += 1;
      groupCounts[gi]! += 1;
      if (sub === null) continue;
      const cand = { total: g.cost + sub.total, left: g.left + sub.left };
      if (best === null || cand.total < best.total || (cand.total === best.total && cand.left < best.left)) {
        best = cand;
      }
    }
    memo.set(key, best);
    return best;
  };

  const result = solve();
  if (result === null) return null;
  return { bank: cost.coins, toLeft: result.left, toRight: result.total - result.left };
}

// ── Production extraction from a city's card list + wonder ─────────────────

export function discountsOf(city: readonly string[]): Discounts {
  let rawLeft = false;
  let rawRight = false;
  let manufactured = false;
  for (const name of city) {
    const def = CARDS[name];
    const raw = def?.tradeDiscount?.raw;
    const man = def?.tradeDiscount?.manufactured;
    if (raw?.includes('left')) rawLeft = true;
    if (raw?.includes('right')) rawRight = true;
    if (man && man.length > 0) manufactured = true;
  }
  return { rawLeft, rawRight, manufactured };
}

/** Everything a player can use to pay: fixed + choice cards + wonder stages. */
export function ownProduction(city: readonly string[], wonderId: WonderId, stagesBuilt: number): Production {
  const wonder = WONDERS[wonderId];
  const fixed: Resource[] = [wonder.start];
  const choices: Resource[][] = [];
  for (const name of city) {
    const def = cardDef(name);
    if (def.produces) fixed.push(...def.produces);
    if (def.choiceProduces) choices.push([...def.choiceProduces]);
  }
  for (let i = 0; i < stagesBuilt; i++) {
    if (wonder.stages[i]!.effect.kind === 'choiceRaw') choices.push(['wood', 'stone', 'ore', 'clay']);
  }
  return { fixed, choices };
}

/** What a neighbour will sell: brown/gray structures + wonder start resource. */
export function sellableProduction(city: readonly string[], wonderId: WonderId): Production {
  const fixed: Resource[] = [WONDERS[wonderId].start];
  const choices: Resource[][] = [];
  for (const name of city) {
    const def = cardDef(name);
    if (def.color !== 'brown' && def.color !== 'gray') continue;
    if (def.produces) fixed.push(...def.produces);
    if (def.choiceProduces) choices.push([...def.choiceProduces]);
  }
  return { fixed, choices };
}

export { RESOURCES };
