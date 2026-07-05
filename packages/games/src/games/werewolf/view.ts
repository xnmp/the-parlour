import type { PlayerId } from '@parlour/shared';
import type { PublicPlayerInfo, State, View, YouView } from './types.js';
import { isAlive, playerIds } from './selectors.js';

/**
 * Redacts state for one viewer. See docs/games/werewolf.md "View":
 * everyone sees the public shape (who's alive, dead players' revealed
 * roles, vote tallies, narration log); only the viewer's own private
 * knowledge (role, wolf teammates, seer findings, or — once dead — every
 * role) is added on top.
 */
export function buildView(state: State, viewer: PlayerId | null): View {
  const ended = state.phase === 'ended';
  const viewerDead = viewer !== null && !isAlive(state, viewer);

  const players: PublicPlayerInfo[] = playerIds(state).map((id) => {
    const alive = isAlive(state, id);
    const roleIsPublic = ended || !alive || id === viewer || viewerDead;
    return roleIsPublic ? { id, alive, role: state.roles[id] } : { id, alive };
  });

  return {
    phase: state.phase,
    round: state.round,
    deadline: state.deadline,
    players,
    votes: { ...state.dayVotes },
    log: state.log,
    winner: state.winner,
    you: viewer !== null ? buildYouView(state, viewer, viewerDead) : null,
  };
}

function buildYouView(state: State, viewer: PlayerId, viewerDead: boolean): YouView | null {
  const role = state.roles[viewer];
  if (role === undefined) return null;

  return {
    role,
    ...(role === 'wolf'
      ? { fellowWolves: playerIds(state).filter((id) => id !== viewer && state.roles[id] === 'wolf') }
      : {}),
    ...(role === 'seer' ? { seerFindings: state.seerFindings[viewer] ?? [] } : {}),
    ...(viewerDead ? { allRoles: { ...state.roles } } : {}),
  };
}
