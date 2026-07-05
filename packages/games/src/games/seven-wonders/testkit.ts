/**
 * Shared test helpers: player/ctx factories, a State fixture builder for
 * edge-case scenarios, and a simultaneous-pick driver.
 */

import { createRng } from '@parlour/shared';
import type { EngineCtx, GameEvent, GamePlayer } from '@parlour/shared';
import { engine } from './engine.js';
import type { Action, Pick, Seat, State } from './types.js';
import type { WonderId } from './wonders.js';

export function makePlayers(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, seat: i }));
}

export function makeCtx(seed = 1): EngineCtx {
  return { now: 0, rng: createRng(seed) };
}

export interface FixtureOpts {
  ids?: string[];
  age?: 1 | 2 | 3;
  turn?: number;
  phase?: State['phase'];
  hands?: string[][];
  picks?: (Pick | null)[];
  cities?: string[][];
  wonders?: { boardId: WonderId; stagesBuilt: number }[];
  coins?: number[];
  militaryWins?: number[];
  militaryLosses?: number[];
  discard?: string[];
  olympiaUsedThisAge?: boolean[];
  pendingHalikarnassos?: number | null;
  guilds?: string[];
}

/** Author a State directly for scenarios impractical to reach via random deals. */
export function fixture(opts: FixtureOpts = {}): State {
  const ids = opts.ids ?? ['p0', 'p1', 'p2'];
  const seated: Seat[] = ids.map((id, i) => ({ id, name: id, seat: i }));
  const fill = <T>(v: T): T[] => seated.map(() => v);
  return {
    players: seated,
    age: opts.age ?? 1,
    turn: opts.turn ?? 1,
    phase: opts.phase ?? 'pick',
    hands: opts.hands ?? seated.map(() => []),
    picks: opts.picks ?? seated.map(() => null),
    cities: opts.cities ?? seated.map(() => []),
    wonders: opts.wonders ?? seated.map(() => ({ boardId: 'gizah' as WonderId, stagesBuilt: 0 })),
    coins: opts.coins ?? fill(3),
    militaryWins: opts.militaryWins ?? fill(0),
    militaryLosses: opts.militaryLosses ?? fill(0),
    discard: opts.discard ?? [],
    olympiaUsedThisAge: opts.olympiaUsedThisAge ?? fill(false),
    pendingHalikarnassos: opts.pendingHalikarnassos ?? null,
    guilds: opts.guilds ?? [],
    log: [],
    scores: null,
    winners: null,
    summary: null,
    endedLingerUntil: null,
  };
}

/** Apply each player's pick in seat order; returns final state + last events. */
export function resolvePicks(
  state: State,
  actions: Action[],
  ctx: EngineCtx = makeCtx(),
): { state: State; events: GameEvent[] } {
  let s = state;
  let events: GameEvent[] = [];
  s.players.forEach((p, i) => {
    const r = engine.applyAction(s, p.id, actions[i]!, ctx);
    s = r.state;
    events = r.events ?? [];
  });
  return { state: s, events };
}

/** A pick action that discards the card at hand index 0. */
export const discard0: Action = { type: 'pick', handIndex: 0, use: 'discard' };
