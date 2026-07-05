import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/bughouse.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'bughouse',
    name: 'Transfer Chess',
    tagline: "Two boards, captured pieces change hands. Chaos, cooperatively.",
    minPlayers: 4,
    maxPlayers: 4,
    supportsSpectators: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('bughouse: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('bughouse: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
