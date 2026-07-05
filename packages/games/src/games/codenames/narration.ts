import type { Team } from './types.js';

/** Capitalized team name for chat narration and win summaries. */
export function capTeam(team: Team): string {
  return team === 'red' ? 'Red' : 'Blue';
}

export function otherTeam(team: Team): Team {
  return team === 'red' ? 'blue' : 'red';
}

export function clueGivenLine(team: Team, word: string, count: number): string {
  return `${capTeam(team)}'s spymaster: '${word} ${count}'`;
}

export function turnEndsLine(team: Team): string {
  return `${capTeam(team)}'s turn ends.`;
}

export function assassinLine(guessingTeam: Team, winner: Team): string {
  return `${capTeam(guessingTeam)} touches the assassin — ${capTeam(winner)} wins`;
}

export function lastAgentLine(winner: Team): string {
  return `${capTeam(winner)} team finds their last agent`;
}
