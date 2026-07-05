import type { EngineCtx, GamePlayer, Rng } from '@parlour/shared';
import type { CardColor, Seat, State, Team } from './types.js';
import { WORDS } from './words.js';

const BOARD_SIZE = 25;
const STARTING_TEAM_COUNT = 9;
const OTHER_TEAM_COUNT = 8;
const BYSTANDER_COUNT = 7;
const ASSASSIN_COUNT = 1;

function otherTeam(team: Team): Team {
  return team === 'red' ? 'blue' : 'red';
}

/**
 * Shuffle players and alternate-assign them to teams, starting with
 * `startingTeam` so an odd player out lands on the team that starts. The
 * first player assigned to each team becomes its spymaster.
 */
function assignSeats(players: readonly GamePlayer[], rng: Rng, startingTeam: Team): Seat[] {
  const shuffled = rng.shuffle(players);
  const second = otherTeam(startingTeam);
  const spymasterAssigned: Record<Team, boolean> = { red: false, blue: false };

  return shuffled.map((player, i): Seat => {
    const team = i % 2 === 0 ? startingTeam : second;
    const role = spymasterAssigned[team] ? 'operative' : 'spymaster';
    spymasterAssigned[team] = true;
    return { id: player.id, name: player.name, team, role };
  });
}

/**
 * Draw 25 board words and build the shuffled key: 9 cards for the starting
 * team, 8 for the other team, 7 bystanders, 1 assassin.
 */
function buildBoard(rng: Rng, startingTeam: Team): { words: string[]; key: CardColor[] } {
  const words = rng.shuffle(WORDS).slice(0, BOARD_SIZE);
  const other = otherTeam(startingTeam);

  const colors: CardColor[] = [
    ...new Array<Team>(STARTING_TEAM_COUNT).fill(startingTeam),
    ...new Array<Team>(OTHER_TEAM_COUNT).fill(other),
    ...new Array<CardColor>(BYSTANDER_COUNT).fill('bystander'),
    ...new Array<CardColor>(ASSASSIN_COUNT).fill('assassin'),
  ];
  const key = rng.shuffle(colors);

  return { words, key };
}

export function createInitialState(players: readonly GamePlayer[], ctx: EngineCtx): State {
  const startingTeam: Team = ctx.rng.pick(['red', 'blue']);
  const seats = assignSeats(players, ctx.rng, startingTeam);
  const { words, key } = buildBoard(ctx.rng, startingTeam);

  return {
    words,
    key,
    revealed: new Array(BOARD_SIZE).fill(false),
    seats,
    turn: { team: startingTeam, stage: 'clue', clue: null, guessesLeft: 0 },
    winner: null,
    summary: null,
    endedAt: null,
    finished: false,
  };
}
