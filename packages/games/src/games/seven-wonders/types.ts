/**
 * Domain types for the 7 Wonders engine. {@link State} carries hidden info
 * (other players' hands, unrevealed picks) that {@link View} must redact.
 * `engine.ts` re-exports State, Action and View.
 */

import type { PlayerId } from '@parlour/shared';
import type { CardColor, Resource, Science } from './cards.js';
import type { WonderId } from './wonders.js';
import type { Payment } from './payment.js';

export type Phase = 'pick' | 'halikarnassos' | 'ended';
export type PassDirection = 'left' | 'right';

/** A seated player, sorted by seat; the array index equals the seat position. */
export interface Seat {
  id: PlayerId;
  name: string;
  seat: number;
}

/** A player's built wonder board and how many stages are up (0..3). */
export interface WonderState {
  boardId: WonderId;
  stagesBuilt: number;
}

/**
 * A submitted turn action, hidden from other players until simultaneous
 * reveal. `olympia` requests the Olympia free-build (build for no cost).
 */
export interface Pick {
  handIndex: number;
  use: 'build' | 'wonder' | 'discard';
  olympia: boolean;
}

export type Action =
  /** Submit (or resubmit, replacing) this turn's pick. */
  | { type: 'pick'; handIndex: number; use: 'build' | 'wonder' | 'discard'; olympia?: boolean }
  /** Halikarnassos chooser: build a card from the discard pile for free. */
  | { type: 'discardBuild'; discardIndex: number };

/** One player's play within a reveal, for the resolution log / reveal event. */
export interface PlayLog {
  player: PlayerId;
  use: 'build' | 'wonder' | 'discard';
  /** The card name (for build/wonder-fuel/discard). */
  card?: string;
  /** 1-based wonder stage completed, for `use: 'wonder'`. */
  stage?: number;
  /** How the cost was paid (absent for chain/olympia free builds and discards). */
  payment?: Payment;
  /** Coins gained this reveal (commercial/tavern/discard/ephesos). */
  coinsGained?: number;
  /** True when built free via chain link. */
  free?: boolean;
  /** True when built free via the Olympia power. */
  olympia?: boolean;
}

/** Result of one player's military comparison with one neighbour at age end. */
export interface MilitaryResult {
  player: PlayerId;
  neighbor: PlayerId;
  outcome: 'win' | 'loss' | 'tie';
  /** Token value awarded to `player` (+age value, -1, or 0). */
  delta: number;
}

export type LogEntry =
  | { kind: 'age-start'; age: number }
  | { kind: 'reveal'; age: number; turn: number; plays: PlayLog[] }
  | { kind: 'military'; age: number; results: MilitaryResult[] }
  | { kind: 'halikarnassos'; player: PlayerId; card: string }
  | { kind: 'end'; winners: PlayerId[]; summary: string };

/** Per-player final score breakdown, in official scoring order. */
export interface ScoreBreakdown {
  player: PlayerId;
  military: number;
  treasury: number;
  wonders: number;
  civilian: number;
  scientific: number;
  commercial: number;
  guilds: number;
  total: number;
  /** Coin total, used to break ties after `total`. */
  coins: number;
}

/**
 * Full engine state. Holds hidden information: every player's `hands` and the
 * submitted-but-unrevealed `picks`. `view()` redacts both.
 */
export interface State {
  players: Seat[];
  age: 1 | 2 | 3;
  turn: number;
  phase: Phase;
  /** Cards currently held, per seat. Never leaked except to the owner. */
  hands: string[][];
  /** This turn's submitted picks, per seat (null = not yet submitted). */
  picks: (Pick | null)[];
  /** Built structures, per seat (card names, public). */
  cities: string[][];
  wonders: WonderState[];
  coins: number[];
  /** Accumulated positive military VP, per seat. */
  militaryWins: number[];
  /** Count of −1 defeat tokens, per seat. */
  militaryLosses: number[];
  /** Face-down shared discard pile (card names). */
  discard: string[];
  /** Whether the Olympia free-build has been used this age, per seat. */
  olympiaUsedThisAge: boolean[];
  /** Seat awaiting a Halikarnassos discard-build, or null. */
  pendingHalikarnassos: number | null;
  /** The N+2 guild names shuffled into the Age III deck. */
  guilds: string[];
  log: LogEntry[];
  scores: ScoreBreakdown[] | null;
  winners: PlayerId[] | null;
  summary: string | null;
  /**
   * ms-epoch until which the ended screen lingers. While set (with phase
   * 'ended'), `status()` still reports 'active' so the shell doesn't tear the
   * game UI down before anyone sees the final scorecard — the same pattern as
   * drawasaurus's podium linger. `tick()` nulls it once the window passes.
   */
  endedLingerUntil: number | null;
}

// ── View (redacted, per-viewer) ────────────────────────────────────────────

/** Public static info about a card, so the UI needs no card database. */
export interface PublicCard {
  name: string;
  color: CardColor;
  cost: { coins: number; resources: Resource[] };
  chainTo: string[];
  produces?: Resource[];
  choiceProduces?: Resource[];
  science?: Science;
  shields?: number;
  vp?: number;
  coins?: number;
}

/** A wonder stage as shown publicly, including whether it is built. */
export interface WonderStageView {
  cost: Resource[];
  built: boolean;
  /** Short effect label, e.g. "3 VP", "+9 coins", "science wildcard". */
  effect: string;
}

/** Public, per-player info visible to everyone. */
export interface PublicPlayer {
  id: PlayerId;
  name: string;
  seat: number;
  coins: number;
  /** Built card names (public). */
  city: string[];
  wonder: { id: WonderId; name: string; start: Resource; stagesBuilt: number; stages: WonderStageView[] };
  /** Total shields (red cards + Rhodos stage). */
  shields: number;
  /** Net military VP (wins − defeats). */
  militaryVP: number;
  /** Count of −1 defeat tokens (public; feeds Strategists' Guild). */
  defeatTokens: number;
  /** Science symbol counts from built green cards (wildcards excluded). */
  science: { compass: number; gear: number; tablet: number; wildcards: number };
  /** Whether this player has submitted their pick this turn. */
  hasSubmitted: boolean;
}

/** Affordability annotations for one card in the viewer's own hand. */
export interface HandCardView {
  handIndex: number;
  card: PublicCard;
  /** Already have a card of this name (structure) — cannot build. */
  isDuplicate: boolean;
  /** Can be built (via chain, or affordable payment). */
  canBuild: boolean;
  /** Buildable for free via a chain link. */
  canChain: boolean;
  /** The next wonder stage is affordable using this (or any) card as fuel. */
  canWonder: boolean;
  /** Cheapest payment to build, or null if unbuildable via normal payment. */
  buildCost: Payment | null;
}

/** The viewer's own submitted pick, echoed back. */
export interface PickView {
  handIndex: number;
  use: 'build' | 'wonder' | 'discard';
  olympia: boolean;
}

/** Redacted, per-viewer projection of {@link State}. JSON-serializable. */
export interface View {
  you: PlayerId | null;
  age: 1 | 2 | 3;
  turn: number;
  phase: Phase;
  passDirection: PassDirection;
  players: PublicPlayer[];
  discardCount: number;
  /** Player ids the game is still waiting on to act. */
  waitingOn: PlayerId[];
  /** The viewer's hand with affordability annotations (null if not a player / no hand). */
  hand: HandCardView[] | null;
  /** The viewer's submitted pick this turn, or null. */
  pick: PickView | null;
  /** True when the viewer may use the Olympia free-build this turn. */
  olympiaAvailable: boolean;
  /** During a Halikarnassos window, the full discard pile shown to its chooser. */
  halikarnassos: { chooser: PlayerId; discardPile: string[] } | null;
  log: LogEntry[];
  scores: ScoreBreakdown[] | null;
  winners: PlayerId[] | null;
  summary: string | null;
}
