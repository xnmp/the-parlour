import type { GamePlayer, PlayerId } from '@parlour/shared';
import type { DrawOp, StrokeInput } from './drawing.js';

/**
 * Domain types for Drawasaurus. See docs/games/drawasaurus.md for the full
 * spec this implementation replicates.
 */

export type Phase = 'choosing' | 'drawing' | 'reveal' | 'ended';

/**
 * Full engine state. `players` is seat-sorted and fixed for the whole
 * match — it also IS the turn order, so there is no separate turn-order
 * array to keep in sync. The current drawer is `players[drawerIndex]`
 * (see `selectors.ts`'s `requireDrawer`), rather than a redundant stored
 * field, so there's only one source of truth to update per turn.
 */
export interface State {
  readonly phase: Phase;
  readonly players: readonly GamePlayer[];
  /** 1-based; 1..TOTAL_ROUNDS. */
  readonly round: number;
  /** Index into `players` of the current (or, during 'reveal', just-finished) drawer. */
  readonly drawerIndex: number;
  /**
   * ms-epoch deadline for the current phase. During 'ended' it is the
   * podium linger window — the match stays status-'active' until it
   * elapses, then tick nulls it and status() reports the match over.
   */
  readonly deadline: number | null;
  /** The 3 offered words; set during 'choosing', null otherwise. Secret to non-drawers. */
  readonly wordChoices: readonly string[] | null;
  /** The chosen word; null until picked, cleared entering the next 'choosing'. Secret while 'drawing'. */
  readonly word: string | null;
  readonly ops: readonly DrawOp[];
  /** This turn's correct guessers, in guess order, mapped to the points they earned. */
  readonly guessedBy: Readonly<Record<PlayerId, number>>;
  /** Letter positions (indices into `word`; spaces are never included) revealed as hints this turn. */
  readonly hintIndices: readonly number[];
  /** Cumulative scores, every player, updated as points are awarded. */
  readonly scores: Readonly<Record<PlayerId, number>>;
  /** Full per-player deltas (guessers + drawer) for the turn that just ended; shown during 'reveal'. Null otherwise. */
  readonly turnDeltas: Readonly<Record<PlayerId, number>> | null;
}

export type Action =
  | { readonly type: 'chooseWord'; readonly word: string }
  | { readonly type: 'stroke'; readonly stroke: StrokeInput }
  | { readonly type: 'chat'; readonly text: string };

export interface ScoreEntry {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly score: number;
}

export interface DeltaEntry {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly delta: number;
}

/**
 * Redacted, per-viewer projection of `State`. `viewer === null` is a
 * spectator. Never leaks the word to non-drawers while drawing, or the
 * word choices to anyone but the drawer while choosing.
 */
export interface View {
  readonly phase: Phase;
  readonly round: number;
  readonly totalRounds: number;
  readonly drawer: PlayerId;
  /** ms-epoch deadline for the current phase; during 'ended', the podium linger window. */
  readonly deadline: number | null;
  readonly ops: readonly DrawOp[];
  /** Cumulative scores, highest first (ties keep player order). */
  readonly scores: readonly ScoreEntry[];
  /** Names of players who've already guessed correctly this turn, in guess order. */
  readonly guessedBy: readonly string[];
  /** Word-shape mask: revealed letters in place, underscores otherwise, spaces as spaces. Null before a word exists. */
  readonly hintMask: string | null;
  /** The word itself — visible only to the drawer, or to anyone once 'reveal'/'ended'. */
  readonly word: string | null;
  /** The 3 offered words — visible only to the drawer while 'choosing'. */
  readonly wordChoices: readonly string[] | null;
  /** Whether the viewer has already guessed correctly this turn. */
  readonly youGuessedIt: boolean;
  /** Points the viewer earned this turn (0 if none yet, or not applicable). */
  readonly yourPoints: number;
  /** This turn's full score deltas, for the reveal interstitial. Null outside 'reveal'. */
  readonly turnDeltas: readonly DeltaEntry[] | null;
}
