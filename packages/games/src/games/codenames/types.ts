import type { PlayerId } from '@parlour/shared';

/** Domain types for Codenames — shared by setup, rules, and view logic. */

export type Team = 'red' | 'blue';

export type Role = 'spymaster' | 'operative';

/** The true color of a board card. Only spymasters may see this pre-reveal. */
export type CardColor = Team | 'bystander' | 'assassin';

export type Stage = 'clue' | 'guess';

export interface Clue {
  word: string;
  count: number;
}

/**
 * `guessesLeft` is `'unlimited'` when the spymaster gave a count-0 clue
 * (no cap on guesses this turn); otherwise a finite countdown.
 */
export type GuessesLeft = number | 'unlimited';

export interface Turn {
  team: Team;
  stage: Stage;
  clue: Clue | null;
  guessesLeft: GuessesLeft;
}

export interface Seat {
  id: PlayerId;
  name: string;
  team: Team;
  role: Role;
}

/** Full engine state. Contains hidden info (`key`) that view() must redact. */
export interface State {
  /** Board words, index-aligned with `key` and `revealed`. Always length 25. */
  words: string[];
  /** True color of every card, index-aligned with `words`. Hidden until revealed. */
  key: CardColor[];
  /** Whether each card has been flipped, index-aligned with `words`. */
  revealed: boolean[];
  /** Every seated player with their team/role assignment (public info). */
  seats: Seat[];
  turn: Turn;
  winner: Team | null;
  /** Narration for the ending, set alongside `winner`; null while active. */
  summary: string | null;
  /**
   * Server clock (EngineCtx.now) at the moment `winner` was decided; null
   * while active. The win lingers on screen for a short window before
   * status() reports 'ended' — without it the shell tears the board down in
   * the same instant the winning card flips, so nobody ever sees the win.
   */
  endedAt: number | null;
  /** True once the post-win linger has elapsed; only then does status() end. */
  finished: boolean;
}

export type Action =
  | { type: 'clue'; word: string; count: number }
  | { type: 'guess'; index: number }
  | { type: 'endGuessing' };

/** Board card as shown to a viewer: unrevealed cards carry no color info. */
export interface ViewCard {
  word: string;
  /** Present only once this card has been revealed. */
  color: CardColor | null;
}

/** A seat as shown publicly — team and role are public knowledge in Codenames. */
export interface ViewSeat {
  id: PlayerId;
  name: string;
  team: Team;
  role: Role;
}

export interface ViewTurn {
  /** Team whose spymaster/operatives are currently acting. */
  team: Team;
  /** 'clue': waiting for this team's spymaster. 'guess': operatives may guess. */
  stage: Stage;
  /** The active clue, or null before one has been given this turn. */
  clue: Clue | null;
  /** Guesses remaining this turn, or 'unlimited' for a count-0 clue. */
  guessesLeft: GuessesLeft;
}

/** Redacted, per-viewer projection of State. JSON-serializable, no hidden-info leaks. */
export interface View {
  /** Board cards in board order (length 25). Unrevealed cards have `color: null`. */
  cards: ViewCard[];
  /** All seated players and their public team/role. */
  seats: ViewSeat[];
  /** Whose turn it is, what stage, the active clue, and guesses remaining. */
  turn: ViewTurn;
  /** Winning team, or null while the game is still active. */
  winner: Team | null;
  /** Unrevealed card count per team — the running score. */
  score: { red: number; blue: number };
  /**
   * Full key (true color of every card), present ONLY for the viewer's own
   * benefit when they are a spymaster. Omitted for operatives and spectators.
   */
  key?: CardColor[];
  /** The viewer's role, or null if they are not a seated player. */
  yourRole: Role | null;
  /** The viewer's team, or null if they are not a seated player. */
  yourTeam: Team | null;
}
