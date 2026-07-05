import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/hanabi.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'hanabi',
    name: 'Hanabi',
    tagline: "Fireworks built blind — you can see every hand but your own.",
    minPlayers: 2,
    maxPlayers: 5,
    supportsSpectators: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('hanabi: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('hanabi: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
