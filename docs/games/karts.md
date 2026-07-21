# Parlour Karts — engine spec (`packages/games/src/games/karts/`)

1–8 humans, grid always filled to 8 with house bots. A WebGL mode-7 arcade
racer with MK64-parity mechanics. `tickIntervalMs: 50` — the server
integrates physics at 20Hz (30ms substeps); clients send *held-input*
changes, predict their own kart with the same pure physics, and interpolate
everyone else. This is the parlour's most real-time table by far; the whole
sim lives in plain data and pure functions like every other engine.

## Tracks (`track.ts`)

Eight circuits — an homage cup over the classic kart-racer standards, all
original names/art: Parlour Circuit, Doughnut Downs, Ghostlight Pier (void),
Turtle Shores, Choc-Chip Ridge, Frostbite Lake (ice: `steerGrip 0.7`),
Ember Keep (harsh shoulder), Prism Road (void, 2 laps). A track is a closed
Catmull-Rom loop resampled to ~7-unit equal arc spacing; samples carry
position/tangent/half-width. Per track: 12 ordered checkpoints (index 0 =
start line), item-box rows, boost pads, shoulder width + `offroadFactor`,
theme palette + `roadStyle` for the renderer. `theme.void` tracks have no
wall — you fall (see below). One track is rng-picked per match.

## Handling (`physics.ts`)

Scalar forward speed + heading; exponential approach to a top speed shaped
by driver stats, boost/star/shrink factors and surface. Steering grip scales
with speed and the track's `steerGrip`. Drift is a state machine: entered
over 50% top speed with steer held, velocity lags the nose (`DRIFT_SLIP`),
charge accrues faster when leaning in; release cashes tier 1 (700ms charge →
620ms boost) or tier 2 (1650ms → 1150ms). Boost pads, rocket starts
(throttle held at GO), mushrooms and turbos all share the boost channel.
Walls clamp + scrub speed (`bonk`); void tracks return `fell` instead.

## Drivers (`drivers.ts`)

Eight named drivers in light/medium/heavy classes: multipliers on accel,
top speed, turn rate, plus `weight` (collision shoves are split by weight
ratio). `pickDriver` is legal only during the 6s countdown. Bots draw
random drivers.

## Items (`items.ts`)

Full MK64 roster: mushroom / triple / golden (timed, `GOLDEN_MS`), green
shell / triple, red shell / triple, banana / bunch, star, lightning, spiny
blue shell, fake item box, Boo. Roulette is rank-weighted in three tiers
(front never rolls the comeback set; the tail never rolls leader junk) and
lands `ITEM_REVEAL_MS` after pickup; stocked items count down `itemUses`.
Greens fly straight and bounce (≤5); reds track-follow their mark then home
inside 240 units; blues do the same to the live leader at 600u/s and no
wall stops them. Boo grants 5s intangibility and steals the nearest rival
item. Lightning spins + shrinks every tangible non-star rival.

## Race flow (`engine.ts`)

Countdown 6s (driver picks + rocket-start window) → GO event → racing.
Checkpoint progress requires passing within `CHECKPOINT_MARGIN` of each
ordered checkpoint; 12 per lap, lap N complete at cpCount `N·12 + 1`. Live
places rank finishers then racers by monotonic progress. Falling off a void
track costs `FALL_MS` airtime + a Lakitu-style rescue at the last passed
checkpoint (stunned briefly). Lap times are stamped per kart.

Bots fill the grid to 8: centerline-following inputs with per-bot wobble,
drifted corners, deterministic item cadence, and an asymmetric rubber band —
behind the best human they hustle (+24%/lap of gap), ahead of them they back
off hard (−55%/lap, floor 0.7): the leaders wait, MK64-style.

The DNF grace (`FINISH_GRACE_MS`, 25s) starts at the first **human**
finish; bot finishes never sweep players. `RACE_TIMEOUT_MS` (6min)
backstops an all-idle table. Podium lingers 5s before `status()` flips
(shell teardown); a bot winner is named in the summary but `winners` stays
human-only.

## View

Everything is public (racing has no hidden info): per-kart pose (rounded),
timers (boost/spin/star/shrink/ghost/fall), item + uses + revealed flag,
lap/place/lapStamps, shells, hazards, live box flags, msToGo/raceMs. The
web client rebuilds its prediction body from this, so the view must stay
sufficient to seed `stepKart`.

## Client (`packages/web/src/games/karts/`)

WebGL fragment shader draws sky (parallax hills, sun/moon, stars) and the
mode-7 ground from a baked 2048² per-track texture (mipmapped, anisotropic);
a 2D overlay draws depth-sorted billboards — karts assembled per angle in 3
chassis classes × 8 liveries × 16 views — skids, particles, Lakitu clouds.
Own kart: local prediction + soft server reconciliation (snap on spin/fall
or >90u error). Rivals/shells: 120ms interpolation. WebAudio bed: engine
note by speed, per-circuit chiptune loop, roulette ticks, countdown beeps.
`window.__kartsDebug` exposes pose + a centerline waypoint for the e2e bot.

## Tests

Track invariants (closed loops, checkpoint spread, boxes/pads/grid on-road,
hinted nearest-sample = full scan); physics (top speed, offroad caps, drift
tiers + payout, wall containment, void falls, class stats, pads); items
(roulette tiers + determinism, green bounce caps, red/blue homing, blue
wall immunity); engine (grid fill, driver picks, rocket start, bot
progress, full driven race via testkit autopilot, stocked items, golden
expiry, Boo steal, fake box, blue-shell hit, fall + rescue, weight shoves,
grace sweep, podium linger, determinism, view coherence).
