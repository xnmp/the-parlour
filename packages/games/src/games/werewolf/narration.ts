import type { EngineCtx, GameEvent } from '@parlour/shared';
import { NARRATOR } from './types.js';
import type { LogEntry, State } from './types.js';

/**
 * The game's own announcements (night falls, deaths, lynch results, wins).
 * Persisted into state.log (so reconnecting viewers have context) and
 * emitted live as a broadcast chat event (`to` omitted -> everyone,
 * spectators included).
 */
export function announce(state: State, ctx: EngineCtx, text: string): { state: State; event: GameEvent } {
  const entry: LogEntry = { round: state.round, text, ts: ctx.now };
  const next: State = { ...state, log: [...state.log, entry] };
  const event: GameEvent = { type: 'chat', from: NARRATOR, kind: 'system', text, ts: ctx.now };
  return { state: next, event };
}
