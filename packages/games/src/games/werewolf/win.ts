import type { Role, State, Team } from './types.js';
import { livingIds } from './selectors.js';

export function teamOf(role: Role): Team {
  return role === 'wolf' ? 'wolves' : 'village';
}

/**
 * Checked after every death (night kill or lynch): village wins once every
 * wolf is dead; wolves win once they're at least as numerous as everyone
 * else still alive.
 */
export function checkWinner(state: State): Team | null {
  const wolves = livingIds(state).filter((id) => state.roles[id] === 'wolf');
  const others = livingIds(state).filter((id) => state.roles[id] !== 'wolf');
  if (wolves.length === 0) return 'village';
  if (wolves.length >= others.length) return 'wolves';
  return null;
}
