import {
  IllegalActionError,
  type ActionResult,
  type EngineCtx,
  type GameEvent,
  type GamePlayer,
  type PlayerId,
} from '@parlour/shared';
import { CHOOSE_MS, DRAW_MS, ENDED_LINGER_MS, REVEAL_MS, TOTAL_ROUNDS } from './constants.js';
import { nextHintIndices } from './hints.js';
import { drawerPoints } from './scoring.js';
import { NARRATOR, eligibleGuesserCount, requireDrawer } from './selectors.js';
import type { State } from './types.js';
import { pickWordChoices } from './words.js';

/** Turn lifecycle: word-pick -> drawing -> reveal -> next turn (or match end). */

/** Starts a fresh 'choosing' phase for `drawerIndex` in `round`, offering new word choices. */
export function startChoosing(
  players: readonly GamePlayer[],
  round: number,
  drawerIndex: number,
  scores: Readonly<Record<PlayerId, number>>,
  ctx: EngineCtx,
): State {
  return {
    phase: 'choosing',
    players,
    round,
    drawerIndex,
    deadline: ctx.now + CHOOSE_MS,
    wordChoices: pickWordChoices(ctx.rng),
    word: null,
    ops: [],
    guessedBy: {},
    hintIndices: [],
    scores,
    turnDeltas: null,
  };
}

/** Whether `drawerIndex`/`round` is the very last turn of the match. */
function isLastTurn(round: number, drawerIndex: number, playerCount: number): boolean {
  return round === TOTAL_ROUNDS && drawerIndex === playerCount - 1;
}

/**
 * Ends the match, or starts the next drawer's 'choosing' phase — used both
 * after a reveal interstitial times out and after a choose-word timeout
 * skips a turn. `precedingEvents` (narration, phase-end notices) are
 * prepended to the transition's own phase-change event.
 */
function endMatchOrAdvance(
  state: State,
  ctx: EngineCtx,
  precedingEvents: readonly GameEvent[],
): ActionResult<State> {
  if (isLastTurn(state.round, state.drawerIndex, state.players.length)) {
    // Keep a deadline while 'ended': the podium linger window. `status()`
    // stays 'active' until it elapses (see view.ts's computeStatus), so
    // the shell doesn't tear the game UI down before anyone sees the
    // final tally. tick() nulls the deadline once the window passes.
    const ended: State = {
      ...state,
      phase: 'ended',
      deadline: ctx.now + ENDED_LINGER_MS,
      wordChoices: null,
    };
    return { state: ended, events: [...precedingEvents, { type: 'phase', phase: 'ended' }] };
  }

  const wrap = state.drawerIndex === state.players.length - 1;
  const nextRound = wrap ? state.round + 1 : state.round;
  const nextDrawerIndex = wrap ? 0 : state.drawerIndex + 1;
  const next = startChoosing(state.players, nextRound, nextDrawerIndex, state.scores, ctx);
  const drawer = requireDrawer(next);
  return {
    state: next,
    events: [
      ...precedingEvents,
      { type: 'phase', phase: 'choosing', round: nextRound, drawer: drawer.id },
    ],
  };
}

/** The drawer picks one of the offered words, starting the drawing phase. */
export function applyChooseWord(
  state: State,
  playerId: PlayerId,
  rawWord: unknown,
  ctx: EngineCtx,
): ActionResult<State> {
  if (state.phase !== 'choosing') {
    throw new IllegalActionError(`drawasaurus: cannot choose a word during '${state.phase}'`);
  }
  const drawer = requireDrawer(state);
  if (playerId !== drawer.id) {
    throw new IllegalActionError('drawasaurus: only the drawer chooses the word');
  }
  if (typeof rawWord !== 'string' || !(state.wordChoices ?? []).includes(rawWord)) {
    throw new IllegalActionError('drawasaurus: word must be one of the offered choices');
  }

  const next: State = {
    ...state,
    phase: 'drawing',
    word: rawWord,
    wordChoices: null,
    deadline: ctx.now + DRAW_MS,
  };
  return {
    state: next,
    events: [{ type: 'phase', phase: 'drawing', round: state.round, drawer: drawer.id }],
  };
}

/**
 * Ends the drawing phase (deadline reached, or every eligible guesser has
 * guessed): scores the drawer, records this turn's full deltas, and moves
 * to the 3s 'reveal' interstitial.
 */
export function endDrawingPhase(state: State, ctx: EngineCtx): ActionResult<State> {
  const drawer = requireDrawer(state);
  const eligible = eligibleGuesserCount(state);
  const correct = Object.keys(state.guessedBy).length;
  const delta = drawerPoints(correct, eligible);

  const turnDeltas: Record<PlayerId, number> = { ...state.guessedBy, [drawer.id]: delta };
  const scores: Record<PlayerId, number> = {
    ...state.scores,
    [drawer.id]: (state.scores[drawer.id] ?? 0) + delta,
  };

  const next: State = {
    ...state,
    phase: 'reveal',
    deadline: ctx.now + REVEAL_MS,
    turnDeltas,
    scores,
  };
  return {
    state: next,
    events: [{ type: 'phase', phase: 'reveal', round: state.round, drawer: drawer.id }],
  };
}

/** Turn skipped: the drawer didn't pick a word in time. No scoring at all. */
function skipTurn(state: State, ctx: EngineCtx): ActionResult<State> {
  const drawer = requireDrawer(state);
  const narration: GameEvent = {
    type: 'chat',
    from: NARRATOR,
    kind: 'system',
    text: `${drawer.name} was skipped for not choosing a word in time.`,
    ts: ctx.now,
  };
  return endMatchOrAdvance(state, ctx, [narration]);
}

/** Advances time-based logic: choose-timeout skip, hint reveals, draw-timeout, reveal-timeout, podium linger. */
export function tick(state: State, ctx: EngineCtx): ActionResult<State> | null {
  if (state.phase === 'ended') {
    // Podium linger: once the window elapses, null the deadline — the cue
    // for computeStatus to finally report the match over.
    if (state.deadline === null || ctx.now < state.deadline) return null;
    return { state: { ...state, deadline: null } };
  }

  if (state.phase === 'choosing') {
    if (state.deadline === null || ctx.now < state.deadline) return null;
    return skipTurn(state, ctx);
  }

  if (state.phase === 'drawing') {
    if (state.deadline === null) return null;
    if (ctx.now >= state.deadline) return endDrawingPhase(state, ctx);

    const word = state.word;
    if (word === null) return null;
    const remaining = state.deadline - ctx.now;
    const hintIndices = nextHintIndices(word, state.hintIndices, remaining, ctx.rng);
    if (hintIndices === state.hintIndices) return null;
    return { state: { ...state, hintIndices } };
  }

  // 'reveal'
  if (state.deadline === null || ctx.now < state.deadline) return null;
  return endMatchOrAdvance(state, ctx, []);
}
