/**
 * Match setup: assign random wonders, pick the Age III guilds, deal Age I.
 * All randomness flows through ctx.rng so matches are replayable.
 */

import type { EngineCtx, GamePlayer } from '@parlour/shared';
import type { Rng } from '@parlour/shared';
import { buildAgeDeck, GUILD_NAMES } from './cards.js';
import { WONDER_IDS, type WonderId } from './wonders.js';
import type { Seat, State } from './types.js';

/** Deal a freshly shuffled age deck into `n` hands of 7. */
export function dealAge(age: 1 | 2 | 3, n: number, guilds: readonly string[], rng: Rng): string[][] {
  const deck = rng.shuffle(buildAgeDeck(age, n, guilds));
  const hands: string[][] = [];
  for (let i = 0; i < n; i++) hands.push(deck.slice(i * 7, i * 7 + 7));
  return hands;
}

export function createInitialState(players: readonly GamePlayer[], ctx: EngineCtx): State {
  const seated: Seat[] = [...players]
    .sort((a, b) => a.seat - b.seat)
    .map((p) => ({ id: p.id, name: p.name, seat: p.seat }));
  const n = seated.length;

  const boards: WonderId[] = ctx.rng.shuffle(WONDER_IDS).slice(0, n);
  const guilds = ctx.rng.shuffle(GUILD_NAMES).slice(0, n + 2);
  const hands = dealAge(1, n, guilds, ctx.rng);

  return {
    players: seated,
    age: 1,
    turn: 1,
    phase: 'pick',
    hands,
    picks: seated.map(() => null),
    cities: seated.map(() => []),
    wonders: boards.map((boardId) => ({ boardId, stagesBuilt: 0 })),
    coins: seated.map(() => 3),
    militaryWins: seated.map(() => 0),
    militaryLosses: seated.map(() => 0),
    discard: [],
    olympiaUsedThisAge: seated.map(() => false),
    pendingHalikarnassos: null,
    guilds,
    log: [{ kind: 'age-start', age: 1 }],
    scores: null,
    winners: null,
    summary: null,
    endedLingerUntil: null,
  };
}
