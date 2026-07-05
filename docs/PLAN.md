# Build plan — The Parlour

Goal: browser game site, 11 games (user added hanabi + seven-wonders after
kickoff), public/private lobbies, everything working and e2e-tested in real
multiplayer (multiple browser contexts).

## Definition of done

- `npm run typecheck` clean, `npm test` green (engine unit tests + server
  hub/integration tests + web logic tests).
- `npx playwright test` green: per-game multiplayer scenario reaching a
  user-visible outcome, plus lobby mechanics (private join-by-code, chess
  spectator).
- `npm start` serves the whole thing on :8090.

## Phases

1. ✅ Contracts + specs (docs/SPEC-*.md, docs/games/*.md).
2. ✅ Wave 1 (parallel agents): server, web shell, 8 engines,
   drawasaurus research (real scoring/timers per user request).
3. Drawasaurus spec update from research → drawasaurus engine agent.
4. Integration checkpoint: typecheck + all unit tests, fix seams inline.
5. Wave 2 (parallel agents): 9 game UIs against engine View/Action types.
6. Wave 3: e2e per game + fix cycle (agents).
7. Wave 4: AAA polish (user directive) — every screen/game held to
   docs/DESIGN-BAR.md via screenshot-driven iteration; parallel polish
   agents per game; final review of actual pixels before done.
8. README, final commit.

## Key decisions

- Engines are pure reducers (state, action, ctx{now,rng}) → state; server
  is a thin authoritative host; hidden info enforced in view(viewer).
- Chat is a first-class seam: engines with meta.interceptsChat receive chat
  as actions and emit targeted chat events (drawasaurus guesses, werewolf
  night whispers).
- Timers: engines store deadlines vs ctx.now; server tick() at
  meta.tickIntervalMs. No wall clock inside engines (determinism).
- chess.js for chess + bughouse boards; chess4 and tetris fully custom.
- Identity: "The Parlour" — late-night members' club, letterpress/speakeasy,
  hand-written CSS, no UI libs. Microcopy in-voice everywhere.

## Status: SHIPPED (2026-07-06)

All phases complete. 665 unit tests, 12 e2e specs (lobby + all 11 games,
real multiplayer, two consecutive full-suite green runs against the
production build). `bun start` → :8090.
