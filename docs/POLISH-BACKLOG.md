# Polish backlog (accumulated during build)

- [x] hanabi engine: reveal the viewer's OWN hand in view() once status is
      'ended' (official behavior — you see your cards when the show ends);
      then hanabi UI end screen can flip your cards face-up too.
- [x] gartic engine: accept the DrawingCanvas op model incl. kind:'fill'
      (currently fills round-trip as single-point strokes and replay as
      dots). Extend DrawStroke schema + validation + tests; UI needs no
      change (StrokePlayer already handles fill).
- [x] Coaster avatars render as empty rings in member list — the geometric
      motif (ring/diamond/scallop/star/moon/key) isn't visibly drawn. Fixed:
      `hashString` returns a full 32-bit unsigned int; a signed `>>` shift
      could go negative and drop the motif's stroke — switched to `>>>`
      (see Coaster.tsx).
- [x] "Deal us in" disabled state reads semi-enabled (olive) — make disabled
      unmistakable (reduced contrast + no hover lift). Fixed: `.btn:disabled`
      in Button.css is flat/low-contrast with no shadow, highlight, or
      hover lift.
- [ ] Lobby browser: 11 amber "none yet" labels read noisy — dim them
      (paper-dim), reserve amber for nonzero counts.
- [x] Landing page: generous but empty vertical space — consider a faint
      row of the 11 game icons or a thin ornament rule under the card.
      Fixed: added an aria-hidden row of all 11 GameIcons between the name
      card and the footer line, dimmed/desaturated at rest with a staggered
      fade-in and a lift-to-full-color hover (Landing.tsx / Landing.css).
