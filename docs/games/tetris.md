# Tetris Royale — engine spec (`packages/games/src/games/tetris/`)

2–6 players, battle royale: clear lines to send garbage; last alive wins.
`tickIntervalMs: 100` — the server tick drives gravity; clients send inputs
as actions. This is the most real-time game in the parlour; keep the engine
lean (views are small; 10Hz broadcast is fine).

## Per-player field

- 10×20 visible board (+ hidden 2 rows above for spawns), guideline 7-bag
  randomizer (rng), SRS rotation with standard wall kicks (implement the
  JLSTZ + I kick tables), hold piece (once per drop), 5-piece next queue.
- Gravity: starts 800ms/row, after every 30s of game time speed up ×0.85,
  floor 80ms. Lock delay 500ms (reset on successful move/rotate, max 15
  resets per piece). Soft drop = gravity ×20 while held? — NO input-hold on
  server: clients send discrete actions (see below); soft drop is a discrete
  1-row nudge, clients may repeat it.
- Top-out: piece locks fully above row 0 or spawn blocked → player is OUT
  (board freezes, grayed).

## Actions (all `{ type: ... }`, only while alive)

`left`, `right`, `rotateCw`, `rotateCcw`, `softDrop` (1 row, +0 score),
`hardDrop` (instant lock), `hold`. Illegal/no-op moves (into wall) are
silently ignored (return same state — do NOT throw; input spam is normal).

## Garbage

- Line clears send garbage rows: 1→0, 2→1, 3→2, 4 (tetris)→4; perfect clear
  → +6; back-to-back tetris +1. Combos: +1 per combo step ≥2.
- Target: random living opponent (rng), re-rolled per attack.
- Incoming garbage queues (visible meter) and is applied when the victim's
  current piece LOCKS: rows rise from the bottom with one random-column hole
  (same hole per attack batch). Counter-attack: lines cleared while queue
  non-empty first cancel queued garbage 1:1.
- Elimination order tracked; placement = reverse elimination. Winner = last
  alive (game ends immediately; if simultaneous top-out somehow, earlier
  seat loses tie).

## State & View

State per player: board (array of 22 rows × 10, values = piece kind or
null), active piece {kind, x, y, rot}, hold, canHold, queue, bag state,
garbageQueue, score (lines cleared count is the score in royale mode: track
lines + KOs), alive, lastLockAt/lockDeadline, gravity accumulator.
Match: startedAt, speed level, eliminationOrder.

View for player P: P's full field (board+active+ghost y+hold+next 5) and for
each opponent: a compressed board (22×10 as strings), alive flag, incoming-
garbage meter, lines/KOs. Spectator: all fields compressed. Everyone: speed
level, time, standings. Keep view JSON < ~8KB.

## Events

`{ type: 'attack', from, to, rows }` (UI flashes the arrow),
`{ type: 'ko', player, by? }`, `{ type: 'clear', player, lines }` (sounds).

## Tests

Bag randomizer (each 7 unique, deterministic by seed); SRS kicks (T-spin
triple setup kick, I-piece kicks — test a few canonical cases); lock delay +
reset cap; gravity via tick with fake now; line clear + garbage math table
(+b2b, combo, perfect clear); garbage application (hole column consistent,
applied on lock, cancel 1:1); hold rules; top-out & elimination; win/
placement order; actions after death ignored; determinism: same seed + same
action script (with timestamps) → identical final state.
