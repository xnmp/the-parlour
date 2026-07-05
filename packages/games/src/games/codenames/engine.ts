import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/codenames.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'codenames',
    name: 'Codenames',
    tagline: "Two spymasters, 25 words, one assassin.",
    minPlayers: 4,
    maxPlayers: 10,
    supportsSpectators: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('codenames: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('codenames: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
