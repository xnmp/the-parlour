# Werewolf — engine spec (`packages/games/src/games/werewolf/`)

5–12 players. Social deduction with night/day cycle. `interceptsChat: true`,
`tickIntervalMs: 500`. All phase changes are deadline-driven (tick) with
early-advance when every awaited actor has acted.

## Roles (by player count)

- Werewolves: 5–8 players → 1... actually: 5–6 → 1 wolf; 7–9 → 2; 10–12 → 3.
- Seer: always 1. Doctor: always 1. Rest villagers. Assign with rng.

## Phases

- `night` (45s): wolves see each other and vote a victim
  (`{ type: 'nightAction', target }`); majority of living wolves, ties/no
  vote → no kill. Seer targets a player → learns team via a to-them event +
  view field (accumulated `seerFindings`). Doctor targets anyone (self ok) —
  if the doctor's target = wolves' victim, no death. Each actor acts once;
  early-advance when all living night-actors have acted.
- `dawn`: (instant transition, produces narration) reveal death (or "the
  village wakes, everyone breathes") → `day`.
- `day` (2.5 min discussion+voting combined): everyone alive may
  `{ type: 'vote', target }` (change allowed until deadline; `target: null`
  = abstain). At deadline (or when all alive have voted): plurality is
  lynched, tie → nobody. Lynched player's ROLE is revealed in narration.
- Repeat night/day until a win: wolves win when wolves ≥ non-wolves alive;
  village wins when all wolves dead. (Check after every death.)

## Chat rules (engine-routed since interceptsChat)

- Day: living players broadcast to all; dead players' chat only to other
  dead ("the graveyard mutters"). Spectator chat handled by server (bench).
- Night: wolves' chat only to wolves (+dead see it — they see everything);
  non-wolf living players' chat is suppressed with a to-them system line
  "you talk in your sleep — nobody hears".

## State

roles, alive set, phase + deadline, night actions (wolf votes, seer target,
doctor target), day votes, seerFindings (per seer), round number, narration
log (system chat events also stored in state so late/reconnecting viewers
get context via view.log), winner.

## View

- Public: phase, deadline, alive/dead (+ revealed roles of the dead), round,
  day vote tallies (who votes whom — public voting), narration log, winner
  and full role reveal at end.
- Private per viewer: your role; wolves see fellow wolves; seer sees their
  findings; dead players see ALL roles (they're bored, let them gossip).
  Spectators (viewer null) see only public info until game end.

## Events

Narration as `{ type: 'chat', from: '⁂', kind: 'system' }` (stored in log
too): night falls, death/no-death, lynch result + role, win. Seer result:
private event + persisted in their view. `{ type: 'phase', phase }`.

## Tests

Role distribution per count; wolf-majority vote → kill, doctor save, tie →
no kill; seer finding privacy (not in others' views); night chat routing
(wolf↔wolf, villager suppressed, dead see wolves); day lynch plurality +
tie; win detection both sides (incl. wolves reaching parity via lynch);
dead can't vote/act; early phase advance when all acted; deadline advance
via tick with fake now; view redaction matrix (villager/wolf/seer/dead/
spectator).
