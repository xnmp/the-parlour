# Web shell spec — @parlour/web

React 19 + Vite + hand-written CSS (NO Tailwind, NO component libraries).
TypeScript strict. Imports types from `@parlour/shared`.

## The identity: "The Parlour"

A late-night members' club for games. Everything speaks in that voice.
The aesthetic is *crafted, warm, slightly mischievous* — think letterpress
poster meets cozy speakeasy, NOT a SaaS landing page.

- **Palette** (CSS custom properties in `src/theme.css`):
  - `--ink: #16130f` (warm near-black, page bg)
  - `--ink-2: #211c15` (raised surfaces), `--ink-3: #2d2619` (borders/wells)
  - `--paper: #f2e8d5` (primary text), `--paper-dim: #b3a488` (secondary text)
  - `--brass: #d9a441` (primary accent: buttons, focus rings)
  - `--coral: #e2634f` (danger/opposing team), `--teal: #3e8f83` (success/ally)
  - `--felt: #2c5545` (game table surfaces)
- **Type**: headings `Georgia, 'Iowan Old Style', serif` with tight tracking
  and `font-variant-numeric: oldstyle-nums`; UI/body a humanist sans stack;
  code/scores `ui-monospace`. Big display sizes on the landing page (clamp).
- **Texture**: a subtle repeating SVG noise/dot pattern on the page bg via a
  data-URI `background-image`, opacity ≲ 4%. Card corners slightly uneven:
  use `border-radius: 14px 16px 15px 17px`-style asymmetry. Buttons get a
  1px inner highlight + pressed transform. Focus states: 2px brass outline.
- **Motion**: small and springy — cards lift 2px on hover, dice button spins,
  view transitions fade 120ms. Respect `prefers-reduced-motion`.
- **Microcopy** (this matters — no "Welcome to GameHub!"):
  - Landing title: "The Parlour", subtitle "eleven tables, open all night."
  - Name field label: "What do we call you?" — Enter button: "Step inside"
  - Dice button rerolls a generated name (see below).
  - Lobby list header: "Tonight's tables". Empty state: "The parlour is
    quiet. Set a table and they will come."
  - Create button: "Set a new table". Join-by-code: "Have a door code?"
  - In-lobby: seated list header "At the table", watchers "On the bench",
    start button "Deal us in", share hint "Door code: {CODE} — friends can
    join with it."
  - Errors are polite but in-voice: "That door code opens nothing."
- **Name generator**: `adjective + noun` pairs with parlour flavor
  ("Velvet Badger", "Improbable Duchess", "Midnight Kettle") — two ~40-word
  lists in `src/lib/names.ts`.
- **Avatars**: deterministic "coaster" SVG per name — hash name → pick 1 of 6
  geometric motifs (ring/diamond/scallop/star/moon/key) + accent color;
  `src/components/Coaster.tsx`. Used in member lists and chat.
- **Game icons**: hand-drawn-feel inline SVGs, one per game, stroke style
  (2px, `--paper` stroke, tiny imperfections — rotate sub-elements 1–3°),
  in `src/components/GameIcon.tsx` keyed by GameId.
- **Sound**: `src/lib/sound.ts` — WebAudio-synthesized clicks/dings (no
  assets): `tap` (join), `chime` (game start), `womp` (error), `fanfare`
  (win). Master toggle in header, default ON, persisted in localStorage.
  All no-ops if AudioContext unavailable.
- **Confetti**: `src/lib/confetti.ts` — canvas overlay, ~80 paper rectangles
  in palette colors, gravity + flutter, auto-cleanup. Fired on `gameEnded`
  when you're among the winners.

## Connection layer (`src/net/connection.ts`)

- WebSocket to `${location.origin.replace(/^http/,'ws')}/ws` (works in dev
  via vite proxy and in prod same-origin).
- On open: send `hello` with name + sessionToken from localStorage
  (`parlour.token`). Store token from `welcome`.
- Auto-reconnect with backoff (0.5s → 5s cap); connection status surfaced in
  the header as a small lamp (green "seated", amber "reconnecting…").
- Exposes a typed store (small hand-rolled `useSyncExternalStore` store, no
  Redux): `{ you, lobbies, lobby, game: { view, seq, players } | null,
  chat: ChatMessage[], lastError, gameEvents }` + `send(msg)` helper +
  `onGameEvent(cb)` subscription for transient events.
- `chat` resets when entering a lobby; `gameEnded` appends a system chat line
  ("🏆 {summary}").
- Errors surface as dismissable toast strips (top center), auto-dismiss 5s.

## Screens (state-machine routing in `App.tsx`, no router dep)

1. **Landing** (`no name chosen`): title art, name input + dice, "Step
   inside". Name persisted (`parlour.name`).
2. **Lobby browser** (`named, not in lobby`): grid of 11 game cards (icon,
   name, tagline, player range, count of open public tables) — clicking one
   opens a "Set a table" panel (public/private toggle → create). Below:
   "Tonight's tables" list (public lobbies: game icon, host, seats `3/6`,
   Join button, status badge "open"/"in play" — join-as-spectator when in
   play and the game supports it). "Have a door code?" input + Join.
3. **Room** (`in lobby`): header shows game name + door code (click = copy,
   confirms in-voice: "code pocketed"). Layout: main area + right sidebar
   (chat + members). Lobby-open state: member list with coasters, host star,
   seat/bench toggle button, host's "Deal us in" (disabled with reason from
   `startBlocked`), private/public badge. Playing state: main area renders
   the game UI from the registry; sidebar chat persists (game UIs may hide
   it — see registry contract). After `gameEnded`: banner with summary +
   winners, confetti if you won, host sees "Another round?" (= startGame).

## Game UI registry (`src/games/registry.tsx`)

```ts
export interface GameUIProps<V = unknown, A = { type: string }> {
  view: V;
  send: (action: A) => void;           // wraps {type:'gameAction'}
  you: string | null;                  // your playerId; null if spectating
  players: { id: string; name: string; seat: number }[];
  onEvent: (cb: (e: { type: string; [k: string]: unknown }) => void) => () => void;
  sendChat: (text: string) => void;
  chat: ChatMessage[];
}
export const gameUIs: Record<GameId, { Component: LazyExoticComponent<...>;
  hideShellChat?: boolean }> = { ... }
```
Each game gets `src/games/<id>/<Name>.tsx`, lazy-loaded. For this shell
milestone create placeholder components ("table's being set…") — game agents
replace them. Set `hideShellChat: true` for `drawasaurus` (its guess box IS
the chat) — others keep the shell chat.

Shared bits game UIs will use (build them now, export from `src/components/`):
- `Button` (variants: brass primary / quiet / danger), `Panel`, `Badge`,
- `PlayerChip` (coaster + name, optional "you" ring / turn glow),
- `useCountdown(deadlineTs)` hook (returns whole seconds, re-renders 4Hz),
- `DrawingCanvas` (see below) + `StrokePlayer` (renders stroke arrays).

### DrawingCanvas (`src/components/DrawingCanvas.tsx`)

Shared by drawasaurus + gartic. Pointer-event canvas, fixed logical size
960×540 scaled responsively via CSS. Props:
`{ strokes: Stroke[], onStroke?: (s: Stroke) => void, disabled?: boolean }`
where `Stroke = { color: string; size: number; points: [x,y][] }` (logical
coords, ints). Local strokes render immediately; emit on pointer-up (one
stroke per gesture; sample points ~every 4px of travel). Toolbar (when
enabled): 8 palette colors + black/white, 3 brush sizes, undo (emits
`{color:'undo',size:0,points:[]}` sentinel), clear (same with 'clear').
`StrokePlayer` interprets sentinels: undo pops, clear empties.

## Files

Keep components small; hooks in `src/hooks/`; no default exports except lazy
components. `App.tsx` under ~150 lines — screens in `src/screens/`.

## Tests

- vitest + happy-dom is NOT required for the shell (e2e covers it), but the
  pure logic bits (name generator, store reducer handling of server messages,
  stroke sampling math) get unit tests in `packages/web/test/`.
