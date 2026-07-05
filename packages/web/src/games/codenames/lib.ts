/**
 * Small, pure presentation helpers shared by the Codenames components.
 * Kept free of React so they're trivial to reason about in isolation.
 */
import type { CardColor, GuessesLeft, Team, ViewSeat } from '@parlour/games/codenames/types.js';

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
