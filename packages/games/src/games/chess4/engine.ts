import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/chess4.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'chess4',
    name: '4-Player Chess',
    tagline: "Four armies, one cross-shaped board, no mercy.",
    minPlayers: 4,
    maxPlayers: 4,
    supportsSpectators: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('chess4: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('chess4: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
