import { IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';
import { createInitialState } from './setup.js';
import { resolveDiscardBuild, resolveTurn, validateDiscardBuild, validatePick } from './resolve.js';
import { buildView } from './view.js';
import type { Action, State, View } from './types.js';

export type {
  Action,
  HandCardView,
  LogEntry,
  MilitaryResult,
  Phase,
  Pick,
  PlayLog,
  PublicCard,
  PublicPlayer,
  ScoreBreakdown,
  Seat,
  State,
  View,
  WonderState,
  WonderStageView,
} from './types.js';

/**
 * 7 Wonders — base game, wonder side A, 3–7 players. Player-driven simultaneous
 * turns (no tick). Picks are validated at submit time and throw
 * IllegalActionError, so simultaneous resolution can never fail.
 */
export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'seven-wonders',
    name: '7 Wonders',
    tagline: 'Draft a civilization, one card at a time.',
    minPlayers: 3,
    maxPlayers: 7,
    supportsSpectators: true,
  },

  init(players: GamePlayer[], ctx: EngineCtx): State {
    return createInitialState(players, ctx);
  },

  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx) {
    const seat = state.players.findIndex((p) => p.id === player);
    if (seat < 0) throw new IllegalActionError('you are not seated in this game');

    const next: State = structuredClone(state);

    switch (action.type) {
      case 'pick': {
        next.picks[seat] = validatePick(next, seat, action);
        const allIn = next.picks.every((p) => p !== null);
        const events = allIn ? resolveTurn(next, ctx) : [];
        return { state: next, events };
      }
      case 'discardBuild': {
        validateDiscardBuild(next, seat, action.discardIndex);
        const events = resolveDiscardBuild(next, seat, action.discardIndex, ctx);
        return { state: next, events };
      }
      default: {
        const unexpected: never = action;
        throw new IllegalActionError(`unknown action type: ${(unexpected as { type: string }).type}`);
      }
    }
  },

  view(state: State, viewer: PlayerId | null): View {
    return buildView(state, viewer);
  },

  status(state: State): GameStatus {
    if (state.phase === 'ended') {
      return { phase: 'ended', winners: state.winners ?? [], summary: state.summary ?? '' };
    }
    return { phase: 'active' };
  },
};
