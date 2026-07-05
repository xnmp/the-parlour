import {
  IllegalActionError,
  type ActionResult,
  type EngineCtx,
  type GameEngine,
  type GamePlayer,
  type GameStatus,
  type PlayerId,
} from '@parlour/shared';
import { applyChat } from './chat.js';
import { resolveStroke } from './drawing.js';
import { requireDrawer } from './selectors.js';
import { applyChooseWord, startChoosing, tick as tickTurn } from './turn.js';
import type { Action, State, View } from './types.js';
import { buildView, computeStatus } from './view.js';

// See docs/games/drawasaurus.md for the full spec this implementation
// replicates (exact scoring formulas, hint schedule, chat rules, timings).

export type { Action, State, View } from './types.js';
export type { DrawOp, Fill, Point, Stroke, StrokeInput } from './drawing.js';
export type { DeltaEntry, Phase, ScoreEntry } from './types.js';

function applyStroke(
  state: State,
  sender: PlayerId,
  strokeInput: unknown,
  ctx: EngineCtx,
): ActionResult<State> {
  if (state.phase !== 'drawing') {
    throw new IllegalActionError(`drawasaurus: cannot draw during '${state.phase}'`);
  }
  const drawer = requireDrawer(state);
  if (sender !== drawer.id) {
    throw new IllegalActionError('drawasaurus: only the drawer may draw');
  }
  const ops = resolveStroke(state.ops, strokeInput);
  return {
    state: { ...state, ops },
    events: [{ type: 'stroke', stroke: strokeInput, ts: ctx.now }],
  };
}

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
  init(players: GamePlayer[], ctx: EngineCtx): State {
    const seated = [...players].sort((a, b) => a.seat - b.seat);
    const scores: Record<PlayerId, number> = {};
    for (const p of seated) scores[p.id] = 0;
    return startChoosing(seated, 1, 0, scores, ctx);
  },
  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx): ActionResult<State> {
    switch (action.type) {
      case 'chooseWord':
        return applyChooseWord(state, player, action.word, ctx);
      case 'stroke':
        return applyStroke(state, player, action.stroke, ctx);
      case 'chat':
        return applyChat(state, player, action.text, ctx);
      default: {
        const unexpected: never = action;
        throw new IllegalActionError(
          `drawasaurus: unknown action type '${(unexpected as { type: string }).type}'`,
        );
      }
    }
  },
  tick(state: State, ctx: EngineCtx): ActionResult<State> | null {
    return tickTurn(state, ctx);
  },
  view(state: State, viewer: PlayerId | null): View {
    return buildView(state, viewer);
  },
  status(state: State): GameStatus {
    return computeStatus(state);
  },
};
