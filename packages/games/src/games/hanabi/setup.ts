import type { EngineCtx, GamePlayer, PlayerId } from '@parlour/shared';
import { buildDeck, CLUE_TOKENS_MAX, COLORS, FUSE_TOKENS_START, freshKnowledge, handSizeFor } from './cards.js';
import type { Color, HandCard, State } from './types.js';

export function createInitialState(players: readonly GamePlayer[], ctx: EngineCtx): State {
  const seated = [...players].sort((a, b) => a.seat - b.seat);
  const deck = ctx.rng.shuffle(buildDeck());
  const handSize = handSizeFor(seated.length);

  const hands: Record<PlayerId, HandCard[]> = {};
  for (const player of seated) hands[player.id] = [];

  let cursor = 0;
  for (let round = 0; round < handSize; round++) {
    for (const player of seated) {
      const card = deck[cursor]!;
      cursor++;
      hands[player.id]!.push({ card, knowledge: freshKnowledge() });
    }
  }
  const remainingDeck = deck.slice(cursor);

  const firstPlayer = ctx.rng.pick(seated);
  const currentPlayerIndex = seated.findIndex((p) => p.id === firstPlayer.id);

  const stacks = Object.fromEntries(COLORS.map((color) => [color, 0])) as Record<Color, number>;

  return {
    players: seated,
    hands,
    deck: remainingDeck,
    discard: [],
    stacks,
    clueTokens: CLUE_TOKENS_MAX,
    fuseTokens: FUSE_TOKENS_START,
    currentPlayerIndex,
    finalRoundTurnsRemaining: null,
    log: [],
    ended: false,
    endReason: null,
    finalScore: null,
    summary: null,
    finished: false,
  };
}
