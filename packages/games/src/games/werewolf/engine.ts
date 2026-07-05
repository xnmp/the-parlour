import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// STUB — implementation pending. See docs/games/werewolf.md for the spec.

export interface State { stub: true }
export type Action = { type: string };
export interface View { stub: true }

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'werewolf',
    name: 'Werewolf',
    tagline: "The village sleeps. Something doesn't.",
    minPlayers: 5,
    maxPlayers: 12,
    supportsSpectators: true,
    tickIntervalMs: 500,
    interceptsChat: true,
  },
  init(_players: GamePlayer[], _ctx: EngineCtx): State {
    throw new Error('werewolf: not implemented');
  },
  applyAction(_state: State, _player: PlayerId, _action: Action, _ctx: EngineCtx) {
    throw new Error('werewolf: not implemented');
  },
  view(_state: State, _viewer: PlayerId | null): View {
    return { stub: true };
  },
  status(_state: State): GameStatus {
    return { phase: 'active' };
  },
};
