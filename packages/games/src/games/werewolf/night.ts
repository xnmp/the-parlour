import { IllegalActionError, type ActionResult, type EngineCtx, type GameEvent, type PlayerId } from '@parlour/shared';
import { DAY_MS, ENDED_REVEAL_MS, NARRATOR, emptyNight } from './types.js';
import type { SeerFinding, State } from './types.js';
import { isAlive, livingWolves, nameOf, roleOf } from './selectors.js';
import { announce } from './narration.js';
import { checkWinner } from './win.js';

interface NightActors {
  wolves: PlayerId[];
  seer: PlayerId | undefined;
  doctor: PlayerId | undefined;
}

function livingNightActors(state: State): NightActors {
  return {
    wolves: livingWolves(state),
    seer: findLivingByRole(state, 'seer'),
    doctor: findLivingByRole(state, 'doctor'),
  };
}

function findLivingByRole(state: State, role: 'seer' | 'doctor'): PlayerId | undefined {
  return Object.keys(state.roles).find((id) => isAlive(state, id) && state.roles[id] === role);
}

/** All living night-actors (wolves, seer, doctor) have acted this round. */
export function isNightComplete(state: State): boolean {
  const { wolves, seer, doctor } = livingNightActors(state);
  const wolvesActed = wolves.every((w) => w in state.night.wolfVotes);
  const seerActed = seer === undefined || state.night.seerTarget !== undefined;
  const doctorActed = doctor === undefined || state.night.doctorTarget !== undefined;
  return wolvesActed && seerActed && doctorActed;
}

export function submitNightAction(
  state: State,
  player: PlayerId,
  target: PlayerId,
  ctx: EngineCtx,
): ActionResult<State> {
  if (state.phase !== 'night') throw new IllegalActionError('nightAction is only valid during the night phase');
  if (!isAlive(state, player)) throw new IllegalActionError('dead players cannot act');
  if (!isAlive(state, target)) throw new IllegalActionError('night action target must be a living player');

  const role = roleOf(state, player);
  if (role === 'villager') throw new IllegalActionError('villagers have no night action');

  if (role === 'wolf') {
    if (player in state.night.wolfVotes) throw new IllegalActionError('you have already voted tonight');
    const night = { ...state.night, wolfVotes: { ...state.night.wolfVotes, [player]: target } };
    return maybeResolveNight({ ...state, night }, ctx);
  }

  if (role === 'seer') {
    if (state.night.seerTarget !== undefined) throw new IllegalActionError('the seer has already looked tonight');
    const isWolf = roleOf(state, target) === 'wolf';
    const finding: SeerFinding = { round: state.round, target, isWolf };
    const night = { ...state.night, seerTarget: target };
    const seerFindings = {
      ...state.seerFindings,
      [player]: [...(state.seerFindings[player] ?? []), finding],
    };
    const event: GameEvent = {
      type: 'chat',
      from: NARRATOR,
      kind: 'system',
      text: `${nameOf(state, target)} is ${isWolf ? '' : 'not '}a werewolf.`,
      to: [player],
      ts: ctx.now,
    };
    const resolved = maybeResolveNight({ ...state, night, seerFindings }, ctx);
    return { state: resolved.state, events: [event, ...(resolved.events ?? [])] };
  }

  // doctor
  if (state.night.doctorTarget !== undefined) throw new IllegalActionError('the doctor has already acted tonight');
  const night = { ...state.night, doctorTarget: target };
  return maybeResolveNight({ ...state, night }, ctx);
}

function maybeResolveNight(state: State, ctx: EngineCtx): ActionResult<State> {
  if (!isNightComplete(state)) return { state };
  return resolveNight(state, ctx);
}

/** Tally wolf votes; a target needs a strict majority of living wolves to
 * be killed. Ties or no consensus -> no kill. */
function wolvesVictim(state: State): PlayerId | null {
  const wolves = livingWolves(state);
  const tally = new Map<PlayerId, number>();
  for (const wolf of wolves) {
    const target = state.night.wolfVotes[wolf];
    if (target === undefined) continue;
    tally.set(target, (tally.get(target) ?? 0) + 1);
  }
  for (const [target, count] of tally) {
    if (count * 2 > wolves.length) return target;
  }
  return null;
}

/** Forces night resolution from whatever's been submitted so far — used
 * both for early-advance (all actors acted) and deadline expiry via tick. */
export function resolveNight(state: State, ctx: EngineCtx): ActionResult<State> {
  const victim = wolvesVictim(state);
  const saved = victim !== null && state.night.doctorTarget === victim;
  const died = victim !== null && !saved ? victim : null;

  const alive = died !== null ? { ...state.alive, [died]: false } : state.alive;
  const deathText =
    died !== null ? `${nameOf(state, died)} was found dead.` : 'The village wakes, everyone breathes.';

  const events: GameEvent[] = [];
  let next: State = { ...state, alive, night: emptyNight() };
  const dawn = announce(next, ctx, deathText);
  next = dawn.state;
  events.push(dawn.event);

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

  next = { ...next, phase: 'day', deadline: ctx.now + DAY_MS, dayVotes: {} };
  events.push({ type: 'phase', phase: 'day' });
  return { state: next, events };
}
