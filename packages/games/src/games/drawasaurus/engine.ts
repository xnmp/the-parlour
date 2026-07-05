import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/drawasaurus.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'drawasaurus',
    name: 'Drawasaurus',
    tagline: "Scribble fast — they can't guess what you can't draw.",
    minPlayers: 2,
    maxPlayers: 10,
    supportsSpectators: true,
    tickIntervalMs: 500,
    interceptsChat: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('drawasaurus: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('drawasaurus: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
