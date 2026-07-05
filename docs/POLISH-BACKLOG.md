# Polish backlog (accumulated during build)

- [ ] hanabi engine: reveal the viewer's OWN hand in view() once status is
      'ended' (official behavior — you see your cards when the show ends);
      then hanabi UI end screen can flip your cards face-up too.
- [ ] gartic engine: accept the DrawingCanvas op model incl. kind:'fill'
      (currently fills round-trip as single-point strokes and replay as
      dots). Extend DrawStroke schema + validation + tests; UI needs no
      change (StrokePlayer already handles fill).
- [ ] Coaster avatars render as empty rings in member list — the geometric
      motif (ring/diamond/scallop/star/moon/key) isn't visibly drawn.
- [ ] "Deal us in" disabled state reads semi-enabled (olive) — make disabled
      unmistakable (reduced contrast + no hover lift).
- [ ] Lobby browser: 11 amber "none yet" labels read noisy — dim them
      (paper-dim), reserve amber for nonzero counts.
- [ ] Landing page: generous but empty vertical space — consider a faint
      row of the 11 game icons or a thin ornament rule under the card.
