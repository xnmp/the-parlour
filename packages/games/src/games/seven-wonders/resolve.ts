/**
 * Simultaneous turn resolution, wonder stages, coin effects, military, the
 * Halikarnassos discard-build window, and turn/age flow. Also the affordability
 * helpers shared by submit-time validation and the view.
 *
 * Functions here mutate a state object that the caller has already cloned; they
 * never touch the original input state (see engine.ts).
 */

import type { EngineCtx, GameEvent, PlayerId } from '@parlour/shared';
import { IllegalActionError } from '@parlour/shared';
import { cardDef, type Commercial } from './cards.js';
import { WONDERS } from './wonders.js';
import {
  cheapestPayment,
  discountsOf,
  ownProduction,
  sellableProduction,
  totalCoins,
  type Discounts,
  type Payment,
  type Production,
} from './payment.js';
import { computeScores, computeWinners, countColor, leftIndex, rightIndex, shieldsOf } from './scoring.js';
import { dealAge } from './setup.js';
import type { Pick, PlayLog, State } from './types.js';

const ROMAN = ['', 'I', 'II', 'III'];

/**
 * How long the final scorecard (phase 'ended') stays on screen before
 * `status()` reports the match over. Without this linger the shell tears the
 * game UI down on the same frame the scorecard first renders, so the Age III
 * military interlude and the parchment tally would never be seen. Sized for
 * the scorecard's ~4s staggered count-up plus reading time (same pattern as
 * drawasaurus's ENDED_LINGER_MS).
 */
export const ENDED_LINGER_MS = 12_000;

export function passDirection(age: number): 'left' | 'right' {
  return age === 2 ? 'right' : 'left';
}

// ── Affordability (shared by validation and view) ──────────────────────────

interface PaymentContext {
  own: Production;
  left: Production;
  right: Production;
  discounts: Discounts;
  coins: number;
}

export function paymentContext(state: State, seat: number): PaymentContext {
  const n = state.players.length;
  const li = leftIndex(seat, n);
  const ri = rightIndex(seat, n);
  const own = ownProduction(state.cities[seat]!, state.wonders[seat]!.boardId, state.wonders[seat]!.stagesBuilt);
  const left = sellableProduction(state.cities[li]!, state.wonders[li]!.boardId);
  const right = sellableProduction(state.cities[ri]!, state.wonders[ri]!.boardId);
  return { own, left, right, discounts: discountsOf(state.cities[seat]!), coins: state.coins[seat]! };
}

export function isDuplicate(state: State, seat: number, cardName: string): boolean {
  return state.cities[seat]!.includes(cardName);
}

export function hasChainParent(state: State, seat: number, cardName: string): boolean {
  for (const built of state.cities[seat]!) {
    if (cardDef(built).chainTo.includes(cardName)) return true;
  }
  return false;
}

/** Cheapest affordable payment to build `cardName`, or null (ignores chain/duplicate). */
export function buildPayment(state: State, seat: number, cardName: string): Payment | null {
  const ctx = paymentContext(state, seat);
  const p = cheapestPayment(cardDef(cardName).cost, ctx.own, ctx.left, ctx.right, ctx.discounts);
  if (!p || totalCoins(p) > ctx.coins) return null;
  return p;
}

/** Cheapest affordable payment for the next wonder stage, or null if unaffordable / no stage. */
export function wonderPayment(state: State, seat: number): Payment | null {
  const w = state.wonders[seat]!;
  if (w.stagesBuilt >= 3) return null;
  const stage = WONDERS[w.boardId].stages[w.stagesBuilt]!;
  const ctx = paymentContext(state, seat);
  const p = cheapestPayment({ coins: 0, resources: stage.cost }, ctx.own, ctx.left, ctx.right, ctx.discounts);
  if (!p || totalCoins(p) > ctx.coins) return null;
  return p;
}

export function olympiaAvailable(state: State, seat: number): boolean {
  const w = state.wonders[seat]!;
  return w.boardId === 'olympia' && w.stagesBuilt >= 2 && !state.olympiaUsedThisAge[seat]!;
}

// ── Submit-time validation ─────────────────────────────────────────────────

/** Validate a pick, throwing IllegalActionError if illegal; returns the stored Pick. */
export function validatePick(
  state: State,
  seat: number,
  action: { handIndex: number; use: 'build' | 'wonder' | 'discard'; olympia?: boolean },
): Pick {
  if (state.phase !== 'pick') throw new IllegalActionError('not accepting picks right now');
  const hand = state.hands[seat]!;
  if (!Number.isInteger(action.handIndex) || action.handIndex < 0 || action.handIndex >= hand.length) {
    throw new IllegalActionError('handIndex out of range');
  }
  const card = hand[action.handIndex]!;
  const olympia = action.olympia === true;

  if (action.use === 'discard') {
    if (olympia) throw new IllegalActionError('olympia flag is only valid with use:"build"');
    return { handIndex: action.handIndex, use: 'discard', olympia: false };
  }

  if (action.use === 'wonder') {
    if (olympia) throw new IllegalActionError('olympia flag is only valid with use:"build"');
    if (state.wonders[seat]!.stagesBuilt >= 3) throw new IllegalActionError('all wonder stages already built');
    if (wonderPayment(state, seat) === null) throw new IllegalActionError('cannot afford next wonder stage');
    return { handIndex: action.handIndex, use: 'wonder', olympia: false };
  }

  // use === 'build'
  if (isDuplicate(state, seat, card)) throw new IllegalActionError(`already built ${card}`);
  if (olympia) {
    if (!olympiaAvailable(state, seat)) throw new IllegalActionError('Olympia free-build not available');
    return { handIndex: action.handIndex, use: 'build', olympia: true };
  }
  if (hasChainParent(state, seat, card)) return { handIndex: action.handIndex, use: 'build', olympia: false };
  if (buildPayment(state, seat, card) === null) throw new IllegalActionError(`cannot afford ${card}`);
  return { handIndex: action.handIndex, use: 'build', olympia: false };
}

// ── Coin effects ───────────────────────────────────────────────────────────

function commercialCount(state: State, seat: number, com: Commercial): number {
  const n = state.players.length;
  const one = (s: number): number =>
    com.target === 'wonderStage' ? state.wonders[s]!.stagesBuilt : countColor(state.cities[s]!, com.target);
  if (com.scope === 'self') return one(seat);
  return one(seat) + one(leftIndex(seat, n)) + one(rightIndex(seat, n));
}

// ── Turn resolution ────────────────────────────────────────────────────────

/** Resolve all submitted picks simultaneously. Mutates state; returns events. */
export function resolveTurn(state: State, ctx: EngineCtx): GameEvent[] {
  const n = state.players.length;
  const idOf = (i: number): PlayerId => state.players[i]!.id;
  const startCoins = [...state.coins];

  // 1. Extract played cards; compute remaining hands.
  const played: string[] = [];
  const remaining: string[][] = [];
  for (let i = 0; i < n; i++) {
    const pick = state.picks[i]!;
    const hand = state.hands[i]!;
    played.push(hand[pick.handIndex]!);
    remaining.push(hand.filter((_, idx) => idx !== pick.handIndex));
  }

  // 2. Compute payments against pre-turn cities (before any placement).
  const payments: (Payment | null)[] = [];
  for (let i = 0; i < n; i++) {
    const pick = state.picks[i]!;
    if (pick.use === 'wonder') payments.push(wonderPayment(state, i));
    else if (pick.use === 'build' && !pick.olympia && !hasChainParent(state, i, played[i]!)) {
      payments.push(buildPayment(state, i, played[i]!));
    } else payments.push(null); // discard, chain, or olympia — no trade payment
  }

  // 3. Apply coin transfers (bank + neighbour trades) and discard income.
  const coins = [...state.coins];
  for (let i = 0; i < n; i++) {
    const pick = state.picks[i]!;
    if (pick.use === 'discard') {
      coins[i]! += 3;
      continue;
    }
    const p = payments[i];
    if (!p) continue;
    coins[i]! -= totalCoins(p);
    coins[leftIndex(i, n)]! += p.toLeft;
    coins[rightIndex(i, n)]! += p.toRight;
  }
  state.coins = coins;

  // 4. Place cards / advance wonder stages; apply stage-immediate effects.
  const plays: PlayLog[] = [];
  const narration: string[] = [];
  let halikTriggered: number | null = null;

  for (let i = 0; i < n; i++) {
    const pick = state.picks[i]!;
    const card = played[i]!;
    const log: PlayLog = { player: idOf(i), use: pick.use };
    if (pick.use === 'discard') {
      state.discard.push(card);
      log.card = card;
      plays.push(log);
      continue;
    }
    if (pick.use === 'wonder') {
      const w = state.wonders[i]!;
      const stageIdx = w.stagesBuilt;
      const stage = WONDERS[w.boardId].stages[stageIdx]!;
      w.stagesBuilt += 1;
      log.card = card;
      log.stage = stageIdx + 1;
      if (payments[i]) log.payment = payments[i]!;
      const eff = stage.effect;
      if (eff.kind === 'coins') state.coins[i]! += eff.coins;
      if (eff.kind === 'discardBuild') halikTriggered = i;
      narration.push(`⁂ ${state.players[i]!.name} raises stage ${stageIdx + 1} of ${WONDERS[w.boardId].name}.`);
      plays.push(log);
      continue;
    }
    // build (normal, chain-free, or olympia-free)
    state.cities[i]!.push(card);
    log.card = card;
    if (pick.olympia) {
      state.olympiaUsedThisAge[i] = true;
      log.olympia = true;
    } else if (payments[i]) {
      log.payment = payments[i]!;
    } else {
      log.free = true; // chain
    }
    plays.push(log);
  }

  // 5. Commercial / tavern coin effects, counting cities AFTER placement.
  for (let i = 0; i < n; i++) {
    const pick = state.picks[i]!;
    if (pick.use !== 'build') continue;
    const def = cardDef(played[i]!);
    if (def.coins) state.coins[i]! += def.coins;
    if (def.commercial && def.commercial.coinsPer > 0) {
      state.coins[i]! += def.commercial.coinsPer * commercialCount(state, i, def.commercial);
    }
  }
  for (let i = 0; i < n; i++) {
    const gained = state.coins[i]! - startCoins[i]!;
    if (gained !== 0) plays[i]!.coinsGained = gained;
  }

  // 6. Hands become the remainders; on turn 6 the leftover is auto-discarded.
  state.hands = remaining;
  if (state.turn === 6) {
    for (let i = 0; i < n; i++) {
      state.discard.push(...state.hands[i]!);
      state.hands[i] = [];
    }
  }

  // Halikarnassos triggers only if there is anything in the pile to take.
  state.pendingHalikarnassos = halikTriggered !== null && state.discard.length > 0 ? halikTriggered : null;

  state.log.push({ kind: 'reveal', age: state.age, turn: state.turn, plays });
  const events: GameEvent[] = [{ type: 'reveal', age: state.age, turn: state.turn, plays }];
  for (const line of narration) events.push({ type: 'chat', text: line });

  events.push(...advance(state, ctx));
  return events;
}

// ── Halikarnassos discard-build ────────────────────────────────────────────

export function validateDiscardBuild(state: State, seat: number, discardIndex: number): string {
  if (state.phase !== 'halikarnassos') throw new IllegalActionError('no discard-build pending');
  if (state.pendingHalikarnassos !== seat) throw new IllegalActionError('not your discard-build');
  if (!Number.isInteger(discardIndex) || discardIndex < 0 || discardIndex >= state.discard.length) {
    throw new IllegalActionError('discardIndex out of range');
  }
  const card = state.discard[discardIndex]!;
  const anyNonDuplicate = state.discard.some((c) => !isDuplicate(state, seat, c));
  if (anyNonDuplicate && isDuplicate(state, seat, card)) {
    throw new IllegalActionError(`cannot build duplicate ${card} while non-duplicates remain`);
  }
  return card;
}

export function resolveDiscardBuild(state: State, seat: number, discardIndex: number, ctx: EngineCtx): GameEvent[] {
  const card = state.discard[discardIndex]!;
  state.discard.splice(discardIndex, 1);
  state.cities[seat]!.push(card);
  const def = cardDef(card);
  if (def.coins) state.coins[seat]! += def.coins;
  if (def.commercial && def.commercial.coinsPer > 0) {
    state.coins[seat]! += def.commercial.coinsPer * commercialCount(state, seat, def.commercial);
  }
  state.pendingHalikarnassos = null;
  state.log.push({ kind: 'halikarnassos', player: state.players[seat]!.id, card });
  const events: GameEvent[] = [
    { type: 'chat', text: `⁂ ${state.players[seat]!.name} recovers ${card} from the discard pile.` },
  ];
  events.push(...advance(state, ctx));
  return events;
}

// ── Flow: pause for Halikarnassos, else next turn / age end ─────────────────

function rotateHands(hands: string[][], dir: 'left' | 'right'): string[][] {
  const n = hands.length;
  const out: string[][] = [];
  for (let t = 0; t < n; t++) {
    out.push(dir === 'left' ? hands[(t - 1 + n) % n]! : hands[(t + 1) % n]!);
  }
  return out;
}

export function advance(state: State, ctx: EngineCtx): GameEvent[] {
  if (state.pendingHalikarnassos !== null) {
    state.phase = 'halikarnassos';
    return [];
  }

  if (state.turn < 6) {
    state.hands = rotateHands(state.hands, passDirection(state.age));
    state.turn += 1;
    state.picks = state.players.map(() => null);
    state.phase = 'pick';
    return [];
  }

  // End of age: military.
  const events = runMilitary(state);

  if (state.age < 3) {
    const nextAge = (state.age + 1) as 1 | 2 | 3;
    state.age = nextAge;
    state.turn = 1;
    state.picks = state.players.map(() => null);
    state.hands = dealAge(nextAge, state.players.length, state.guilds, ctx.rng);
    state.olympiaUsedThisAge = state.players.map(() => false);
    state.phase = 'pick';
    state.log.push({ kind: 'age-start', age: nextAge });
    events.push({ type: 'chat', text: `⁂ Age ${ROMAN[nextAge]} dawns.` });
    return events;
  }

  // Final scoring.
  const scores = computeScores(state);
  const { winners, summary } = computeWinners(scores, state.players);
  state.scores = scores;
  state.winners = winners;
  state.summary = summary;
  state.phase = 'ended';
  state.endedLingerUntil = ctx.now + ENDED_LINGER_MS;
  state.log.push({ kind: 'end', winners, summary });
  events.push({ type: 'chat', text: `⁂ ${summary}.` });
  return events;
}

// ── Military ───────────────────────────────────────────────────────────────

export function runMilitary(state: State): GameEvent[] {
  const n = state.players.length;
  const age = state.age;
  const value = age === 1 ? 1 : age === 2 ? 3 : 5;
  const shields = state.players.map((_, i) => shieldsOf(state, i));
  const results: { player: PlayerId; neighbor: PlayerId; outcome: 'win' | 'loss' | 'tie'; delta: number }[] = [];

  for (let i = 0; i < n; i++) {
    for (const j of [leftIndex(i, n), rightIndex(i, n)]) {
      let outcome: 'win' | 'loss' | 'tie';
      let delta: number;
      if (shields[i]! > shields[j]!) {
        outcome = 'win';
        delta = value;
        state.militaryWins[i]! += value;
      } else if (shields[i]! < shields[j]!) {
        outcome = 'loss';
        delta = -1;
        state.militaryLosses[i]! += 1;
      } else {
        outcome = 'tie';
        delta = 0;
      }
      results.push({ player: state.players[i]!.id, neighbor: state.players[j]!.id, outcome, delta });
    }
  }

  state.log.push({ kind: 'military', age, results });
  return [
    { type: 'military', age, results },
    { type: 'chat', text: `⁂ Age ${ROMAN[age]} conflicts are settled.` },
  ];
}
