# Hanabi — engine spec (`packages/games/src/games/hanabi/`)

2–5 players, cooperative. Official base rules (researched & confirmed):
no tick, no chat interception. The defining trait: you see everyone's hand
except your own — enforce in view().

## Deck / setup

- 5 colors (red, yellow, green, blue, white); per color 3×1, 2×2, 2×3,
  2×4, 1×5 → 50 cards. Shuffle with rng.
- Hand size: 5 cards (2–3 players), 4 cards (4–5 players).
- 8 clue tokens (max 8), 3 fuse tokens. First player: rng pick; then seat
  order.

## Actions (exactly one per turn, by current player)

- `{ type: 'clue', target: PlayerId, clue: { kind: 'color', color } |
  { kind: 'rank', rank } }` — requires ≥1 clue token; target ≠ self; must
  touch ≥1 card in target's hand (empty clues are illegal — this is the
  common digital default; note in code that editions dispute it). Spends a
  token. The clue marks ALL matching cards (positive info) and implicitly
  all non-matching (negative info) — track both per card:
  `knowledge: { color: Color|null, rank: Rank|null, notColors: Color[],
  notRanks: Rank[] }`.
- `{ type: 'play', index }` — take card from your hand at index. If it's
  the next rank of its color stack → plays; playing a 5 regains a clue
  token (forfeit if at 8). Else MISPLAY: card to discard pile, lose a fuse,
  NO clue token regained. Draw replacement (if deck non-empty) to the same
  hand end.
- `{ type: 'discard', index }` — ILLEGAL at 8/8 clue tokens. Card to
  discard pile, +1 clue token, draw replacement.

## End & scoring

- 3rd fuse spent → ends immediately, **score 0** (official rule).
- All five stacks at 5 → ends immediately, score 25.
- Deck exhausted: the player who draws the last card is noted; every
  player INCLUDING them then gets exactly one more turn; then end, score =
  sum of stack tops.
- Status: winners = all seated players when score > 0, else []. Summary in
  parlour voice with official bands: 0–5 "the crowd boos", 6–10 "polite
  applause at best", 11–15 "the regulars have seen better", 16–20 "the
  audience is pleased", 21–24 "the audience is enthusiastic!", 25
  "legendary — nobody will forget this show". 3-strike: "The fuse burns
  out — the show is a disaster. Score 0."

## View

- Everyone: stacks (top per color), discard pile (full, sorted by color/
  rank), clue tokens, fuse tokens, deck count, whose turn, final-round
  indicator (turns remaining once deck is empty), log of recent moves
  (last ~30: clues given "{A} told {B}: your 2nd and 4th cards are blue",
  plays, discards, misplays), score so far, result.
- Other players' hands: full card faces + their knowledge marks (so you
  can reason about what they know).
- YOUR hand: card backs only — order, plus your knowledge marks per card
  (positive + negative). NEVER your own card identities. (JSON: your cards
  as `{ knowledge }`, others' as `{ color, rank, knowledge }`.)
- Spectators (viewer null): see all hands face-up (kibitzer view).
- Include `yourIndex`-free helpers: `you`, `currentPlayer`, `canDiscard`
  (false at 8 tokens), `legalClueTargets`.

## Events

- `{ type: 'clued', from, to, clue, touched: number[] }` (UI ripples the
  touched cards), `{ type: 'played', player, card, ok }` (ok=false is a
  misplay — UI burns a fuse), `{ type: 'fireworks', color }` when a stack
  completes (UI launches particles), narration chat events (⁂) for every
  move in the log style above.

## Tests

Deck composition (50, distribution per color); hand sizes 2p/4p; clue must
touch ≥1 (empty clue throws); clue marks positive+negative knowledge on
the right cards; color and rank clue variants; self-clue throws; clue at 0
tokens throws; discard at 8 tokens throws; play success + draw; 5-play
regains token (and forfeits at 8); misplay burns fuse without token; 3rd
fuse → ended score 0; perfect 25 immediate end; deck-exhaustion final
round counts exactly N extra turns (incl. the last drawer) then tallies;
view redaction: own hand hidden, others visible, spectator sees all,
knowledge marks correct after multiple clues; determinism by seed.
