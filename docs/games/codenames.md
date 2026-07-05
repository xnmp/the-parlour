# Codenames — engine spec (`packages/games/src/games/codenames/`)

4–10 players, two teams. Standard Codenames rules.

## Setup (`init`)

- Shuffle seated players; alternate-assign to `red` / `blue` teams (extra
  player goes to the team that starts). First player assigned to each team is
  its **spymaster**; the rest are operatives. With 4 players: 1 spymaster +
  1 operative per team.
- Board: 25 words drawn (rng) from `words.ts` (~400 common, guessable English
  nouns — include classics: APPLE, KNIGHT, MOON, SATURN, PIANO...). Key:
  starting team 9 cards, other team 8, 7 bystanders, 1 assassin; assignment
  shuffled with rng. Starting team chosen by rng.
- State: words, key, revealed flags, teams/roles, turn
  `{ team, stage: 'clue' | 'guess', clue?: { word, count }, guessesLeft }`,
  winner.

## Actions

- `{ type: 'clue', word, count }` — current team's spymaster, stage 'clue'.
  Validate: word is a single token (no spaces), 1–20 chars; count int 0–9.
  (Honor rule about clue relating to board words is NOT enforced.)
  → stage 'guess', guessesLeft = count === 0 ? Infinity-style flag : count+1.
- `{ type: 'guess', index }` — an operative (not spymaster) of the current
  team, stage 'guess', index 0–24 not yet revealed. Reveal card:
  - own team's card → decrement guessesLeft; if team's cards all revealed →
    win; else if guessesLeft 0 → end turn.
  - bystander → end turn. Opposing card → end turn (and may win the game for
    the opponents if it was their last). Assassin → **other team wins**.
- `{ type: 'endGuessing' }` — operative of current team during 'guess'.
- End turn = other team, stage 'clue'.

## View

- Everyone: words, revealed cards with their color, teams/roles (public),
  current turn + clue + guessesLeft, winner, score (cards left per team).
- Spymasters (both, and only them) additionally get the full `key` array.
  Operatives/spectators MUST NOT receive unrevealed key info.
- Include `yourRole: 'spymaster' | 'operative' | null` and `yourTeam`.

## Events

- `{ type: 'reveal', index, card }` on each guess (client animates flip);
  `{ type: 'chat', from: '⁂', kind: 'system', text }` narration lines:
  clue given ("Red's spymaster: 'OCEAN 3'"), turn ends, assassin hit.

## Status / tests

Status ended → winners = winning team's playerIds, summary e.g. "Red team
finds their last agent" / "Blue touches the assassin — Red wins".

Tests: full scripted 4-player game to a win; assassin loss; guess limit
(count+1 then turn flips); endGuessing; illegal: spymaster guessing, clue
out of turn, guessing revealed card, wrong-stage actions; view redaction
(operative view has no key; spymaster does); count 0 = unlimited guesses;
opposing-team card revealed by your guess can win THEIR game.
