import type { GamePlayer, PlayerId } from '@parlour/shared';

/** Domain types for Hanabi — shared by setup, rules, narration, and view logic. */

export type Color = 'red' | 'yellow' | 'green' | 'blue' | 'white';

export type Rank = 1 | 2 | 3 | 4 | 5;

export interface Card {
  color: Color;
  rank: Rank;
}

/**
 * What is currently known about a card's identity, accumulated from clues.
 * `color`/`rank` are set once a matching positive clue has touched the card;
 * `notColors`/`notRanks` accumulate every color/rank ruled out by clues that
 * did NOT touch it.
 */
export interface Knowledge {
  color: Color | null;
  rank: Rank | null;
  notColors: Color[];
  notRanks: Rank[];
}

export interface HandCard {
  card: Card;
  knowledge: Knowledge;
}

export type Clue = { kind: 'color'; color: Color } | { kind: 'rank'; rank: Rank };

export type Action =
  | { type: 'clue'; target: PlayerId; clue: Clue }
  | { type: 'play'; index: number }
  | { type: 'discard'; index: number }
  /**
   * Post-game acknowledgment: brings the curtain down on an `ended` game.
   * Until some seated player sends it, `status()` stays 'active' so the shell
   * keeps the match mounted and everyone can study the curtain-call screen
   * (final hands, score band) instead of it being unmounted on the very next
   * server message.
   */
  | { type: 'finish' };

export type EndReason = 'fuses' | 'perfect' | 'deck';

/** Full engine state. Contains hidden info (card identities) that view() must redact. */
export interface State {
  /** Seated players, sorted by seat; also the fixed turn order. */
  players: GamePlayer[];
  /** Each player's hand, keyed by player id. Card order is draw order; new draws are appended. */
  hands: Record<PlayerId, HandCard[]>;
  /** Face-down draw pile; index 0 is the next card drawn. */
  deck: Card[];
  /** Discarded and misplayed cards, in the order they left play. */
  discard: Card[];
  /** Top completed rank per color; 0 means the stack hasn't been started. */
  stacks: Record<Color, number>;
  /** Clue tokens available to spend, 0-8. */
  clueTokens: number;
  /** Fuse tokens remaining before the show ends in disaster; starts at 3. */
  fuseTokens: number;
  currentPlayerIndex: number;
  /**
   * Set the moment the deck runs dry: counts down one turn per seated
   * player (including the player who drew the last card). Null before that.
   */
  finalRoundTurnsRemaining: number | null;
  /** Narrated recent moves, oldest first, capped at the last 30. */
  log: string[];
  ended: boolean;
  endReason: EndReason | null;
  /** Awarded score, set once `ended` — 0 for a fuse-out regardless of stack totals. */
  finalScore: number | null;
  /** Parlour-voice narration of the outcome, set once `ended`. */
  summary: string | null;
  /**
   * True once a player has acknowledged the ended game (the 'finish' action).
   * `status()` only reports 'ended' — letting the shell tear the match down —
   * when both `ended` and `finished` are set; the gap in between is the
   * curtain call, where the end screen stays up.
   */
  finished: boolean;
}

// -- view --------------------------------------------------------------

/** The viewer's own card: identity hidden, only the accumulated knowledge marks. */
export interface OwnViewCard {
  knowledge: Knowledge;
  /**
   * The card's real identity, present only once the game has ended (official
   * Hanabi behavior: you look at your own hand once the show is over). Never
   * present while the game is still active — see `buildView` in view.ts.
   */
  revealed?: { color: Color; rank: Rank };
}

/** Any other player's card (or any card, for a spectator): fully face-up plus its knowledge marks. */
export interface OtherViewCard {
  color: Color;
  rank: Rank;
  knowledge: Knowledge;
}

export type ViewCard = OwnViewCard | OtherViewCard;

export interface HandView {
  playerId: PlayerId;
  playerName: string;
  /**
   * This player's hand in draw order. If this is the viewer's own hand,
   * every card is an `OwnViewCard` (no `color`/`rank`). Otherwise — or for
   * a spectator viewing anyone's hand — every card is an `OtherViewCard`.
   */
  cards: ViewCard[];
}

/** Redacted, per-viewer projection of State. JSON-serializable, no hidden-info leaks. */
export interface View {
  /** The viewer's own player id, or null for a spectator. */
  you: PlayerId | null;
  /** Player id whose turn it currently is. */
  currentPlayer: PlayerId;
  /** All seated players, in turn order. */
  players: { id: PlayerId; name: string }[];
  /** Every hand, in turn order — see `HandView` for the redaction rule. */
  hands: HandView[];
  /** Top completed rank per color; 0 means unstarted. */
  stacks: Record<Color, number>;
  /** All discarded and misplayed cards, sorted by color then rank. */
  discard: Card[];
  /** Clue tokens available to spend right now (0-8). */
  clueTokens: number;
  /** Fuse tokens remaining before the show ends in disaster (starts at 3). */
  fuseTokens: number;
  /** Cards left in the draw pile. */
  deckCount: number;
  /** Turns left in the final round once the deck ran dry, else null. */
  finalRoundTurnsRemaining: number | null;
  /** Narrated recent moves, oldest first, capped at the last 30. */
  log: string[];
  /**
   * Sum of the current stack tops while active. Once `ended` is true, this
   * is the awarded final score instead — 0 for a fuse-out, even if the
   * stacks themselves hold points.
   */
  score: number;
  /** True once the game has ended (3rd fuse, all stacks complete, or final round elapsed). */
  ended: boolean;
  /** Parlour-voice narration of the outcome. Present once `ended` is true, else null. */
  summary: string | null;
  /** Whether the viewer could discard right now (false when it isn't their turn, or at 8 clue tokens). */
  canDiscard: boolean;
  /** Player ids the viewer could legally clue right now; empty when it isn't their turn or clue tokens are 0. */
  legalClueTargets: PlayerId[];
}
