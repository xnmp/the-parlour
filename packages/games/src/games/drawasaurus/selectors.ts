import { IllegalActionError, type GamePlayer, type PlayerId } from '@parlour/shared';
import type { State } from './types.js';

/** '⁂' speaks for the game itself (narration, system notices) — matches werewolf's convention. */
export const NARRATOR = '⁂';

/** The player currently (or, during 'reveal', just-finished) drawing. */
export function requireDrawer(state: State): GamePlayer {
  const drawer = state.players[state.drawerIndex];
  if (!drawer) throw new Error(`drawasaurus: no player at drawerIndex ${state.drawerIndex}`);
  return drawer;
}

/** A seated player by id — throws IllegalActionError for anyone not in the match. */
export function requirePlayer(state: State, id: PlayerId): GamePlayer {
  const player = state.players.find((p) => p.id === id);
  if (!player) throw new IllegalActionError(`drawasaurus: unknown player '${id}'`);
  return player;
}

/** Other players present at turn start — the denominator for the drawer's score. */
export function eligibleGuesserCount(state: State): number {
  return state.players.length - 1;
}
