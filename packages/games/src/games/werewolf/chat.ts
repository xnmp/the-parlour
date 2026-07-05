import type { GameEvent, PlayerId } from '@parlour/shared';
import { NARRATOR } from './types.js';
import type { State } from './types.js';
import { deadIds, isAlive, livingWolves, nameOf, roleOf } from './selectors.js';

const SLEEP_TALK = 'you talk in your sleep — nobody hears';

/**
 * Chat routing — docs/games/werewolf.md "Chat rules":
 *
 * - Dead players are always graveyard-only: their chat reaches other dead
 *   players (who "see everything"), never the living, regardless of phase.
 * - Day (and post-game): living players broadcast to everyone.
 * - Night: a living wolf's chat reaches fellow wolves plus the dead; any
 *   other living player's chat is fully suppressed, with a private
 *   system line telling them nobody heard.
 *
 * `from` carries the sender's display name (the hub forwards it verbatim to
 * the chat panel); `to` stays in player ids, which is what routing keys on.
 */
export function routeChat(state: State, sender: PlayerId, text: string, now: number): GameEvent[] {
  const dead = deadIds(state);
  const from = nameOf(state, sender);

  if (!isAlive(state, sender)) {
    return [{ type: 'chat', from, kind: 'player', text, to: dead, ts: now }];
  }

  if (state.phase === 'night') {
    if (roleOf(state, sender) === 'wolf') {
      const wolves = livingWolves(state);
      return [{ type: 'chat', from, kind: 'player', text, to: [...wolves, ...dead], ts: now }];
    }
    return [{ type: 'chat', from: NARRATOR, kind: 'system', text: SLEEP_TALK, to: [sender], ts: now }];
  }

  // Day, or after the game has ended: living players broadcast to all.
  return [{ type: 'chat', from, kind: 'player', text, ts: now }];
}
