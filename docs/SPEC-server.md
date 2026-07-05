# Server spec — @parlour/server

Single Node process. Serves the built web app over HTTP and the game protocol
over WebSocket at `/ws`. All state in memory. Port: `PORT` env, default 8090.

Protocol types: `@parlour/shared` (`ClientMessage` / `ServerMessage`).
Engines: `engines` registry from `@parlour/games`.

## Architecture (keep these seams)

- `src/main.ts` — wire-up only: http server, static files, ws upgrade.
- `src/hub.ts` — `Hub` class: owns sessions + lobbies, routes `ClientMessage`s.
  Constructor takes `(engines, opts?: { now?: () => number })` so tests can
  inject a fake clock. **No `ws` import in hub.ts** — the hub talks to a
  `Client` interface `{ send(msg: ServerMessage): void }`. This makes the
  whole server testable without sockets, and integration tests use real ws.
- `src/lobby.ts` — `Lobby` class: members, visibility, and the running match.
- `src/match.ts` — wraps one engine instance: holds state, seq counter,
  timers (tick loop via `setInterval`, cleared on end), applies actions,
  computes per-viewer views, detects `status().phase === 'ended'`.
- `src/static.ts` — tiny static file server for `packages/web/dist`
  (index.html fallback for unknown paths; correct content-types for
  html/js/css/svg/woff2/png; 404 otherwise). No Express.

## Sessions

- On `hello`: if `sessionToken` matches a live session, re-attach (update
  socket, mark connected, resend current lobbyState/gameView if in a lobby).
  Otherwise create a session: id `p_<random>`, token `crypto.randomUUID()`,
  sanitized name (trim, max 24 chars, non-empty; fallback `Guest`).
  Reply `welcome`.
- Any message before `hello` → error `bad-request`.
- On socket close: mark member disconnected (broadcast lobbyState), keep the
  session for 10 minutes (timer), then remove from lobby as if `leaveLobby`.
- `setName` allowed only outside a lobby.

## Lobbies

- `createLobby`: new lobby, creator joins seated as host. Code: generated as
  `WORD-WORD-NN` from two small curated word lists (see below) — codes are
  case-insensitive on join. `seed` (optional number) stored for the next match;
  if absent use a random seed per match.
- `joinLobby`: by code. If game `status === 'playing'`: join as spectator
  (allowed only if engine meta `supportsSpectators`), receive current
  spectator view immediately. Otherwise seated if `asSpectator` isn't set AND
  seated count < meta.maxPlayers, else unseated (watching).
- `setSeated`: toggle before start only; seating respects maxPlayers.
- `leaveLobby`: remove member. Host leaving → oldest remaining member becomes
  host. Empty lobby → delete it. If a **seated** player leaves mid-match the
  match is aborted: broadcast `gameEnded` with summary "Game abandoned — {name}
  left the table", lobby returns to `open`. (Spectators leaving are harmless.)
  Note: mid-match *disconnect* is NOT leaving — the seat is held for the 10-min
  grace period (reconnect re-attaches and resumes; expiry = leave).
- `listLobbies`: public + open-or-playing lobbies, most recent first. Also
  **push** a fresh `lobbies` message to every client that is *not* in a lobby
  whenever the public list changes.
- `startGame`: host only; seated count within [minPlayers, maxPlayers]; else
  error `cannot-start`. On start: seats assigned by join order (0-based),
  `match = new Match(engine, players, seed, now)`, status `playing`,
  broadcast `gameStarted` then initial `gameView` to each member.
- `lobbyState` is broadcast to lobby members on every membership/status change.
- `startBlocked` on LobbyDetail: human-readable reason ("Need at least 5
  seated players", "Only the host can start") or null when startable by host.

## Match hosting

- `gameAction` from a **seated** player while playing →
  `engine.applyAction(state, playerId, action, ctx)`.
  - `IllegalActionError` → send `error` code `illegal-action` to that player
    only (message = error message). Other errors: log, send generic error.
  - Success: store new state, `seq++`, send each connected member their view
    (`view(state, memberId)` for seated, `view(state, null)` for unseated
    members/spectators), dispatch `events` (respect `to`), check ended.
- Actions from spectators → error `illegal-action` ("You're watching, not
  playing") — EXCEPT chat (below).
- If meta.tickIntervalMs: `setInterval` at that rate calling `engine.tick`;
  null result → skip broadcast. Always clear interval on end/abort.
- `ctx` = `{ now: this.now(), rng }` where rng is created once per match from
  the seed and reused (its internal state advances across calls).
- Ended: broadcast `gameEnded { winners: names, summary }`, set lobby status
  `open`, keep members and store `lastResult` on the lobby detail. Members
  remain in the room to play again (host presses Start again → fresh match,
  new seed unless a fixed seed was supplied at creation).
- View equality: before sending a member's view, JSON.stringify and compare
  with the last string sent to that member; skip if identical. (Cheap and
  cuts tick-spam for games whose views only change for some members.)

## Chat

- Not in lobby → error. In lobby, game NOT active or engine doesn't intercept:
  broadcast `chat { from: name, text, ts, kind: 'player' }` to all members.
  Sanitize: trim, max 300 chars, drop empty.
- Game active AND meta.interceptsChat: route through
  `applyAction(state, playerId, { type: 'chat', text }, ctx)` — engine events
  of shape `{ type: 'chat', from, text, kind?, to? }` are converted by the
  match layer into `chat` ServerMessages (respecting `to`); all other events
  pass through as `gameEvent`. Spectator chat in intercepting games: broadcast
  only to other spectators, prefixed name "(bench) {name}".

## Lobby code word lists

Two arrays of ~40 words each, flavor: cozy-parlour nouns/adjectives
(e.g. AMBER, VELVET, WALNUT, FOX, LANTERN, CLOVER...). Collision-check against
live lobbies; retry.

## Tests (vitest, packages/server/test/)

Behavioral, through the public seams:
1. **Hub unit tests** with a fake `Client` (record sent messages) + fake clock:
   session lifecycle, lobby create/join/leave/host-handoff, visibility rules
   (private lobby absent from list but joinable by code, case-insensitive),
   start validation, seat limits, spectator join mid-game, chat routing,
   mid-match leaver aborts, disconnect grace: disconnect + reconnect within
   grace resumes seat; grace expiry aborts the match.
2. **Integration test** with real ws + a real engine (use a trivial inline
   TestEngine defined in the test — e.g. a counter game with a `win` action —
   NOT a real game): two clients hello → create → join by code → start →
   actions round-trip → gameEnded. Bind port 0 (ephemeral).

Do not test internals (no reaching into private maps): assert on messages
clients receive.
