# The design bar — "AAA polish" checklist

## Direction update (user feedback): FUN first

The user found the speakeasy scheme too subdued. The identity is now
**night carnival at a members' club** — same craft, far more color:

- Palette: deep plum night (`--ink` family), warm cream paper, and a
  CANDY accent set: brass `#ffb938`, coral `#ff5d73`, teal `#3ecfa2`,
  cobalt `#5b8cff`, grape `#b07ef2`, lemon `#ffe066`, tangerine `#ff9f43`
  (all tokens in theme.css). Use MORE color, not less: every game gets an
  accent hue; empty states get a wink of color; hovers glow.
- Generated illustrations (nanobanana, in `packages/web/public/art/`):
  `<gameId>.png` — one per game, cohesive riso/vintage-box style — plus
  `hero.png` (wide). Game cards in the lobby browser show their art;
  the landing page shows the hero; room lobby stage shows the game's art
  large. Images get `border-radius: var(--r-card)` and a 1px hair border;
  never stretch (object-fit: cover).
- Keep: letterpress type, uneven radii, oldstyle numerals, in-voice copy,
  a11y contrast (4.5:1 for text — candy hues are for surfaces/accents,
  check contrast when used as text).
- Sweep every game UI's hardcoded hexes onto the new tokens.

Every screen and every game UI is held to this. "Works" is table stakes;
it must feel *finished* — the way a shipped game feels. Judged on
screenshots, not intentions.

## Global

- **One system**: everything uses the theme tokens (palette, spacing scale
  4/8/12/16/24/32/48, radius set, shadow set, type scale). No ad-hoc hex
  values or one-off margins. Extend theme.css if a game needs a token.
- **Typography**: real hierarchy (display/heading/body/caption), oldstyle
  numerals for scores, tabular numerals for timers (`font-variant-numeric:
  tabular-nums`), no orphaned line-height. Letterpress texture on display
  headings (subtle text-shadow inset look).
- **Motion**: every state change is acknowledged visually within 100ms.
  Standard curve `cubic-bezier(.2,.9,.25,1.1)` for enters (slight
  overshoot), 120–200ms; exits faster than enters; nothing animates layout
  of unrelated elements. `prefers-reduced-motion` honored everywhere.
- **Loading/empty/error**: no screen may ever show a blank area, raw
  spinner, or dead-end error. In-voice copy + a next step, always.
- **Depth**: soft two-layer shadows, 1px inner highlight on raised
  surfaces; game tables sit on the felt (`--felt`) with a vignette.
- **Sound**: every meaningful event has a synth cue (tap/chime/womp/
  fanfare family); never two sounds within 80ms (debounce); mute persists.
- **A11y**: 4.5:1 contrast minimum for text, visible focus everywhere,
  hit targets ≥ 40px, all icon buttons labeled.
- **Responsive**: gorgeous at 1440, fully usable at 1024 and 768; game
  boards scale via container queries or aspect-ratio boxes, never overflow.

## Per-game flourishes (minimum, add your own)

- **Chess/chess4/bughouse**: hand-tuned SVG piece set (single stroke
  style, not unicode glyphs); last-move highlight; legal-move dots on
  hover/select; capture = brief scale-pop; check = pulsing ring on the
  king; board coordinates in oldstyle figures; bughouse pocket pieces
  slide across boards when transferred.
- **Codenames**: cards flip in 3D on reveal (staggered 40ms if multiple);
  spymaster key view uses muted overlays; assassin card is genuinely
  scary (near-black, thin coral rim).
- **Drawasaurus**: brush cursor preview ring; guessed-it confetti burst
  from the chat line; timer becomes urgent (coral, gentle shake) under 10s;
  reveal interstitial is a big flip card with score deltas counting up.
- **Gartic**: reveal is theatre — album pages turn like a flipbook, text
  typewrites, drawings redraw stroke-by-stroke (StrokePlayer replay mode).
- **Werewolf**: day/night palette shift on the whole game surface (CSS
  filter/vars transition, 800ms); night is deep blue with a moon; deaths
  get a tombstone card; vote tallies animate.
- **Secret Hitler**: policy tracks as physical card slots that fill with a
  card-slide; ja/nein ballots flip simultaneously; election tracker is a
  brass marker that clunks forward.
- **Tetris**: line clear flash + row collapse animation ≤120ms (never
  block input); hard drop leaves a 2-frame trail; garbage warning meter
  throbs; KO shows a stamp animation; opponents' mini-boards live-update
  with dimmed palette; subtle screen shake (2px, 80ms) on tetris/KO —
  disabled under reduced-motion.
- **Hanabi**: your own cards face away (card backs with clue-token
  annotations pinned to them); clues ripple-highlight the touched cards;
  fireworks stacks actually launch a tiny firework on a successful play
  (canvas particles, palette colors); fuse tokens burn down visibly.
- **7 Wonders**: cards fan in hand, drag-or-click to play; the pass
  animation sweeps hands around the table silhouette; military conflicts
  resolve with tug-of-war meter; science/coin/military end-scoring counts
  up category by category on a parchment scorecard.

## The test

Before calling a screen done: screenshot it at 1280×800 and ask "would a
player screenshot this to show a friend?" If any part looks like a
default, an afterthought, or a dev tool — it isn't done.
