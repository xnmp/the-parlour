import { IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';
import { applyClue, applyEndGuessing, applyGuess } from './rules.js';
import { createInitialState } from './setup.js';
import type { Action, State, View } from './types.js';
import { buildView, computeStatus } from './view.js';

export type { Action, State, View } from './types.js';

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'codenames',
    name: 'Codenames',
    tagline: "Two spymasters, 25 words, one assassin.",
    minPlayers: 4,
    maxPlayers: 10,
    supportsSpectators: true,
  },
  init(players: GamePlayer[], ctx: EngineCtx): State {
    return createInitialState(players, ctx);
  },
  applyAction(state: State, player: PlayerId, action: Action, _ctx: EngineCtx) {
    switch (action.type) {
      case 'clue':
        return applyClue(state, player, action);
      case 'guess':
        return applyGuess(state, player, action);
      case 'endGuessing':
        return applyEndGuessing(state, player);
      default: {
        const unexpected: never = action;
        throw new IllegalActionError(
          `unknown action type: ${(unexpected as { type: string }).type}`,
        );
      }
    }
  },
  view(state: State, viewer: PlayerId | null): View {
    return buildView(state, viewer);
  },
  status(state: State): GameStatus {
    return computeStatus(state);
  },
};
