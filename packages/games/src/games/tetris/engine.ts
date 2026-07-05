import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/tetris.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'tetris',
    name: 'Tetris Royale',
    tagline: "Clear lines, bury rivals. Last stack standing.",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    tickIntervalMs: 100,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('tetris: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('tetris: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
