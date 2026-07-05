# Drawasaurus — engine spec (`packages/games/src/games/drawasaurus/`)

2–10 players. Draw & guess, replicating the real drawasaurus.org mechanics
(live-researched 2026-07-05; values below observed from actual games).
`interceptsChat: true`, `tickIntervalMs: 500`.

## Flow (observed values)

- **3 rounds**; each round every player draws once, cycling in seat order.
- Turn: drawer is offered **3 words** (rng from words.ts, ~300 drawable
  nouns; no difficulty labels) with a **10s** pick deadline. Timeout →
  the turn is **skipped** (no scoring, narration "{name} was skipped for
  not choosing a word in time.") and play moves to the next drawer.
- Drawing phase: **90 seconds**. Others guess via chat.
- Between turns: **3s** reveal interstitial showing the word + score
  deltas, then next drawer (phase 'reveal').
- Match end: phase 'ended' shows the podium for a **6s** linger window
  (ENDED_LINGER_MS) during which `status()` still reports 'active';
  reporting ended immediately would make the shell tear the game UI down
  on the same frame the podium first renders, so it would never be seen.
  A tick after the window nulls the deadline and status flips to ended.

## Scoring (fitted to live-observed data)

- Guesser on correct guess: `10 + round(40 * timeLeft / 90)` — instant
  guess ≈ +50, buzzer-beater = +10. Ties between slow guessers are normal.
- Drawer, when the phase ends: let `ratio = correctGuessers /
  eligibleGuessers` (eligible = other players present at turn start).
  - ratio = 0 → **−5** (yes, negative; observed).
  - else → `round(47 * ratio) - 5` (fits observed 5/6 → +34; 100% → +42).
  - Skipped turn (no word chosen) → no drawer score line at all.
- Scores can go negative. Winners = highest total (ties share).

## Hints

- Word length shown as underscores immediately (spaces preserved for
  multi-word entries like POST OFFICE — space shown as a gap, not a blank).
- One letter revealed at a **random unrevealed position** when 45s remain;
  a second letter at 18s remaining ONLY for words of 8+ letters. (Live
  observation confirmed ≥1 random-position reveal mid-round; schedule is
  our best fit.)

## Chat (engine-routed)

- Drawer while drawing: any message containing the word (case-insens.
  substring) is suppressed with a to-drawer-only system line ("no spoilers
  from the artist"); other drawer chat broadcasts normally.
- Guesser (hasn't guessed yet): exact match (case-insensitive, trimmed) →
  correct. The guessed word is NEVER broadcast: everyone gets a system/
  success line "{name} guessed the word! (+N)"; the guesser alone gets a
  private success line "You got it: {word} (+N)". No close-guess feedback
  (the real site has none).
- Player who already guessed (and everyone during non-drawing phases):
  chat broadcasts to all — one shared stream, as on the real site — EXCEPT
  a message containing the current word from a correct guesser while the
  round is live, which is suppressed with a private "shh — some are still
  guessing" (minimal anti-leak deviation, documented here).
- All-guessed → phase ends early.

## Drawing

- `{ type: 'stroke', stroke }` — drawer, phase 'drawing'. Stroke shape per
  the shared DrawingCanvas spec: `{ color, size, points }` plus sentinel
  kinds 'undo' | 'clear' | 'fill' (fill = `{ color, points: [[x,y]] }`).
  Engine resolves undo (pop last real op) and clear (empty) before
  storing; fill ops are stored in sequence like strokes. Validate: ≤2000
  points, ints in 960×540, size ∈ {4,10,22}, color from the 12-swatch
  palette (10 colors + black/white; eraser is client-side = paper color).
  Event `{ type: 'stroke', stroke }` broadcast for live drawing; the view
  keeps the full resolved op list for late joiners.

## State / View / Events

State: phase `'choosing'|'drawing'|'reveal'|'ended'`, deadline, round,
turn order + index, drawer, wordChoices (secret to drawer), word (secret
while drawing), ops, guessedBy + their awarded points, scores, revealed
hint indices, turn deltas.

View: phase, round, drawer, deadline, ops, scores (sorted), guessedBy
names, hint mask (revealed letters in place, underscores otherwise, spaces
as spaces), youGuessedIt, your points this turn; word visible only to
drawer or during reveal/ended; wordChoices only to drawer while choosing.

Events: strokes (above); chat/system lines per the chat rules; `{ type:
'guessed', player, points }` for UI flourish; phase-change events.

## Tests

Scripted 2-player game to completion; scoring: instant ≈50, floor 10, the
formula's monotonic decay, drawer −5 on zero and +34 on 5-of-6 (construct
a 7-player table), skipped turn = no drawer delta; word-leak suppression
(drawer + post-guess leak); one shared chat stream otherwise; hidden
correct guesses (word never in broadcast text); hint schedule incl. 8+
letter second reveal and multi-word spacing; undo/clear/fill op handling;
choose-timeout skips turn via tick + fake now; all-guessed early end;
view redaction (choices/word); 10s choose + 90s draw deadlines.
