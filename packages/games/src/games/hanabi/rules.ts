import { IllegalActionError } from '@parlour/shared';
import type { GameEvent, PlayerId } from '@parlour/shared';
import {
  CLUE_TOKENS_MAX,
  freshKnowledge,
  isComplete,
  matchesClue,
  sumStacks,
  withNegativeClue,
  withPositiveClue,
} from './cards.js';
import {
  appendLog,
  clueNarration,
  discardNarration,
  fireworksNarration,
  FUSE_OUT_SUMMARY,
  playNarration,
  scoreBandSummary,
} from './narration.js';
import type { Action, Card, EndReason, HandCard, State } from './types.js';

function systemChat(text: string): GameEvent {
  return { type: 'chat', from: '⁂', kind: 'system', text };
}

function currentPlayerId(state: State): PlayerId {
  return state.players[state.currentPlayerIndex]!.id;
}

function nameOf(state: State, playerId: PlayerId): string {
  return state.players.find((p) => p.id === playerId)?.name ?? playerId;
}

function assertActive(state: State): void {
  if (state.ended) {
    throw new IllegalActionError('the game has already ended');
  }
}

function assertCurrentPlayer(state: State, playerId: PlayerId): void {
  if (playerId !== currentPlayerId(state)) {
    throw new IllegalActionError('it is not your turn');
  }
}

function validateIndex(hand: readonly HandCard[], index: number): void {
  if (!Number.isInteger(index) || index < 0 || index >= hand.length) {
    throw new IllegalActionError(`index must be an integer 0-${hand.length - 1}`);
  }
}

/** Removes the card at `index`; the rest slide down and a replacement is drawn to the end. */
function removeAndDraw(
  hand: readonly HandCard[],
  index: number,
  deck: readonly Card[],
): { hand: HandCard[]; deck: Card[] } {
  const rest = [...hand.slice(0, index), ...hand.slice(index + 1)];
  if (deck.length === 0) return { hand: rest, deck: [] };
  const [drawn, ...restDeck] = deck;
  return { hand: [...rest, { card: drawn!, knowledge: freshKnowledge() }], deck: restDeck };
}

function endGame(state: State, reason: EndReason): State {
  const score = reason === 'fuses' ? 0 : sumStacks(state.stacks);
  const summary = reason === 'fuses' ? FUSE_OUT_SUMMARY : scoreBandSummary(score);
  return {
    ...state,
    ended: true,
    endReason: reason,
    finalScore: score,
    summary,
    log: appendLog(state.log, summary),
  };
}

/**
 * Advances to the next seat, handling the deck-exhaustion final round: once
 * the deck runs dry, every seated player (including whoever drew the last
 * card) gets exactly one more turn before the game ends.
 */
function advanceTurn(state: State, events: GameEvent[]): { state: State; events: GameEvent[] } {
  const playerCount = state.players.length;
  let finalRoundTurnsRemaining = state.finalRoundTurnsRemaining;

  if (finalRoundTurnsRemaining !== null) {
    const remaining = finalRoundTurnsRemaining - 1;
    if (remaining <= 0) {
      return { state: endGame({ ...state, finalRoundTurnsRemaining: 0 }, 'deck'), events };
    }
    finalRoundTurnsRemaining = remaining;
  } else if (state.deck.length === 0) {
    finalRoundTurnsRemaining = playerCount;
  }

  const currentPlayerIndex = (state.currentPlayerIndex + 1) % playerCount;
  return { state: { ...state, currentPlayerIndex, finalRoundTurnsRemaining }, events };
}

export function applyClue(
  state: State,
  playerId: PlayerId,
  action: Extract<Action, { type: 'clue' }>,
): { state: State; events: GameEvent[] } {
  assertActive(state);
  assertCurrentPlayer(state, playerId);

  const { target, clue } = action;
  if (target === playerId) {
    throw new IllegalActionError('cannot clue yourself');
  }
  const targetHand = state.hands[target];
  if (!targetHand) {
    throw new IllegalActionError('unknown clue target');
  }
  if (state.clueTokens < 1) {
    throw new IllegalActionError('no clue tokens remaining');
  }

  const touched: number[] = [];
  targetHand.forEach((hc, i) => {
    if (matchesClue(hc.card, clue)) touched.push(i);
  });
  if (touched.length === 0) {
    throw new IllegalActionError('clue must touch at least one card in the target hand');
  }

  const newHand = targetHand.map((hc, i) =>
    touched.includes(i)
      ? { ...hc, knowledge: withPositiveClue(hc.knowledge, clue) }
      : { ...hc, knowledge: withNegativeClue(hc.knowledge, clue) },
  );

  const text = clueNarration(nameOf(state, playerId), nameOf(state, target), touched, clue);
  const nextState: State = {
    ...state,
    hands: { ...state.hands, [target]: newHand },
    clueTokens: state.clueTokens - 1,
    log: appendLog(state.log, text),
  };

  const events: GameEvent[] = [
    { type: 'clued', from: playerId, target, clue, touched },
    systemChat(text),
  ];
  return advanceTurn(nextState, events);
}

export function applyPlay(
  state: State,
  playerId: PlayerId,
  action: Extract<Action, { type: 'play' }>,
): { state: State; events: GameEvent[] } {
  assertActive(state);
  assertCurrentPlayer(state, playerId);

  const hand = state.hands[playerId];
  if (!hand) throw new IllegalActionError('not a seated player');
  validateIndex(hand, action.index);

  const { card } = hand[action.index]!;
  const ok = card.rank === state.stacks[card.color] + 1;
  const name = nameOf(state, playerId);

  let stacks = state.stacks;
  let discard = state.discard;
  let fuseTokens = state.fuseTokens;
  let clueTokens = state.clueTokens;
  let log = appendLog(state.log, playNarration(name, card, ok));
  const events: GameEvent[] = [{ type: 'played', player: playerId, card, ok }];

  if (ok) {
    stacks = { ...stacks, [card.color]: card.rank };
    if (card.rank === 5) {
      clueTokens = Math.min(CLUE_TOKENS_MAX, clueTokens + 1);
      events.push({ type: 'fireworks', color: card.color });
      log = appendLog(log, fireworksNarration(card.color));
    }
  } else {
    discard = [...discard, card];
    fuseTokens = fuseTokens - 1;
  }
  events.push(systemChat(playNarration(name, card, ok)));

  const { hand: newHand, deck } = removeAndDraw(hand, action.index, state.deck);
  const nextState: State = {
    ...state,
    hands: { ...state.hands, [playerId]: newHand },
    deck,
    stacks,
    discard,
    fuseTokens,
    clueTokens,
    log,
  };

  if (fuseTokens <= 0) {
    return { state: endGame(nextState, 'fuses'), events };
  }
  if (isComplete(stacks)) {
    return { state: endGame(nextState, 'perfect'), events };
  }
  return advanceTurn(nextState, events);
}

/**
 * Post-game acknowledgment: any seated player brings the curtain down on an
 * ended game, letting `status()` finally report 'ended' so the shell can tear
 * the match down. Idempotent — two players acknowledging at once is the same
 * request twice, not an error.
 */
export function applyFinish(state: State, playerId: PlayerId): { state: State; events: GameEvent[] } {
  if (!state.players.some((p) => p.id === playerId)) {
    throw new IllegalActionError('not a seated player');
  }
  if (!state.ended) {
    throw new IllegalActionError('the show is still on');
  }
  if (state.finished) {
    return { state, events: [] };
  }
  return { state: { ...state, finished: true }, events: [] };
}

export function applyDiscard(
  state: State,
  playerId: PlayerId,
  action: Extract<Action, { type: 'discard' }>,
): { state: State; events: GameEvent[] } {
  assertActive(state);
  assertCurrentPlayer(state, playerId);

  const hand = state.hands[playerId];
  if (!hand) throw new IllegalActionError('not a seated player');
  if (state.clueTokens >= CLUE_TOKENS_MAX) {
    throw new IllegalActionError('cannot discard while clue tokens are at the maximum');
  }
  validateIndex(hand, action.index);

  const { card } = hand[action.index]!;
  const { hand: newHand, deck } = removeAndDraw(hand, action.index, state.deck);
  const text = discardNarration(nameOf(state, playerId), card);

  const nextState: State = {
    ...state,
    hands: { ...state.hands, [playerId]: newHand },
    deck,
    discard: [...state.discard, card],
    clueTokens: state.clueTokens + 1,
    log: appendLog(state.log, text),
  };

  return advanceTurn(nextState, [systemChat(text)]);
}
