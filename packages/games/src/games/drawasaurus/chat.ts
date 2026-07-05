import {
  IllegalActionError,
  type ActionResult,
  type EngineCtx,
  type GameEvent,
  type GamePlayer,
  type PlayerId,
} from '@parlour/shared';
import { NARRATOR, eligibleGuesserCount, requireDrawer, requirePlayer } from './selectors.js';
import { guesserPoints } from './scoring.js';
import type { State } from './types.js';
import { endDrawingPhase } from './turn.js';

const MAX_CHAT_LENGTH = 300;

/**
 * Chat routing — docs/games/drawasaurus.md "Chat (engine-routed)". Only
 * the 'drawing' phase has any word-secrecy rules; every other phase is one
 * shared broadcast stream, same as the real site. Out-of-phase chat is
 * never an error — it's just plain chat.
 */
export function applyChat(
  state: State,
  sender: PlayerId,
  rawText: unknown,
  ctx: EngineCtx,
): ActionResult<State> {
  const player = requirePlayer(state, sender);
  if (typeof rawText !== 'string') {
    throw new IllegalActionError('drawasaurus: chat text must be a string');
  }
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    throw new IllegalActionError('drawasaurus: chat text must not be empty');
  }
  if (trimmed.length > MAX_CHAT_LENGTH) {
    throw new IllegalActionError(`drawasaurus: chat text exceeds ${MAX_CHAT_LENGTH} characters`);
  }

  if (state.phase !== 'drawing') {
    return broadcastChat(state, sender, rawText, ctx);
  }

  const word = state.word;
  if (word === null) throw new Error('drawasaurus: drawing phase without a chosen word');
  const containsWord = trimmed.toLowerCase().includes(word.toLowerCase());

  const drawer = requireDrawer(state);
  if (sender === drawer.id) {
    return containsWord
      ? privateSystemLine(state, sender, 'no spoilers from the artist', ctx)
      : broadcastChat(state, sender, rawText, ctx);
  }

  const alreadyGuessed = sender in state.guessedBy;
  if (!alreadyGuessed) {
    const isCorrect = trimmed.toLowerCase() === word.toLowerCase();
    return isCorrect
      ? applyCorrectGuess(state, player, word, ctx)
      : broadcastChat(state, sender, rawText, ctx);
  }

  return containsWord
    ? privateSystemLine(state, sender, 'shh — some are still guessing', ctx)
    : broadcastChat(state, sender, rawText, ctx);
}

function broadcastChat(
  state: State,
  sender: PlayerId,
  text: string,
  ctx: EngineCtx,
): ActionResult<State> {
  // `from` must be the sender's display name, not their opaque PlayerId —
  // the wire layer never translates it (hub.ts's dispatchEvents passes
  // `from` through verbatim), and the guess feed renders it as-is.
  const name = requirePlayer(state, sender).name;
  return {
    state,
    events: [{ type: 'chat', from: name, kind: 'player', text, ts: ctx.now }],
  };
}

function privateSystemLine(
  state: State,
  to: PlayerId,
  text: string,
  ctx: EngineCtx,
): ActionResult<State> {
  return {
    state,
    events: [{ type: 'chat', from: NARRATOR, kind: 'system', text, to: [to], ts: ctx.now }],
  };
}

/**
 * Awards points, records the guess, and announces it — the word itself is
 * NEVER broadcast; only the guesser's own private line names it.
 */
function applyCorrectGuess(
  state: State,
  guesser: GamePlayer,
  word: string,
  ctx: EngineCtx,
): ActionResult<State> {
  const timeLeftMs = Math.max(0, (state.deadline ?? ctx.now) - ctx.now);
  const points = guesserPoints(timeLeftMs);

  const guessedBy = { ...state.guessedBy, [guesser.id]: points };
  const scores = {
    ...state.scores,
    [guesser.id]: (state.scores[guesser.id] ?? 0) + points,
  };
  const withGuess: State = { ...state, guessedBy, scores };

  const events: GameEvent[] = [
    { type: 'guessed', player: guesser.id, points, ts: ctx.now },
    {
      type: 'chat',
      from: NARRATOR,
      kind: 'system',
      text: `${guesser.name} guessed the word! (+${points})`,
      ts: ctx.now,
    },
    {
      type: 'chat',
      from: NARRATOR,
      kind: 'system',
      text: `You got it: ${word} (+${points})`,
      to: [guesser.id],
      ts: ctx.now,
    },
  ];

  const eligible = eligibleGuesserCount(state);
  if (Object.keys(guessedBy).length >= eligible) {
    const ended = endDrawingPhase(withGuess, ctx);
    return { state: ended.state, events: [...events, ...(ended.events ?? [])] };
  }
  return { state: withGuess, events };
}
