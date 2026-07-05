import {
  IllegalActionError,
  type EngineCtx,
  type GameEngine,
  type GamePlayer,
  type GameStatus,
  type PlayerId,
} from '@parlour/shared';
import { NIGHT_MS, emptyNight } from './types.js';
import type { LogEntry, State, Action, View } from './types.js';
import { assignRoles } from './roles.js';
import { routeChat } from './chat.js';
import { submitNightAction, resolveNight } from './night.js';
import { submitVote, resolveDay } from './day.js';
import { buildView } from './view.js';
import { playerIds } from './selectors.js';
import { teamOf } from './win.js';

// See docs/games/werewolf.md for the full spec.

export type { State, Action, View } from './types.js';

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'werewolf',
    name: 'Werewolf',
    tagline: "The village sleeps. Something doesn't.",
    minPlayers: 5,
    maxPlayers: 12,
    supportsSpectators: true,
    tickIntervalMs: 500,
    interceptsChat: true,
  },
  init(players: GamePlayer[], ctx: EngineCtx): State {
    const ids = players.map((p) => p.id);
    const roles = assignRoles(ids, ctx.rng);
    const names: Record<PlayerId, string> = {};
    const alive: Record<PlayerId, boolean> = {};
    for (const p of players) {
      names[p.id] = p.name;
      alive[p.id] = true;
    }

    const log: LogEntry[] = [{ round: 1, text: 'Night falls. The village sleeps.', ts: ctx.now }];

    return {
      roles,
      names,
      alive,
      phase: 'night',
      round: 1,
      deadline: ctx.now + NIGHT_MS,
      night: emptyNight(),
      dayVotes: {},
      seerFindings: {},
      log,
      winner: null,
      finalized: false,
    };
  },
  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx) {
    if (!(player in state.roles)) throw new IllegalActionError(`unknown player: ${player}`);

    switch (action.type) {
      case 'chat':
        return { state, events: routeChat(state, player, action.text, ctx.now) };
      case 'nightAction':
        return submitNightAction(state, player, action.target, ctx);
      case 'vote':
        return submitVote(state, player, action.target, ctx);
      default:
        throw new IllegalActionError(`unknown action type: ${(action as Action).type}`);
    }
  },
  tick(state: State, ctx: EngineCtx) {
    if (ctx.now < state.deadline) return null;

    // The win reveal has had its ENDED_REVEAL_MS on screen; flipping
    // `finalized` makes status() report ended so the shell closes the match.
    if (state.phase === 'ended') {
      return state.finalized ? null : { state: { ...state, finalized: true } };
    }

    // A resolution always sets its successor's deadline to ctx.now + a
    // positive duration (or ends the game), so one forced resolution per
    // tick call is always enough to catch the state up.
    return state.phase === 'night' ? resolveNight(state, ctx) : resolveDay(state, ctx);
  },
  view(state: State, viewer: PlayerId | null): View {
    return buildView(state, viewer);
  },
  status(state: State): GameStatus {
    // Not finalized = the ended-phase reveal is still on screen; reporting
    // 'active' keeps the shell from tearing the match down under it.
    if (state.winner === null || !state.finalized) return { phase: 'active' };
    const winners = playerIds(state).filter((id) => {
      const role = state.roles[id];
      return role !== undefined && teamOf(role) === state.winner;
    });
    const summary = state.winner === 'wolves' ? 'The werewolves win.' : 'The village wins.';
    return { phase: 'ended', winners, summary };
  },
};
