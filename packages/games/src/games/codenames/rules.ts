import { IllegalActionError } from '@parlour/shared';
import type { GameEvent, PlayerId } from '@parlour/shared';
import {
  assassinLine,
  clueGivenLine,
  lastAgentLine,
  otherTeam,
  turnEndsLine,
} from './narration.js';
import type { Action, CardColor, Seat, State, Team, Turn } from './types.js';

const BOARD_SIZE = 25;
const MAX_CLUE_WORD_LENGTH = 20;
const MAX_CLUE_COUNT = 9;

/**
 * How long the finished board (winner banner, final flip, assassin reveal)
 * stays on screen before status() reports 'ended' and the shell takes over.
 * BUG FIX: without this linger, status() ended in the same server flush that
 * delivered the winning card, so the client unmounted the game (gameEnded
 * clears the view) milliseconds after — nobody ever saw the win.
 */
export const WINNER_LINGER_MS = 4000;

function systemChat(text: string): GameEvent {
  return { type: 'chat', from: '⁂', kind: 'system', text };
}

function findSeat(state: State, playerId: PlayerId): Seat | null {
  return state.seats.find((s) => s.id === playerId) ?? null;
}

function freshTurn(team: Team): Turn {
  return { team, stage: 'clue', clue: null, guessesLeft: 0 };
}

/** Unrevealed card count per team — doubles as the public score and the win check. */
export function remainingCounts(state: Pick<State, 'key' | 'revealed'>): {
  red: number;
  blue: number;
} {
  let red = 0;
  let blue = 0;
  for (let i = 0; i < state.key.length; i++) {
    if (state.revealed[i]) continue;
    const color = state.key[i];
    if (color === 'red') red++;
    else if (color === 'blue') blue++;
  }
  return { red, blue };
}

function assertActive(state: State): void {
  if (state.winner !== null) {
    throw new IllegalActionError('the game has already ended');
  }
}

export function applyClue(
  state: State,
  playerId: PlayerId,
  action: Extract<Action, { type: 'clue' }>,
): { state: State; events: GameEvent[] } {
  assertActive(state);

  const seat = findSeat(state, playerId);
  if (!seat) throw new IllegalActionError('not a seated player');
  if (state.turn.stage !== 'clue') {
    throw new IllegalActionError('not the clue-giving stage');
  }
  if (seat.team !== state.turn.team) {
    throw new IllegalActionError("it is not your team's turn");
  }
  if (seat.role !== 'spymaster') {
    throw new IllegalActionError('only the spymaster may give a clue');
  }

  const { word, count } = action;
  if (typeof word !== 'string' || word.length < 1 || word.length > MAX_CLUE_WORD_LENGTH) {
    throw new IllegalActionError(`clue word must be 1-${MAX_CLUE_WORD_LENGTH} characters`);
  }
  if (/\s/.test(word)) {
    throw new IllegalActionError('clue word must be a single token with no spaces');
  }
  if (!Number.isInteger(count) || count < 0 || count > MAX_CLUE_COUNT) {
    throw new IllegalActionError(`clue count must be an integer 0-${MAX_CLUE_COUNT}`);
  }

  const turn: Turn = {
    team: state.turn.team,
    stage: 'guess',
    clue: { word, count },
    guessesLeft: count === 0 ? 'unlimited' : count + 1,
  };

  return {
    state: { ...state, turn },
    events: [systemChat(clueGivenLine(state.turn.team, word, count))],
  };
}

export function applyGuess(
  state: State,
  playerId: PlayerId,
  action: Extract<Action, { type: 'guess' }>,
  now: number,
): { state: State; events: GameEvent[] } {
  assertActive(state);

  const seat = findSeat(state, playerId);
  if (!seat) throw new IllegalActionError('not a seated player');
  if (state.turn.stage !== 'guess') {
    throw new IllegalActionError('not the guessing stage');
  }
  if (seat.team !== state.turn.team) {
    throw new IllegalActionError("it is not your team's turn");
  }
  if (seat.role !== 'operative') {
    throw new IllegalActionError('the spymaster may not guess');
  }

  const { index } = action;
  if (!Number.isInteger(index) || index < 0 || index >= BOARD_SIZE) {
    throw new IllegalActionError('index must be an integer 0-24');
  }
  if (state.revealed[index]) {
    throw new IllegalActionError('that card is already revealed');
  }

  const revealed = [...state.revealed];
  revealed[index] = true;
  const color = state.key[index] as CardColor;
  const events: GameEvent[] = [{ type: 'reveal', index, card: color }];
  const guessingTeam = state.turn.team;

  if (color === 'assassin') {
    const winner = otherTeam(guessingTeam);
    const summary = assassinLine(guessingTeam, winner);
    events.push(systemChat(summary));
    return {
      state: { ...state, revealed, winner, summary, endedAt: now },
      events,
    };
  }

  const remaining = remainingCounts({ key: state.key, revealed });
  if (remaining.red === 0 || remaining.blue === 0) {
    const winner: Team = remaining.red === 0 ? 'red' : 'blue';
    const summary = lastAgentLine(winner);
    events.push(systemChat(summary));
    return {
      state: { ...state, revealed, winner, summary, endedAt: now },
      events,
    };
  }

  if (color === guessingTeam) {
    // Own card: keep guessing unless the count just ran out.
    if (state.turn.guessesLeft === 'unlimited') {
      return { state: { ...state, revealed }, events };
    }
    const guessesLeft = state.turn.guessesLeft - 1;
    if (guessesLeft <= 0) {
      events.push(systemChat(turnEndsLine(guessingTeam)));
      return { state: { ...state, revealed, turn: freshTurn(otherTeam(guessingTeam)) }, events };
    }
    return { state: { ...state, revealed, turn: { ...state.turn, guessesLeft } }, events };
  }

  // Bystander or the opposing team's card: turn ends immediately.
  events.push(systemChat(turnEndsLine(guessingTeam)));
  return { state: { ...state, revealed, turn: freshTurn(otherTeam(guessingTeam)) }, events };
}

export function applyEndGuessing(
  state: State,
  playerId: PlayerId,
): { state: State; events: GameEvent[] } {
  assertActive(state);

  const seat = findSeat(state, playerId);
  if (!seat) throw new IllegalActionError('not a seated player');
  if (state.turn.stage !== 'guess') {
    throw new IllegalActionError('not the guessing stage');
  }
  if (seat.team !== state.turn.team) {
    throw new IllegalActionError("it is not your team's turn");
  }
  if (seat.role !== 'operative') {
    throw new IllegalActionError('only an operative may end guessing');
  }

  const team = state.turn.team;
  return {
    state: { ...state, turn: freshTurn(otherTeam(team)) },
    events: [systemChat(turnEndsLine(team))],
  };
}

/**
 * Time-based logic: the only clock this game keeps is the post-win linger.
 * Returns null (no change) while active, mid-linger, or already finished.
 */
export function applyTick(state: State, now: number): { state: State; events: GameEvent[] } | null {
  if (state.winner === null || state.finished || state.endedAt === null) return null;
  if (now - state.endedAt < WINNER_LINGER_MS) return null;
  return { state: { ...state, finished: true }, events: [] };
}
