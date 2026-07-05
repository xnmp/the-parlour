import { IllegalActionError, type ActionResult, type EngineCtx, type GameEvent, type PlayerId } from '@parlour/shared';
import { ENDED_REVEAL_MS, NIGHT_MS, emptyNight } from './types.js';
import type { State } from './types.js';
import { isAlive, livingIds, nameOf, roleOf } from './selectors.js';
import { announce } from './narration.js';
import { checkWinner } from './win.js';

/** Every living player has cast a vote (or explicit abstain) this day. */
export function isDayComplete(state: State): boolean {
  return livingIds(state).every((id) => id in state.dayVotes);
}

export function submitVote(
  state: State,
  player: PlayerId,
  target: PlayerId | null,
  ctx: EngineCtx,
): ActionResult<State> {
  if (state.phase !== 'day') throw new IllegalActionError('vote is only valid during the day phase');
  if (!isAlive(state, player)) throw new IllegalActionError('dead players cannot vote');
  if (target !== null && !isAlive(state, target)) throw new IllegalActionError('vote target must be a living player');

  const dayVotes = { ...state.dayVotes, [player]: target };
  const next = { ...state, dayVotes };
  if (!isDayComplete(next)) return { state: next };
  return resolveDay(next, ctx);
}

/** Plurality of votes cast is lynched; ties (or no votes at all) -> nobody. */
function lynchTarget(state: State): PlayerId | null {
  const tally = new Map<PlayerId, number>();
  for (const target of Object.values(state.dayVotes)) {
    if (target === null || target === undefined) continue;
    tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  let leader: PlayerId | null = null;
  let maxCount = 0;
  let leaders = 0;
  for (const [target, count] of tally) {
    if (count > maxCount) {
      maxCount = count;
      leader = target;
      leaders = 1;
    } else if (count === maxCount) {
      leaders += 1;
    }
  }
  return leaders === 1 && maxCount > 0 ? leader : null;
}

/** Forces day resolution from whatever's been voted so far — used both for
 * early-advance (everyone voted) and deadline expiry via tick. */
export function resolveDay(state: State, ctx: EngineCtx): ActionResult<State> {
  const lynched = lynchTarget(state);
  const alive = lynched !== null ? { ...state.alive, [lynched]: false } : state.alive;
  const lynchText =
    lynched !== null
      ? `${nameOf(state, lynched)} is lynched by the village. They were a ${roleOf(state, lynched)}.`
      : 'The village cannot agree. No one is lynched.';

  const events: GameEvent[] = [];
  let next: State = { ...state, alive };
  const lynchAnnounce = announce(next, ctx, lynchText);
  next = lynchAnnounce.state;
  events.push(lynchAnnounce.event);

  const winner = checkWinner(next);
  if (winner !== null) {
    // deadline now bounds the reveal window; tick finalizes when it passes.
    next = { ...next, phase: 'ended', winner, deadline: ctx.now + ENDED_REVEAL_MS };
    const winText =
      winner === 'wolves'
        ? 'The werewolves have overrun the village. Wolves win.'
        : 'Every wolf is dead. The village wins.';
    const winAnnounce = announce(next, ctx, winText);
    next = winAnnounce.state;
    events.push(winAnnounce.event, { type: 'phase', phase: 'ended' });
    return { state: next, events };
  }

  next = { ...next, phase: 'night', round: next.round + 1, deadline: ctx.now + NIGHT_MS, night: emptyNight() };
  const nightAnnounce = announce(next, ctx, 'Night falls. The village sleeps.');
  next = nightAnnounce.state;
  events.push(nightAnnounce.event, { type: 'phase', phase: 'night' });
  return { state: next, events };
}
