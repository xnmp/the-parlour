# Gartic Phone — engine spec (`packages/games/src/games/gartic/`)

2–10 players. Telephone with drawings. `tickIntervalMs: 500`.

## Flow

- **Round 0 (write)**: every player writes a starting prompt (max 100 chars),
  60s deadline. Timeout → auto-fill from a small list of spicy defaults
  ("a duel at dawn", "regret", "three raccoons in a trenchcoat", ...).
- Then `N-1` passing rounds (N = player count): albums rotate one seat right
  each round (album owned by seat s is worked on by seat `(s + round) % N`).
  Odd rounds are **draw** (you see the previous text, you draw it, 120s);
  even rounds are **describe** (you see the previous drawing, you caption it,
  60s). Timeout: empty drawing → submit as-is (blank canvas is a valid,
  hilarious artifact); empty caption → "(speechless)".
- A player who submits early waits; round advances when all submitted or
  deadline passes (tick).
- **Reveal**: albums shown one at a time, host advances steps with
  `{ type: 'revealNext' }` (each step shows the next chain item of the
  current album; then next album). After last step, `{ type: 'finish' }`
  (host) → **ended (album browse)**: a still-active epilogue where everyone
  can browse the full albums. The match actually closes — and only then does
  `status()` report ended — when seat 0 sends `finish` again, or after a 60s
  browse deadline (tick). (Bug fix: `status()` used to report ended the
  instant `finish` landed, so the hub tore the match down before the
  browsable ended view ever reached players.) Everyone wins ("winners" =
  all players; summary "The telephone is broken beyond repair").

## State

phase `'write' | 'draw' | 'describe' | 'reveal' | 'ended'`, round, deadline,
albums: per seat, chain of items `{ kind: 'text' | 'drawing', text?,
strokes?, author }`, submissions this round (who's done), reveal cursor
{ album, step }.

## Actions

- `{ type: 'submitText', text }` (write/describe phases; once per round;
  sanitize/trim; 1–100 chars).
- `{ type: 'submitDrawing', strokes }` (draw phase; validate strokes like
  drawasaurus: ≤ 300 strokes, points int in 960×540; resolve undo/clear
  sentinels before storing).
- `{ type: 'revealNext' }`, `{ type: 'finish' }` — host = seat 0 (engine
  doesn't know lobby host; use seat 0 and put "seat 0 drives the reveal"
  in view so the UI can label them "the projectionist").

## View

- write/draw/describe: phase, round, deadline, your assignment (the previous
  chain item you must respond to — ONLY yours; other albums' content hidden),
  submitted flags (names of those done, for the "waiting on…" strip),
  yourSubmitted.
- reveal: full content of albums **up to the cursor only** (don't spoil
  future steps), cursor, who drives.
- ended: everything.

## Events

`{ type: 'phase', phase, round }` (client chimes); reveal step changes.

## Tests

3-player full game: rotation correctness (album s at round r is handled by
seat (s+r)%N — verify each album alternates text/drawing/text and authors are
correct), early-advance when all submit, timeout auto-fill via tick + fake
now, double-submit rejected, non-seat-0 revealNext rejected, view hides
other albums mid-game and hides future reveal steps, 2-player edge case
(write→draw→reveal), empty caption placeholder.
