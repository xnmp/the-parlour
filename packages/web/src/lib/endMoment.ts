import type { SoundName } from './sound';

/**
 * What the shell does when a match ends, from this viewer's seat.
 * Winners get the party; players who lost get a kind downbeat (never
 * silence — a loss unacknowledged feels like a bug); draws and
 * spectators get a neutral close-of-play chime.
 */
export interface EndMoment {
  sound: SoundName;
  confetti: boolean;
}

export function endMoment(
  winners: readonly string[],
  you: { id: string; name: string } | null,
  playerIds: readonly string[],
): EndMoment {
  const won = !!you && (winners.includes(you.id) || winners.includes(you.name));
  if (won) return { sound: 'fanfare', confetti: true };
  const played = !!you && playerIds.includes(you.id);
  if (played && winners.length > 0) return { sound: 'settle', confetti: false };
  return { sound: 'chime', confetti: false };
}
