/**
 * Pure presentation helpers — no rendering, no state. Kept separate from the
 * components so the phase/power/role vocabulary lives in one place.
 */
import type { Phase, PowerType, PublicPlayer, Role } from '@parlour/games/secret-hitler/engine.js';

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
