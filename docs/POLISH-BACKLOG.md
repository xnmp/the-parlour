# Polish backlog (accumulated during build)

- [ ] hanabi engine: reveal the viewer's OWN hand in view() once status is
      'ended' (official behavior — you see your cards when the show ends);
      then hanabi UI end screen can flip your cards face-up too.
- [ ] gartic engine: accept the DrawingCanvas op model incl. kind:'fill'
      (currently fills round-trip as single-point strokes and replay as
      dots). Extend DrawStroke schema + validation + tests; UI needs no
      change (StrokePlayer already handles fill).
