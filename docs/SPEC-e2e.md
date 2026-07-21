# E2E spec — multiplayer Playwright per game

Goal: for EVERY game, real browser contexts (one per player) play through
actual gameplay to a user-visible outcome. Plus lobby mechanics (done in
e2e/lobby.spec.ts) and a chess spectator scenario.

## Ground rules

- One spec file per game: `e2e/<gameId>.spec.ts`.
- Multi-context: `browser.newContext()` per player; helper in
  `e2e/helpers.ts` (create once, share): `joinTable(page, name, gameId |
  code, opts)` — name entry, create-or-join, returns door code; plus
  `startGame(hostPage)`, `expectGameOver(page, textMatcher?)`.
- NO arbitrary waits; rely on auto-retrying expect. Timer-based games are
  scripted to hit the early-advance paths (all-acted/all-guessed/
  all-submitted) so nothing waits out a full clock.
- Discover-then-act beats seed math: hidden info is read from the page of
  the player who legitimately sees it (spymaster's key tint, werewolf role
  cards, drawer's word, SH role cards), then the script acts on it. Seeds
  stay random; scripts adapt.
- Each spec must pass twice consecutively before it counts.
- Ports: playwright.config.ts honors PW_PORT (default 8091) for parallel
  agent runs. E2E agents must NOT rebuild web dist (shared) — the
  orchestrator builds once before the wave.

## Per-game scripts (the intended fast paths)

- **chess** (2 + 1 spectator): fool's mate (f3 e5 g4 Qh4#) via square
  clicks → checkmate banner both sides. Spectator context joins by code
  mid-game, sees the board and the final banner (never interacts). Also:
  illegal-move click does nothing visible (assert no change), resign flow
  in a second short game.
- **chess4** (4): each of 3 players resigns (arm-confirm) → last-standing
  winner banner on all 4 pages. (Movement is engine-tested; e2e asserts
  the multiplayer loop + elimination UX.) Bonus: one real pawn move first.
- **bughouse** (4): board-1 white scholar's-mates board-1 black while
  board-2 players each make 1-2 legal moves (proving simultaneity); team
  win banner names the right team on all 4 pages. Verify a capture puts a
  piece in the partner's pocket testid.
- **codenames** (4): spymaster page reads its key from card data-attrs
  (add data-key attr visible only in spymaster DOM if not already
  readable); gives clue "FRIENDS <count>"; operative clicks each own-team
  word, ends turn if needed; loop turns until the win banner. Assert the
  operative page NEVER has key data in its DOM (redaction e2e-check).
- **drawasaurus** (2): per turn — drawer clicks first word choice (read
  the word from drawer DOM), guesser types it in the guess box → "+N"
  success line; 3s reveal; repeat through 3 rounds (6 turns) → podium.
  Assert a wrong guess shows publicly and the correct word never appears
  in guesser chat feed before guessing.
- **gartic** (3): all write prompts; draw phases: each draws one stroke
  (drag on canvas) + submit; describe phases: type caption; reveal: seat-0
  clicks through every step (others see steps appear), finish → ended
  state. Assert album alternation (text→drawing→text) in the reveal DOM
  and that player B's prompt was what player C drew (chain integrity as
  the user sees it).
- **werewolf** (5): read each page's role card; wolf targets a villager,
  seer inspects anyone, doctor protects someone ≠ victim (deterministic
  choice: lowest-seat non-victim) → dawn announces death; day: all vote
  the wolf (discovered role) → village wins banner + role reveal. Assert
  a villager page never shows another's role pre-death, wolf chat at
  night invisible to a villager page.
- **secret-hitler** (5): loop (max 8 rounds): candidate nominates lowest
  eligible; all vote ja; president discards toward keeping fascist,
  chancellor enacts fascist when possible (cards are visible only on
  their pages — script reads them); handle peek (ack) and execution
  (shoot the known Hitler → liberals win). Accept either win path the
  policies force; assert win screen + full role reveal on all pages.
  Assert ballots reveal simultaneously (both vote testids then reveal).
- **hanabi** (2): fastest legitimate ending — each player misplays
  (plays a card their knowledge can't justify... simply play card 0)
  until 3 fuses burn → "the show is a disaster" score-0 banner. Then a
  second quick scenario: one clue given and assert the touched-card
  ripple/knowledge chip appears on the target's page and the giver's
  token count drops.
- **tetris** (2): via the hidden a11y control strip: player A hard-drops
  in a loop (with tiny pacing) until top-out; player B idles → B's win/
  placement banner on both pages; assert B's page showed A's mini-board
  KO stamp.
- **seven-wonders** (3): all players discard-for-coins every turn (always
  legal) through 3 ages (18 picks each... 6 per age); military interludes
  render; final parchment scorecard with winner crown on all 3 pages.
  Assert hands rotate (a card seen in A's hand turn 1 appears in B's or
  C's hand turn 2 — direction per age) and pick resubmission works once.
- **karts** (2): a real race, in real time — the one sanctioned exception
  to the wall-clock budget (test.setTimeout raised; a race is a race).
  Player A picks the heavy driver, then a steering bot reads the
  `window.__kartsDebug` hook (own pose + a centerline waypoint the UI
  publishes for exactly this) and holds arrow keys through 3 laps against
  the CPU grid, firing items on a timer. Player B idles on the grid and is
  swept as DNF when the 25s human-finish grace expires → podium on both
  pages (B: DNF, A: a real time), then the shell's "takes the chequered
  flag" result.

## Robustness

- Prefer testids agents reported; getByRole/text where stable.
- Every spec asserts on at least two different players' pages (multiplayer
  sync is the point).
- Reconnect resilience is covered by lobby.spec.ts (reload) — game specs
  don't need it.
- Total wall-clock budget per spec ≤ 90s typical, 120s hard timeout.
