import type { Rng } from './rng.js';

/**
 * The engine contract — the seam between game rules and everything else.
 *
 * Engines are PURE: no IO, no wall clock, no Math.random. All time comes in
 * via EngineCtx.now, all randomness via EngineCtx.rng. `applyAction` and
 * `tick` must not mutate their input state; they return the next state.
 * This is what makes every game unit-testable as (state, action) -> state.
 */

export type PlayerId = string;

export type GameId =
  | 'codenames'
  | 'drawasaurus'
  | 'chess'
  | 'chess4'
  | 'bughouse'
  | 'gartic'
  | 'werewolf'
  | 'secret-hitler'
  | 'tetris'
  | 'hanabi'
  | 'seven-wonders'
  | 'karts';

export interface GamePlayer {
  id: PlayerId;
  name: string;
  /** 0-based seat index, stable for the whole match. */
  seat: number;
}

export interface GameMeta {
  id: GameId;
  name: string;
  /** One evocative line, shown on the table card. */
  tagline: string;
  minPlayers: number;
  maxPlayers: number;
  supportsSpectators: boolean;
  /**
   * If set, the server calls tick() every this-many ms while the game is
   * active. Omit for purely event-driven games (e.g. chess).
   */
  tickIntervalMs?: number;
  /**
   * If true, room chat messages are routed through applyAction as
   * { type: 'chat', text } instead of being broadcast by the server.
   * Used by games where chat IS gameplay (guessing) or must be filtered
   * (werewolf night talk). The engine then emits 'chat' GameEvents.
   */
  interceptsChat?: boolean;
}

export interface EngineCtx {
  /** Server clock, ms since epoch. Engines store deadlines against this. */
  now: number;
  /** Seeded per match. */
  rng: Rng;
}

/**
 * Transient, non-state output of an action/tick: chat lines, sounds, toasts.
 * `to` restricts delivery to specific players; omit to broadcast (spectators
 * included). Shape beyond `type` is game-defined; the client-side game UI
 * receives these verbatim.
 */
export interface GameEvent {
  type: string;
  to?: PlayerId[];
  [key: string]: unknown;
}

export interface ActionResult<S> {
  state: S;
  events?: GameEvent[];
}

export type GameStatus =
  | { phase: 'active' }
  | { phase: 'ended'; winners: PlayerId[]; summary: string };

/** Thrown by applyAction for out-of-turn / malformed / rule-breaking input. */
export class IllegalActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalActionError';
  }
}

export interface GameEngine<S, A extends { type: string }, V> {
  meta: GameMeta;
  /** players.length is guaranteed within [minPlayers, maxPlayers]. */
  init(players: GamePlayer[], ctx: EngineCtx): S;
  /**
   * Apply one player action. Throws IllegalActionError on invalid input —
   * the server converts that into an error message to that player only.
   */
  applyAction(state: S, player: PlayerId, action: A, ctx: EngineCtx): ActionResult<S>;
  /**
   * Advance time-based logic (deadlines, gravity). Return null when nothing
   * changed so the server can skip re-broadcasting views.
   */
  tick?(state: S, ctx: EngineCtx): ActionResult<S> | null;
  /**
   * Redact state for one viewer. viewer=null is a spectator. Must be
   * JSON-serializable and must not leak hidden information (roles, hands,
   * the codenames key, ...). The client game UI renders exactly this.
   */
  view(state: S, viewer: PlayerId | null): V;
  status(state: S): GameStatus;
}

/** Type-erased handle the server/room layer works with. */
export type AnyGameEngine = GameEngine<unknown, { type: string }, unknown>;
