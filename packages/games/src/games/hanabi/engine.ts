import { IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';
import { applyClue, applyDiscard, applyFinish, applyPlay } from './rules.js';
import { createInitialState } from './setup.js';
import type { Action, State, View } from './types.js';
import { buildView, computeStatus } from './view.js';

export type {
  Action,
  Card,
  Clue,
  Color,
  EndReason,
  HandCard,
  HandView,
  Knowledge,
  OtherViewCard,
  OwnViewCard,
  Rank,
  State,
  View,
  ViewCard,
} from './types.js';

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'hanabi',
    name: 'Hanabi',
    tagline: "Fireworks built blind — you can see every hand but your own.",
    minPlayers: 2,
    maxPlayers: 5,
    supportsSpectators: true,
  },
  init(players: GamePlayer[], ctx: EngineCtx): State {
    return createInitialState(players, ctx);
  },
  applyAction(state: State, player: PlayerId, action: Action, _ctx: EngineCtx) {
    switch (action.type) {
      case 'clue':
        return applyClue(state, player, action);
      case 'play':
        return applyPlay(state, player, action);
      case 'discard':
        return applyDiscard(state, player, action);
      case 'finish':
        return applyFinish(state, player);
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
