import type { PlayerId } from '@parlour/shared';

/**
 * Domain types for Werewolf. See docs/games/werewolf.md for the full spec.
 */

/** A player's hidden allegiance/ability for the match. */
export type Role = 'wolf' | 'seer' | 'doctor' | 'villager';

/** The two win conditions the game resolves to. */
export type Team = 'wolves' | 'village';

/** Persisted game phase. `dawn` is modeled as an instantaneous narration
 * emitted while resolving `night` -> `day`, not a phase of its own. */
export type Phase = 'night' | 'day' | 'ended';

export const NIGHT_MS = 45_000;
export const DAY_MS = 150_000;

/** How long the ended-phase reveal (win banner + full role reveal) stays on
 * screen before the engine reports terminal status and the shell tears the
 * match down. Without this linger the WinScreen would unmount in the same
 * server pass that decided the winner — no player would ever see it. */
export const ENDED_REVEAL_MS = 10_000;

/** '⁂' speaks for the game itself (narration, system notices). */
export const NARRATOR = '⁂';

/** A public narration line, persisted so late joiners/reconnects have
 * context via view().log. Player chat is NOT stored here — only the
 * game's own announcements are. */
export interface LogEntry {
  round: number;
  text: string;
  ts: number;
}

/** One seer reading, accumulated privately in the seer's own view. */
export interface SeerFinding {
  round: number;
  target: PlayerId;
  isWolf: boolean;
}

/** In-progress night submissions for the current round. Cleared each time
 * a new night begins. */
export interface NightState {
  /** wolf -> chosen victim. */
  wolfVotes: Record<PlayerId, PlayerId>;
  /** Set once the living seer has looked this round. */
  seerTarget?: PlayerId;
  /** Set once the living doctor has protected this round. */
  doctorTarget?: PlayerId;
}

export function emptyNight(): NightState {
  return { wolfVotes: {} };
}

/**
 * The full authoritative game state. Immutable: every transition returns a
 * new object rather than mutating this one.
 */
export interface State {
  /** Every seated player's assigned role, fixed for the whole match. */
  roles: Record<PlayerId, Role>;
  /** Display names captured at init. Engine-emitted chat and narration are
   * user-facing, so they must speak in names — session ids (`p_<uuid>`)
   * would otherwise leak straight into the chat panel and chronicle. */
  names: Record<PlayerId, string>;
  /** Alive/dead per player. Absent-vs-false is never relied upon; every
   * seated player has an explicit entry. */
  alive: Record<PlayerId, boolean>;
  phase: Phase;
  /** Increments each time a new night begins; the first night is round 1. */
  round: number;
  /** ctx.now-based deadline for the current phase. */
  deadline: number;
  night: NightState;
  /** voter -> target, or null for an explicit abstain. Reset when a new
   * day begins; left visible through the following night as the public
   * record of the last vote. */
  dayVotes: Record<PlayerId, PlayerId | null>;
  /** seer playerId -> their accumulated readings. */
  seerFindings: Record<PlayerId, SeerFinding[]>;
  log: LogEntry[];
  winner: Team | null;
  /** True once the post-win reveal window (ENDED_REVEAL_MS) has elapsed.
   * `status()` keeps reporting 'active' while `phase === 'ended'` but
   * `finalized` is false, so the shell leaves the match (and its WinScreen)
   * up for the reveal; the tick that flips this hands control back. */
  finalized: boolean;
}

/**
 * Player-submitted actions. Chat is routed through the engine (not
 * broadcast directly) because night visibility depends on role and phase.
 */
export type Action =
  | { type: 'nightAction'; target: PlayerId }
  | { type: 'vote'; target: PlayerId | null }
  | { type: 'chat'; text: string };

/** One player's public-facing row: everyone always sees who's alive; a
 * dead player's role becomes public knowledge the moment they die. */
export interface PublicPlayerInfo {
  id: PlayerId;
  alive: boolean;
  role?: Role;
}

/** Everything only the viewer themself should see. */
export interface YouView {
  role: Role;
  /** Present only for a wolf viewer: their fellow living-or-dead wolves. */
  fellowWolves?: PlayerId[];
  /** Present only for the seer. */
  seerFindings?: SeerFinding[];
  /** Present only once the viewer is dead: the dead are bored and gossip
   * freely, so they see every role. */
  allRoles?: Record<PlayerId, Role>;
}

/**
 * The redacted view handed to one viewer (`null` = spectator). Must never
 * leak hidden information the viewer isn't entitled to.
 */
export interface View {
  phase: Phase;
  round: number;
  deadline: number;
  players: PublicPlayerInfo[];
  /** Public day-vote tallies: who is voting for whom, right now. */
  votes: Record<PlayerId, PlayerId | null>;
  log: LogEntry[];
  winner: Team | null;
  you: YouView | null;
}
