# The Parlour

*Twelve tables, open all night.*

A browser games club: pick a name at the door, set a table (public, or
private behind a door code), and play — with real people, in real time.

| | | |
|---|---|---|
| ♟ **Chess** — play or pull up a bench and watch | ♛ **4-Player Chess** — FFA on the cross-board | ⇄ **Transfer Chess** — bughouse, two boards, pockets |
| 🕵 **Codenames** — 25 words, one assassin | ✏️ **Drawasaurus** — draw & guess (real drawasaurus.org scoring) | ☎ **Gartic Phone** — telephone, but drawings |
| 🌙 **Werewolf** — night falls, someone lies | 🃏 **Secret Hitler** — full official rules | 🧱 **Tetris Royale** — garbage battle, last stack standing |
| 🎆 **Hanabi** — you see every hand but your own | 🏛 **7 Wonders** — full base-game card draft | 🏎 **Parlour Karts** — WebGL mode-7 racing, full 8-kart grid |

## Run it

```bash
bun install
bun start          # builds the web app and serves everything on :8090
```

Dev mode (hot reload): `bun run dev` — server on :8090, Vite on :5173.

## Verify it

```bash
bun run typecheck      # strict TS across all packages
bun run test           # ~820 unit tests (engines, server, web logic)
bunx playwright test   # 13 e2e specs — every game played to a real
                       # outcome by multiple browser contexts
```

## How it's built

```
packages/
  shared/   engine + wire contracts, seeded RNG      (the seams)
  games/    12 pure game engines + their unit tests  (the rules)
  server/   ws hub: sessions, lobbies, match host    (the referee)
  web/      React shell + one UI per game            (the table)
e2e/        multiplayer Playwright specs             (the proof)
```

The load-bearing decision: **every game engine is a pure function**.
`applyAction(state, player, action, ctx) → state`, with all time from
`ctx.now` and all randomness from a seeded `ctx.rng`. No sockets, no
clocks, no globals. That's why the rules have ~480 direct unit tests,
why matches are deterministic and replayable, and why the server is a
thin generic host that doesn't know a pawn from a policy card.

Hidden information is enforced at one seam: `view(state, viewer)`
redacts per viewer (the spymaster key, your own Hanabi hand, the
werewolf night chat) — and the e2e suite asserts the redaction from a
real second browser, not just in theory.

Chat is gameplay-aware: games can intercept it (Drawasaurus guesses,
Werewolf night whispers route only to the pack).

## The e2e suite is the fun part

Each spec drives real multiplayer through real browsers: four contexts
fool's-mating each other, five contexts electing a fascist government
and then shooting Hitler, two contexts burning all three Hanabi fuses.
Where info is hidden, tests *discover* it from the page of the player
who legitimately sees it, then act — no seed math, no cheating.

Art: generated with Nano Banana (Gemini) in a single riso/vintage
board-game-box style; palette is "night carnival" — plum dark, candy
accents, letterpress type, oldstyle numerals.

## Attributions

Fan-made, non-commercial implementations for playing with friends.
Codenames is by Vlaada Chvátil (CGE); Secret Hitler by Goat, Wolf &
Cabbage (CC BY-NC-SA 4.0); Hanabi and 7 Wonders by Antoine Bauza;
Tetris is a trademark of The Tetris Company; Drawasaurus and Gartic
Phone inspired the drawing games. All rights belong to their owners —
if you're a rights holder and want something changed, open an issue.
