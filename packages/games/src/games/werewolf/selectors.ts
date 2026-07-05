import type { PlayerId } from '@parlour/shared';
import type { Role, State } from './types.js';

/** Pure read-only queries over State. No mutation, no IO. */

export function playerIds(state: State): PlayerId[] {
  return Object.keys(state.roles);
}

export function isAlive(state: State, id: PlayerId): boolean {
  return state.alive[id] === true;
}

export function livingIds(state: State): PlayerId[] {
  return playerIds(state).filter((id) => isAlive(state, id));
}

export function deadIds(state: State): PlayerId[] {
  return playerIds(state).filter((id) => !isAlive(state, id));
}

export function livingWolves(state: State): PlayerId[] {
  return livingIds(state).filter((id) => state.roles[id] === 'wolf');
}

/**
 * Every seated player has a role recorded at init; this just gives call
 * sites a non-undefined type when the invariant is known to hold, instead
 * of re-deriving `Role | undefined` at every use of `state.roles[id]`.
 */
export function roleOf(state: State, id: PlayerId): Role {
  const role = state.roles[id];
  if (role === undefined) throw new Error(`werewolf: no role recorded for player ${id}`);
  return role;
}

/** Display name for user-facing text (chat `from`, narration). Falls back
 * to the raw id so hand-built states without names still read sensibly. */
export function nameOf(state: State, id: PlayerId): string {
  return state.names[id] ?? id;
}
