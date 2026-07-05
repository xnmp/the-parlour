import { IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';
import { applyClue, applyEndGuessing, applyGuess, applyTick } from './rules.js';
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
    // Only used for the post-win linger (see WINNER_LINGER_MS in rules.ts);
    // gameplay itself is purely event-driven.
    tickIntervalMs: 500,
  },
  init(players: GamePlayer[], ctx: EngineCtx): State {
    return createInitialState(players, ctx);
  },
  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx) {
    switch (action.type) {
      case 'clue':
        return applyClue(state, player, action);
      case 'guess':
        return applyGuess(state, player, action, ctx.now);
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
  tick(state: State, ctx: EngineCtx) {
    return applyTick(state, ctx.now);
  },
  view(state: State, viewer: PlayerId | null): View {
    return buildView(state, viewer);
  },
  status(state: State): GameStatus {
    return computeStatus(state);
  },
};
