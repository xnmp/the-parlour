import type { GameStatus, PlayerId } from '@parlour/shared';
import { CLUE_TOKENS_MAX, sortedDiscard, sumStacks } from './cards.js';
import type { HandCard, HandView, State, View, ViewCard } from './types.js';

const LOG_VIEW_LIMIT = 30;

/**
 * `revealIdentity` is true for every hand but the viewer's own (or always,
 * for a spectator). For the viewer's own hand, `revealOwnAtEnd` additionally
 * unlocks the real identity once the game has ended — official Hanabi
 * behavior: you finally look at your own cards when the show is over — via
 * the separate `revealed` field, never by touching `color`/`rank` directly.
 */
function redactCard(hc: HandCard, revealIdentity: boolean, revealOwnAtEnd: boolean): ViewCard {
  if (revealIdentity) {
    return { color: hc.card.color, rank: hc.card.rank, knowledge: hc.knowledge };
  }
  return revealOwnAtEnd
    ? { knowledge: hc.knowledge, revealed: { color: hc.card.color, rank: hc.card.rank } }
    : { knowledge: hc.knowledge };
}

export function buildView(state: State, viewer: PlayerId | null): View {
  const currentPlayer = state.players[state.currentPlayerIndex]!.id;
  const isViewerTurn = !state.ended && viewer !== null && viewer === currentPlayer;

  const hands: HandView[] = state.players.map((player) => {
    const hand = state.hands[player.id] ?? [];
    // Spectators (viewer null) and anyone looking at another player's hand see it face-up;
    // only the viewer's own hand is redacted to knowledge-marks-only.
    const revealIdentity = viewer === null || viewer !== player.id;
    return {
      playerId: player.id,
      playerName: player.name,
      cards: hand.map((hc) => redactCard(hc, revealIdentity, state.ended)),
    };
  });

  return {
    you: viewer,
    currentPlayer,
    players: state.players.map((p) => ({ id: p.id, name: p.name })),
    hands,
    stacks: { ...state.stacks },
    discard: sortedDiscard(state.discard),
    clueTokens: state.clueTokens,
    fuseTokens: state.fuseTokens,
    deckCount: state.deck.length,
    finalRoundTurnsRemaining: state.finalRoundTurnsRemaining,
    log: state.log.slice(-LOG_VIEW_LIMIT),
    // While active: live progress. Once ended: the awarded score (0 for a fuse-out,
    // even though the stacks themselves may hold points) — never the raw stack sum.
    score: state.ended ? (state.finalScore ?? 0) : sumStacks(state.stacks),
    ended: state.ended,
    summary: state.summary,
    canDiscard: isViewerTurn && state.clueTokens < CLUE_TOKENS_MAX,
    legalClueTargets:
      isViewerTurn && state.clueTokens >= 1
        ? state.players.map((p) => p.id).filter((id) => id !== viewer)
        : [],
  };
}

export function computeStatus(state: State): GameStatus {
  // The gap between `ended` and `finished` is the curtain call: the game is
  // over (view.ended is true, the end screen is up on every page) but the
  // shell must not tear the match down until a player acknowledges with the
  // 'finish' action — otherwise the end screen only exists for one render.
  if (!state.ended || !state.finished) return { phase: 'active' };
  const score = state.finalScore ?? 0;
  const winners = score > 0 ? state.players.map((p) => p.id) : [];
  return { phase: 'ended', winners, summary: state.summary ?? '' };
}
