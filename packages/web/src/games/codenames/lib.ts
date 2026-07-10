/**
 * Small, pure presentation helpers shared by the Codenames components.
 * Kept free of React so they're trivial to reason about in isolation.
 */
import type { CardColor, GuessesLeft, Team, View, ViewSeat } from '@parlour/games/codenames/types.js';
import type { SoundName } from '../../lib/sound';

export const TEAM_LABEL: Record<Team, string> = { red: 'Red', blue: 'Blue' };

export const otherTeamOf = (team: Team): Team => (team === 'red' ? 'blue' : 'red');

/** Human, colorblind-safe label for a card's true color. */
export function colorLabel(color: CardColor): string {
  switch (color) {
    case 'red':
      return 'Red agent';
    case 'blue':
      return 'Blue agent';
    case 'bystander':
      return 'Bystander';
    case 'assassin':
      return 'Assassin';
  }
}

export function guessesLeftLabel(guessesLeft: GuessesLeft): string {
  if (guessesLeft === 'unlimited') return 'no guess limit';
  if (guessesLeft <= 0) return 'no guesses left';
  return guessesLeft === 1 ? '1 guess left' : `${guessesLeft} guesses left`;
}

/**
 * Stable seating order for a team's roster: by the lobby's seat number when
 * known, falling back to the order the engine reports (still deterministic).
 */
export function sortBySeat(
  seats: readonly ViewSeat[],
  players: readonly { id: string; seat: number }[],
): ViewSeat[] {
  const seatOf = new Map(players.map((p) => [p.id, p.seat]));
  return [...seats].sort((a, b) => (seatOf.get(a.id) ?? 0) - (seatOf.get(b.id) ?? 0));
}

/**
 * Maps a `View` transition to the sound it should cue for a board reveal.
 * Pure — diffs two redacted views card-by-card, no rendering. `prev ===
 * undefined` (the very first render) is always silent — there's nothing to
 * have changed *from*.
 *
 * The cue keeps the guess's MEANING for this viewer, not just its physics:
 * your team's agent → 'chime' (a good guess), the other team's → 'womp'
 * (you helped them), a bystander → 'flip' (a neutral paper-flick), and the
 * assassin → 'dread' — which replaces every other cue for the moment rather
 * than stacking on top of it. Multiple ordinary reveals in one transition
 * cue the single most consequential one (womp > chime > flip); teamless
 * spectators hear the neutral flip for agent reveals.
 */
export function soundsForViewChange(
  prev: View | undefined,
  next: View,
  yourTeam: Team | null,
): SoundName[] {
  if (!prev) return [];

  let best: SoundName | null = null;
  const rank: Partial<Record<SoundName, number>> = { flip: 1, chime: 2, womp: 3 };
  for (let i = 0; i < next.cards.length; i++) {
    const before = prev.cards[i]?.color ?? null;
    const after = next.cards[i]?.color ?? null;
    if (before !== null || after === null) continue;
    if (after === 'assassin') return ['dread'];
    const cue: SoundName =
      after === 'bystander' || !yourTeam ? 'flip' : after === yourTeam ? 'chime' : 'womp';
    if ((rank[cue] ?? 0) > (best ? (rank[best] ?? 0) : 0)) best = cue;
  }

  return best ? [best] : [];
}
