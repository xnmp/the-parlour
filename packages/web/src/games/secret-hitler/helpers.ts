/**
 * Pure presentation helpers — no rendering, no state. Kept separate from the
 * components so the phase/power/role vocabulary lives in one place.
 */
import type {
  Ballot,
  Phase,
  PowerType,
  PublicPlayer,
  Role,
  View,
} from '@parlour/games/secret-hitler/engine.js';
import type { SoundName } from '../../lib/sound';

/** In-voice label for the phase badge. */
export const PHASE_LABEL: Record<Phase, string> = {
  nomination: 'Nomination',
  election: 'Election',
  'legislative-president': 'Legislative Session — President',
  'legislative-chancellor': 'Legislative Session — Chancellor',
  'veto-pending': 'Veto Proposed',
  power: 'Executive Action',
  ended: 'Game Over',
};

export const ROLE_LABEL: Record<Role, string> = {
  liberal: 'Liberal',
  fascist: 'Fascist',
  hitler: 'Hitler',
};

export const POWER_LABEL: Record<PowerType, string> = {
  peek: 'Policy Peek',
  investigate: 'Investigate Loyalty',
  'special-election': 'Special Election',
  execute: 'Execution',
};

/**
 * Executive power granted by each fascist-track slot (0-indexed), by player
 * count. Mirrors the official table in docs/games/secret-hitler.md — this is
 * a presentation-only duplicate (the engine keeps its copy private) used
 * solely to annotate the fascist track with the right icon ahead of time.
 */
const POWER_TABLE: Record<'5-6' | '7-8' | '9-10', (PowerType | null)[]> = {
  '5-6': [null, null, 'peek', 'execute', 'execute'],
  '7-8': [null, 'investigate', 'special-election', 'execute', 'execute'],
  '9-10': ['investigate', 'investigate', 'special-election', 'execute', 'execute'],
};

function bucketFor(playerCount: number): '5-6' | '7-8' | '9-10' {
  if (playerCount <= 6) return '5-6';
  if (playerCount <= 8) return '7-8';
  return '9-10';
}

/** The power icon that belongs on fascist-track slot `slotIndex` (0-based). */
export function fascistSlotPower(slotIndex: number, playerCount: number): PowerType | null {
  return POWER_TABLE[bucketFor(playerCount)][slotIndex] ?? null;
}

export function nameOf(players: PublicPlayer[], id: string): string {
  return players.find((p) => p.id === id)?.name ?? id;
}

/** Living players eligible to be nominated for Chancellor by `candidate`. */
export function eligibleNominees(
  players: PublicPlayer[],
  candidate: string,
  termLimited: string[],
): PublicPlayer[] {
  return players.filter((p) => p.alive && p.id !== candidate && !termLimited.includes(p.id));
}

/** Living players a president may target with a power (self excluded). */
export function eligibleTargets(
  players: PublicPlayer[],
  actor: string,
  exclude: string[] = [],
): PublicPlayer[] {
  return players.filter((p) => p.alive && p.id !== actor && !exclude.includes(p.id));
}

/**
 * Maps a `View` transition to the sounds it should cue. Pure — diffs two
 * redacted views field-by-field, no rendering. Game end is deliberately
 * excluded: the shell already plays a fanfare on `gameEnded`, and stacking a
 * second cue on the same beat would violate the "one sound per moment" bar
 * (see sound.ts's 80ms debounce).
 *
 * Ordered by narrative weight, most consequential first, then capped to the
 * top two so a single action never stacks three cues (e.g. a failed
 * election both reveals ballots and clunks the tracker forward — two beats,
 * two sounds; that's fine). `prev === undefined` (the very first render) is
 * always silent — there's nothing to have changed *from*.
 */
/**
 * A stable, order-independent signature of a ballot set. The engine rebuilds
 * `lastBallots` (a fresh array of fresh objects) on EVERY `view()` call, so a
 * reference/identity comparison would report "changed" on every broadcast and
 * fire the flip cue constantly. Comparing content instead means the cue fires
 * only when the votes themselves change — i.e. a genuinely new election.
 */
export function ballotSignature(ballots: Ballot[] | null): string {
  if (!ballots) return '';
  return [...ballots]
    .map((b) => `${b.voter}:${b.ja ? 1 : 0}`)
    .sort()
    .join('|');
}

export function soundsForViewChange(prev: View | undefined, next: View): SoundName[] {
  if (!prev) return [];

  const sounds: SoundName[] = [];

  // A living player just went dead — an execution.
  const executed = next.players.some((p) => {
    const before = prev.players.find((pp) => pp.id === p.id);
    return before?.alive === true && p.alive === false;
  });
  if (executed) sounds.push('womp');

  // Exactly one of these can fire per turn (one policy enacted at a time).
  if (next.enacted.fascist > prev.enacted.fascist) sounds.push('dread');
  else if (next.enacted.liberal > prev.enacted.liberal) sounds.push('chime');

  // Ballots revealed together — the simultaneous ja/nein flip. Compare by
  // CONTENT, not reference: the engine hands us a new array identity every
  // render, so `!==` would fire on every update once an election has happened.
  const nextSig = ballotSignature(next.lastBallots);
  if (next.lastBallots && nextSig !== ballotSignature(prev.lastBallots)) sounds.push('flip');

  // The brass marker clunks forward only on a failed election (an increase);
  // resets to 0 on a successful one are silent — no backward clunk.
  if (next.electionTracker > prev.electionTracker) sounds.push('clunk');

  // Freshly entering a presidential-power phase (investigate/peek/special
  // election/execute prompt) — a fascist enactment often lands on the same
  // transition (dread + tap), which is fine: two distinct beats, one cue each.
  const enteringPower = prev.phase !== 'power' && next.phase === 'power' && next.pendingPower !== null;
  if (enteringPower) sounds.push('tap');

  // Cap at two simultaneous cues, most narratively important first —
  // avoids ever stacking three (e.g. chaos: a policy auto-enacts *and*
  // ballots from the failing election are still settling into view).
  return sounds.slice(0, 2);
}
