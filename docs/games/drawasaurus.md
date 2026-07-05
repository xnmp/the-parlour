# Drawasaurus — engine spec (`packages/games/src/games/drawasaurus/`)

2–10 players. Skribbl-style draw & guess. `interceptsChat: true`,
`tickIntervalMs: 500`.

## Flow

- 3 rounds; each round, every player draws once (drawer order = seat order).
- Turn: drawer gets 3 word choices (rng from `words.ts`, ~300 drawable nouns,
  mixed difficulty) — 15s to pick (deadline; timeout = auto-pick first).
  Then 80s drawing phase. Others guess via chat.
- Correct guess (case-insensitive, trimmed): guesser scores
  `100 + round(100 * timeLeft/80)`, drawer scores `+40` per correct guesser
  (both applied immediately); guesser marked done. All-guessed → phase ends
  early. Timeout → phase ends, reveal word.
- Between turns: 5s "reveal" interstitial (deadline), showing the word +
  scores gained, then next drawer.
- After final turn: ended; winners = highest total score (ties share).

## State

phase `'choosing' | 'drawing' | 'reveal' | 'ended'`, deadline (ms), round,
turnIndex, drawer, wordChoices (drawer-only secret), word (secret while
drawing), strokes: `Stroke[]` (see web DrawingCanvas spec: color/size/points;
'undo'/'clear' sentinels applied by engine: undo pops last real stroke, clear
empties — keep stored strokes already-resolved, do NOT store sentinels),
guessedBy set, scores, turn score deltas for reveal.

## Actions

- `{ type: 'chooseWord', index: 0|1|2 }` — drawer, phase 'choosing'.
- `{ type: 'stroke', stroke }` — drawer, phase 'drawing'. Validate: ≤ 2000
  points, ints within 960×540, size ∈ {4,10,22}, color from the 10-color
  palette (or sentinel). Event `{ type: 'stroke', stroke }` broadcast (client
  appends live; view still carries full strokes for late joiners).
- `{ type: 'chat', text }` — routed chat. If from drawer while drawing: if
  text contains the word (substring, case-insens.) suppress with event chat
  to drawer only "no spoilers from the artist"; else broadcast as chat.
  From a guesser who hasn't guessed: exact match → correct (events: success
  chat to all "{name} got it!", the word itself only to them via
  `{type:'chat', to:[them], text:'You got it: {word}', kind:'success'}`);
  wrong-but-close (Levenshtein 1–2) → normal chat broadcast PLUS a
  to-them-only nudge "so close…"; otherwise broadcast as normal chat.
  Players who already guessed: chat goes only to drawer + other correct
  guessers (no hints to the floor).
- Guessing is disabled in other phases (plain chat then).

## Tick

Advance on deadline passes: choosing→auto-pick→drawing; drawing→reveal
(word revealed event); reveal→next turn choosing (or ended). Also compute
hint mask: at 40s and 20s remaining reveal one random letter each (view
field `hint: '_ _ a _'`-style array); word length always visible.

## View

- All: phase, round/turn info, drawer, deadline, strokes, scores, guessedBy
  (names), hint mask, word ONLY during reveal/ended (or if you're drawer),
  wordChoices ONLY to the drawer while choosing (others see "{drawer} is
  choosing a word…"), `youGuessedIt` flag.

## Tests

Scripted 2-player game to completion; scoring math (fast guess > slow);
drawer word-leak suppression; close-guess nudge privacy; guessed-player chat
privacy; undo/clear application; timeout auto-advance via tick with fake now;
stroke validation; view: word hidden from guessers while drawing, choices
hidden from non-drawer; all-guessed early phase end.
