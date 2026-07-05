import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/secret-hitler.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'secret-hitler',
    name: 'Secret Hitler',
    tagline: "Trust no chancellor. Especially that one.",
    minPlayers: 5,
    maxPlayers: 10,
    supportsSpectators: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('secret-hitler: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('secret-hitler: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
