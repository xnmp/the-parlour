import type { PlayerId, Rng } from '@parlour/shared';
import type { Role } from './types.js';

/**
 * Werewolf count by table size (docs/games/werewolf.md "Roles" section):
 * 5-6 players -> 1 wolf; 7-9 -> 2; 10-12 -> 3.
 */
export function wolfCount(playerCount: number): number {
  if (playerCount <= 6) return 1;
  if (playerCount <= 9) return 2;
  return 3;
}

/**
 * Assigns roles for the match: `wolfCount(n)` wolves, exactly one seer,
 * exactly one doctor, the rest villagers. Uses the seeded match rng so
 * assignment is deterministic and replayable.
 */
export function assignRoles(ids: readonly PlayerId[], rng: Rng): Record<PlayerId, Role> {
  const shuffled = rng.shuffle(ids);
  const nWolves = wolfCount(shuffled.length);
  const roles: Record<PlayerId, Role> = {};
  shuffled.forEach((id, index) => {
    if (index < nWolves) roles[id] = 'wolf';
    else if (index === nWolves) roles[id] = 'seer';
    else if (index === nWolves + 1) roles[id] = 'doctor';
    else roles[id] = 'villager';
  });
  return roles;
}
