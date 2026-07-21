import type {
  ActionResult,
  EngineCtx,
  GameEngine,
  GameEvent,
  GamePlayer,
  GameStatus,
  PlayerId,
} from '@parlour/shared';
import { IllegalActionError } from '@parlour/shared';

import { BOT_NAMES, DRIVERS } from './drivers.js';
import type { Hazard, ItemKind, Shell } from './items.js';
import {
  BLUE_TTL_MS,
  GOLDEN_MS,
  GREEN_TTL_MS,
  ITEM_REVEAL_MS,
  ITEM_USES,
  RED_TTL_MS,
  SHELL_RADIUS,
  rollItem,
  stepShell,
} from './items.js';
import type { DriverStats, KartBody, KartInput } from './physics.js';
import { IDLE_INPUT, KART_RADIUS, MAX_SPEED, bodyAt, stepKart, turboTier } from './physics.js';
import type { Track, TrackId } from './track.js';
import {
  CHECKPOINT_COUNT,
  CHECKPOINT_MARGIN,
  TRACKS,
  TRACK_IDS,
  arcAhead,
  arcAt,
  checkpointArc,
  nearestSampleIndex,
  startSlot,
  wrapAngle,
} from './track.js';

// ── Tuning ─────────────────────────────────────────────────────────────────
const COUNTDOWN_MS = 6000; // driver picks + parade beat + 3·2·1
/** Throttle held at GO within this window → rocket start. */
const ROCKET_BOOST_MS = 850;
const SPIN_MS_SHELL = 1100;
const SPIN_MS_BLUE = 1650;
const SPIN_MS_BANANA = 850;
const SPIN_MS_FAKEBOX = 1100;
const SPIN_MS_LIGHTNING = 700;
const SHRINK_MS_LIGHTNING = 3500;
const STAR_MS = 6500;
const MUSHROOM_BOOST_MS = 1300;
const GOLDEN_BOOST_MS = 900;
const BOO_GHOST_MS = 5000;
const ITEM_BOX_RADIUS = 26;
const ITEM_BOX_RESPAWN_MS = 3200;
const HAZARD_RADIUS = 14;
/** Void tracks: airtime before Lakitu fishes you back out. */
const FALL_MS = 2200;
const RESPAWN_STUN_MS = 700;
/** Once someone finishes, everyone else has this long before DNF. */
const FINISH_GRACE_MS = 25_000;
/** Absolute cap — a table can never be stuck mid-race. */
const RACE_TIMEOUT_MS = 6 * 60_000;
/** Podium linger before status() reports ended (see tetris FINALE_LINGER_MS). */
const FINALE_LINGER_MS = 5000;
const SUBSTEP_MS = 30; // physics substep ceiling
const MAX_TICK_MS = 350; // ignore longer gaps (server hiccup) rather than warp
/** Post-finish autopilot: cruise the lap at this fraction of top speed. */
const CRUISE_FACTOR = 0.55;
/** The grid always fields this many karts — the house fills empty seats. */
const GRID_SIZE = 8;
/** Rubber band, MK64-style and asymmetric: bots behind the best human hustle
 * a little; bots ahead back off HARD — the leaders wait for you. */
const RUBBER_BAND_BEHIND_PER_LAP = 0.24;
const RUBBER_BAND_AHEAD_PER_LAP = 0.55;
const RUBBER_BAND_MIN = 0.7;
const RUBBER_BAND_MAX = 1.12;

export { COUNTDOWN_MS, FALL_MS, FINISH_GRACE_MS, GRID_SIZE, ITEM_BOX_RESPAWN_MS, RACE_TIMEOUT_MS };

// ── State ──────────────────────────────────────────────────────────────────

export interface KartState {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  /** Index into DRIVERS. */
  readonly driver: number;
  readonly isBot: boolean;
  readonly body: KartBody;
  readonly input: KartInput;
  readonly item: ItemKind | null;
  /** Uses left in the current stock (triples count down). */
  readonly itemUses: number;
  /** Clock at which the roulette lands and the item becomes usable. */
  readonly itemRevealAt: number;
  /** Golden mushroom: clock at which it stops giving (null = not started). */
  readonly goldenUntil: number | null;
  /** Boo intangibility remaining. */
  readonly ghostMs: number;
  /** > 0: off the edge of a void track, falling. Respawns at 0. */
  readonly fallMs: number;
  /** Checkpoints passed since the start (start line included). */
  readonly cpCount: number;
  readonly finished: boolean;
  /** Race time in ms, set at the finish line (or null on DNF). */
  readonly finishMs: number | null;
  readonly dnf: boolean;
  /** Final place, assigned when finished; 0 while racing. */
  readonly place: number;
  /** Race-clock stamps at each completed lap (last = finish). */
  readonly lapStamps: readonly number[];
  /** Bots: clock of the last item trigger, for pacing stocked items. */
  readonly lastUseAt: number;
}

export interface State {
  readonly trackId: TrackId;
  readonly laps: number;
  readonly karts: readonly KartState[];
  readonly shells: readonly Shell[];
  readonly hazards: readonly Hazard[];
  /** Clock at which each track item box respawns (index-aligned, 0 = live). */
  readonly boxRespawnAt: readonly number[];
  readonly startedAt: number;
  readonly goAt: number;
  readonly clock: number;
  /** Clock of the first HUMAN finish — starts the DNF grace. */
  readonly firstFinishAt: number | null;
  readonly ended: boolean;
  readonly endedAt: number | null;
  readonly winner: PlayerId | null;
  readonly nextId: number;
}

export type Action =
  | { type: 'input'; throttle?: boolean; brake?: boolean; steer?: number; drift?: boolean }
  | { type: 'useItem' }
  | { type: 'pickDriver'; driver: number };

// ── View ───────────────────────────────────────────────────────────────────

export interface KartView {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  readonly driver: number;
  readonly isBot: boolean;
  readonly x: number;
  readonly y: number;
  readonly heading: number;
  readonly speed: number;
  readonly driftDir: -1 | 0 | 1;
  readonly driftTier: 0 | 1 | 2;
  readonly boostMs: number;
  readonly spinMs: number;
  readonly starMs: number;
  readonly shrinkMs: number;
  readonly ghostMs: number;
  readonly fallMs: number;
  readonly offroad: boolean;
  readonly item: ItemKind | null;
  readonly itemUses: number;
  readonly itemRevealed: boolean;
  readonly lap: number;
  readonly place: number;
  readonly finished: boolean;
  readonly finishMs: number | null;
  readonly dnf: boolean;
  readonly lapStamps: readonly number[];
  /** Arc index of the next checkpoint — feeds HUD + steering assists. */
  readonly nextCpIdx: number;
}

export interface ShellView {
  readonly id: number;
  readonly kind: Shell['kind'];
  readonly x: number;
  readonly y: number;
  readonly dir: number;
}

export interface View {
  readonly trackId: TrackId;
  readonly laps: number;
  /** ms until GO (≤0 once racing). */
  readonly msToGo: number;
  readonly raceMs: number;
  readonly karts: readonly KartView[];
  readonly shells: readonly ShellView[];
  readonly hazards: readonly { id: number; kind: Hazard['kind']; x: number; y: number }[];
  /** Live flag per track item box (index-aligned with track.itemBoxes). */
  readonly boxes: readonly boolean[];
  readonly ended: boolean;
  readonly winner: PlayerId | null;
  readonly you: PlayerId | null;
}

// ── Progress / ranking ─────────────────────────────────────────────────────

const trackOf = (state: State): Track => TRACKS[state.trackId];

const statsOf = (k: KartState): DriverStats => DRIVERS[k.driver] ?? DRIVERS[2]!;

/** Display lap (1-based, capped at the race length). */
export function lapOf(cpCount: number, laps: number): number {
  if (cpCount === 0) return 1;
  return Math.min(laps, Math.floor((cpCount - 1) / CHECKPOINT_COUNT) + 1);
}

const finishCpCount = (laps: number): number => laps * CHECKPOINT_COUNT + 1;

/**
 * Monotonic race-progress metric: checkpoints passed, minus how far the kart
 * still is from its next checkpoint. Used for live places and DNF ordering.
 */
function progressOf(track: Track, k: KartState): number {
  const arc = arcAt(track, k.body.trackIdx, k.body.x, k.body.y);
  const nextCp = checkpointArc(track, k.cpCount % CHECKPOINT_COUNT);
  const toNext = arcAhead(track, arc, nextCp);
  return k.cpCount * track.totalLength - Math.min(toNext, track.totalLength - 1);
}

/** Live standings: finishers by place, then racers by progress. */
function rankKarts(track: Track, karts: readonly KartState[]): PlayerId[] {
  const finished = karts.filter((k) => k.finished).sort((a, b) => a.place - b.place);
  const racing = karts
    .filter((k) => !k.finished)
    .sort((a, b) => progressOf(track, b) - progressOf(track, a) || a.seat - b.seat);
  return [...finished, ...racing].map((k) => k.id);
}

const rankedIds = (state: State): PlayerId[] => rankKarts(trackOf(state), state.karts);

// ── Work scratchpad (see tetris engine for the pattern) ────────────────────

interface Work {
  karts: KartState[];
  shells: Shell[];
  hazards: Hazard[];
  boxRespawnAt: number[];
  events: GameEvent[];
  firstFinishAt: number | null;
  nextId: number;
  now: number;
  ctx: EngineCtx;
}

function makeWork(state: State, ctx: EngineCtx): Work {
  return {
    karts: state.karts.slice(),
    shells: state.shells.slice(),
    hazards: state.hazards.slice(),
    boxRespawnAt: state.boxRespawnAt.slice(),
    events: [],
    firstFinishAt: state.firstFinishAt,
    nextId: state.nextId,
    now: ctx.now,
    ctx,
  };
}

function finalize(state: State, work: Work): State {
  const allDone = work.karts.every((k) => k.finished);
  const ended = state.ended || allDone;
  const endedAt = state.ended ? state.endedAt : allDone ? work.now : null;
  let winner = state.winner;
  if (ended && winner === null) {
    const first = work.karts.find((k) => k.place === 1);
    winner = first ? first.id : null;
  }
  return {
    ...state,
    karts: work.karts,
    shells: work.shells,
    hazards: work.hazards,
    boxRespawnAt: work.boxRespawnAt,
    clock: work.now,
    firstFinishAt: work.firstFinishAt,
    ended,
    endedAt,
    winner,
  };
}

// ── Spin/hit helpers ───────────────────────────────────────────────────────

/** A kart shells, bananas and rivals can currently touch. */
function isTangible(k: KartState): boolean {
  return !k.finished && k.ghostMs <= 0 && k.fallMs <= 0;
}

function spinKart(work: Work, idx: number, spinMs: number, cause: string): void {
  const k = work.karts[idx]!;
  if (k.body.starMs > 0 || !isTangible(k)) return;
  const hard = spinMs >= SPIN_MS_BLUE;
  work.karts[idx] = {
    ...k,
    body: {
      ...k.body,
      spinMs: Math.max(k.body.spinMs, spinMs),
      speed: k.body.speed * (hard ? 0.12 : 0.3),
      driftDir: 0,
      driftCharge: 0,
    },
  };
  work.events.push({ type: 'hit', player: k.id, cause });
}

// ── Finishing ──────────────────────────────────────────────────────────────

function markFinished(work: Work, idx: number, state: State, dnf: boolean): void {
  const k = work.karts[idx]!;
  if (k.finished) return;
  const place = work.karts.filter((p) => p.finished).length + 1;
  work.karts[idx] = {
    ...k,
    finished: true,
    dnf,
    place,
    finishMs: dnf ? null : work.now - state.goAt,
    lapStamps: dnf ? k.lapStamps : [...k.lapStamps, work.now - state.goAt],
    item: null,
    itemUses: 0,
  };
  // MK64 rule: only a HUMAN crossing the line starts the results clock —
  // the house never sweeps players out of their own race.
  if (work.firstFinishAt === null && !k.isBot) work.firstFinishAt = work.now;
  work.events.push({ type: 'finish', player: k.id, place, dnf, bot: k.isBot });
}

/** DNF sweep: rank the unfinished by progress and stamp them in that order. */
function dnfRemaining(work: Work, state: State): void {
  const track = trackOf(state);
  const remaining = work.karts
    .map((k, i) => ({ k, i }))
    .filter(({ k }) => !k.finished)
    .sort((a, b) => progressOf(track, b.k) - progressOf(track, a.k) || a.k.seat - b.k.seat);
  for (const { i } of remaining) markFinished(work, i, state, true);
}

// ── Steering brains (finish cruise + bots) ─────────────────────────────────

function steerToward(track: Track, body: KartBody, lookahead: number): number {
  const n = track.samples.length;
  const ahead = track.samples[(body.trackIdx + lookahead) % n]!;
  return wrapAngle(Math.atan2(ahead.y - body.y, ahead.x - body.x) - body.heading);
}

/** Steering assist for finished karts: cruise the centerline. */
function cruiseInput(track: Track, body: KartBody): KartInput {
  const err = steerToward(track, body, 10);
  return {
    throttle: Math.abs(err) < 1.2,
    brake: false,
    steer: Math.max(-1, Math.min(1, err * 2.5)),
    drift: false,
  };
}

/**
 * The house driver: follow the racing line with a per-bot wobble, drift the
 * long corners for mini-turbos, always flat out. Deterministic (clock+seat).
 */
function botInput(track: Track, k: KartState, clock: number): KartInput {
  const b = k.body;
  const lookahead = 10 + Math.floor(Math.abs(b.speed) / 55);
  let err = steerToward(track, b, lookahead);
  err += Math.sin(clock / 900 + k.seat * 2.1) * 0.045; // personality
  const steer = Math.max(-1, Math.min(1, err * 2.6));
  const drift = Math.abs(steer) > 0.85 && b.speed > MAX_SPEED * 0.62;
  return { throttle: true, brake: false, steer, drift };
}

/** Rubber band: bots ease off ahead of the humans, hustle when behind. */
function botStats(track: Track, k: KartState, karts: readonly KartState[]): DriverStats {
  const base = statsOf(k);
  const humans = karts.filter((h) => !h.isBot && !h.dnf);
  if (humans.length === 0) return base;
  const bestHuman = Math.max(...humans.map((h) => progressOf(track, h)));
  const gapLaps = (bestHuman - progressOf(track, k)) / track.totalLength; // + = behind the human
  const rate = gapLaps >= 0 ? RUBBER_BAND_BEHIND_PER_LAP : RUBBER_BAND_AHEAD_PER_LAP;
  const band = Math.max(RUBBER_BAND_MIN, Math.min(RUBBER_BAND_MAX, 1 + gapLaps * rate));
  return { ...base, top: base.top * band };
}

// ── Simulation ─────────────────────────────────────────────────────────────

/** Sample index a fallen kart is fished back to: its last passed checkpoint. */
function respawnIndex(track: Track, cpCount: number): number {
  const j = cpCount === 0 ? 0 : (cpCount - 1) % CHECKPOINT_COUNT;
  return track.checkpoints[j]!;
}

function stepKarts(work: Work, state: State, dtMs: number): void {
  const track = trackOf(state);
  for (let i = 0; i < work.karts.length; i++) {
    const k = work.karts[i]!;

    // Timers that live on KartState (ghost, fall) tick here.
    let ghostMs = Math.max(0, k.ghostMs - dtMs);

    if (k.fallMs > 0) {
      const left = k.fallMs - dtMs;
      if (left > 0) {
        work.karts[i] = { ...k, ghostMs, fallMs: left };
        continue;
      }
      const idx = respawnIndex(track, k.cpCount);
      const s = track.samples[idx]!;
      const fresh = bodyAt(s.x, s.y, Math.atan2(s.dy, s.dx), idx);
      work.karts[i] = {
        ...k,
        ghostMs,
        fallMs: 0,
        body: { ...fresh, spinMs: RESPAWN_STUN_MS },
      };
      work.events.push({ type: 'rescue', player: k.id });
      continue;
    }

    let input = k.input;
    let stats = statsOf(k);
    if (k.finished) {
      input = cruiseInput(track, k.body);
    } else if (k.isBot) {
      input = botInput(track, k, work.now);
      stats = botStats(track, k, work.karts);
      work.karts[i] = { ...work.karts[i]!, input };
    }

    const r = stepKart(k.body, input, track, dtMs, stats);
    let body = r.body;
    const cruiseTop = MAX_SPEED * CRUISE_FACTOR;
    if (k.finished && body.speed > cruiseTop) body = { ...body, speed: cruiseTop };

    if (r.fell && !k.finished) {
      work.karts[i] = {
        ...work.karts[i]!,
        ghostMs,
        body: { ...body, speed: 0, driftDir: 0, driftCharge: 0 },
        fallMs: FALL_MS,
      };
      work.events.push({ type: 'fall', player: k.id });
      continue;
    }
    if (r.fell && k.finished) {
      // Cruising karts don't get to fall; pin them to the ribbon instead.
      const idx = respawnIndex(track, k.cpCount);
      const s = track.samples[idx]!;
      body = { ...bodyAt(s.x, s.y, Math.atan2(s.dy, s.dx), idx), speed: cruiseTop * 0.5 };
    }

    work.karts[i] = { ...work.karts[i]!, ghostMs, body };
    if (r.bonked) work.events.push({ type: 'bonk', player: k.id });
    if (r.padBoosted) work.events.push({ type: 'boost', player: k.id, source: 'pad' });
    if (r.driftBoostTier > 0)
      work.events.push({ type: 'boost', player: k.id, source: 'drift', tier: r.driftBoostTier });
  }
}

function collideKarts(work: Work): void {
  for (let i = 0; i < work.karts.length; i++) {
    for (let j = i + 1; j < work.karts.length; j++) {
      const a = work.karts[i]!;
      const b = work.karts[j]!;
      if (!isTangible(a) || !isTangible(b)) continue;
      const dx = b.body.x - a.body.x;
      const dy = b.body.y - a.body.y;
      const d2 = dx * dx + dy * dy;
      const minD = KART_RADIUS * 2;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const overlap = minD - d;
      const nx = dx / d;
      const ny = dy / d;
      // Weight decides who moves: the lighter kart takes the shove.
      const wA = DRIVERS[a.driver]?.weight ?? 1;
      const wB = DRIVERS[b.driver]?.weight ?? 1;
      let aShare = wB / (wA + wB);
      let bShare = wA / (wA + wB);
      const aStar = a.body.starMs > 0;
      const bStar = b.body.starMs > 0;
      if (aStar && !bStar) {
        aShare = 0.1;
        bShare = 1.4;
      } else if (bStar && !aStar) {
        aShare = 1.4;
        bShare = 0.1;
      }
      work.karts[i] = {
        ...a,
        body: { ...a.body, x: a.body.x - nx * overlap * aShare, y: a.body.y - ny * overlap * aShare },
      };
      work.karts[j] = {
        ...b,
        body: { ...b.body, x: b.body.x + nx * overlap * bShare, y: b.body.y + ny * overlap * bShare },
      };
      if (aStar && !bStar) spinKart(work, j, SPIN_MS_SHELL, 'star');
      if (bStar && !aStar) spinKart(work, i, SPIN_MS_SHELL, 'star');
    }
  }
}

const GREEN_YOUNG_MS = 450; // owner immune to their own fresh green

function stepShells(work: Work, state: State, dtMs: number): void {
  const track = trackOf(state);
  const ranked = rankKarts(track, work.karts);
  const next: Shell[] = [];
  for (const shell of work.shells) {
    // Blue shells re-acquire the live leader; reds keep their mark.
    const targetId =
      shell.kind === 'blue' ? (ranked.find((id) => id !== shell.owner) ?? null) : shell.targetId;
    const targetKart = targetId ? work.karts.find((k) => k.id === targetId && isTangible(k)) : null;
    const target = targetKart ? { x: targetKart.body.x, y: targetKart.body.y } : null;
    const r = stepShell(shell, track, target, dtMs);
    if (!r.alive) continue;
    if (r.bounced) work.events.push({ type: 'shellBounce', x: r.shell.x, y: r.shell.y });

    // Hit karts (owner immune for the first beat of a green's life).
    let hit = false;
    for (let i = 0; i < work.karts.length; i++) {
      const k = work.karts[i]!;
      if (!isTangible(k)) continue;
      const young = r.shell.kind === 'green' && GREEN_YOUNG_MS > GREEN_TTL_MS - r.shell.ttlMs;
      if (k.id === r.shell.owner && (young || r.shell.kind === 'blue')) continue;
      // A blue shell only detonates on its prey; it flies past the peloton.
      if (r.shell.kind === 'blue' && targetId !== null && k.id !== targetId) continue;
      const dx = k.body.x - r.shell.x;
      const dy = k.body.y - r.shell.y;
      const rad = KART_RADIUS + SHELL_RADIUS;
      if (dx * dx + dy * dy < rad * rad) {
        if (k.body.starMs > 0) {
          work.events.push({ type: 'shellBlocked', player: k.id });
        } else {
          spinKart(work, i, r.shell.kind === 'blue' ? SPIN_MS_BLUE : SPIN_MS_SHELL, r.shell.kind);
        }
        hit = true;
        break;
      }
    }
    if (!hit) next.push(r.shell);
  }
  work.shells = next;
}

function stepHazards(work: Work): void {
  const next: Hazard[] = [];
  for (const hazard of work.hazards) {
    let hit = false;
    for (let i = 0; i < work.karts.length; i++) {
      const k = work.karts[i]!;
      if (!isTangible(k)) continue;
      const dx = k.body.x - hazard.x;
      const dy = k.body.y - hazard.y;
      const rad = KART_RADIUS + HAZARD_RADIUS;
      if (dx * dx + dy * dy < rad * rad) {
        if (k.body.starMs <= 0) {
          spinKart(work, i, hazard.kind === 'banana' ? SPIN_MS_BANANA : SPIN_MS_FAKEBOX, hazard.kind);
        }
        hit = true; // stars mulch hazards too
        break;
      }
    }
    if (!hit) next.push(hazard);
  }
  work.hazards = next;
}

function pickupBoxes(work: Work, state: State): void {
  const track = trackOf(state);
  const ranks = rankKarts(track, work.karts);
  for (let bi = 0; bi < track.itemBoxes.length; bi++) {
    if (work.boxRespawnAt[bi]! > work.now) continue;
    const box = track.itemBoxes[bi]!;
    for (let i = 0; i < work.karts.length; i++) {
      const k = work.karts[i]!;
      if (k.finished || k.fallMs > 0 || k.item !== null) continue;
      const dx = k.body.x - box.x;
      const dy = k.body.y - box.y;
      const rad = KART_RADIUS + ITEM_BOX_RADIUS;
      if (dx * dx + dy * dy < rad * rad) {
        const place = ranks.indexOf(k.id) + 1;
        const item = rollItem(work.ctx.rng, place, work.karts.length);
        work.karts[i] = {
          ...k,
          item,
          itemUses: ITEM_USES[item],
          itemRevealAt: work.now + ITEM_REVEAL_MS,
          goldenUntil: null,
        };
        work.boxRespawnAt[bi] = work.now + ITEM_BOX_RESPAWN_MS;
        work.events.push({ type: 'itemBox', player: k.id });
        break;
      }
    }
  }
}

function advanceProgress(work: Work, state: State): void {
  const track = trackOf(state);
  for (let i = 0; i < work.karts.length; i++) {
    const k = work.karts[i]!;
    if (k.finished || k.fallMs > 0) continue;
    const arc = arcAt(track, k.body.trackIdx, k.body.x, k.body.y);
    const nextCp = checkpointArc(track, k.cpCount % CHECKPOINT_COUNT);
    const dist = Math.min(arcAhead(track, arc, nextCp), arcAhead(track, nextCp, arc));
    if (dist > CHECKPOINT_MARGIN) continue;
    const cpCount = k.cpCount + 1;
    const lapBefore = lapOf(k.cpCount, state.laps);
    const lapAfter = lapOf(cpCount, state.laps);
    const crossedLap = lapAfter > lapBefore;
    work.karts[i] = {
      ...k,
      cpCount,
      lapStamps: crossedLap ? [...k.lapStamps, work.now - state.goAt] : k.lapStamps,
    };
    if (cpCount >= finishCpCount(state.laps)) {
      markFinished(work, i, state, false);
    } else if (crossedLap) {
      work.events.push({
        type: 'lap',
        player: k.id,
        lap: lapAfter,
        final: lapAfter === state.laps,
      });
    }
  }
}

// ── Item use ───────────────────────────────────────────────────────────────

function fireShell(work: Work, idx: number, kind: Shell['kind'], targetId: string | null): void {
  const kart = work.karts[idx]!;
  const b = kart.body;
  const ttl = kind === 'green' ? GREEN_TTL_MS : kind === 'red' ? RED_TTL_MS : BLUE_TTL_MS;
  work.shells.push({
    id: work.nextId++,
    kind,
    x: b.x + Math.cos(b.heading) * (KART_RADIUS + SHELL_RADIUS + 4),
    y: b.y + Math.sin(b.heading) * (KART_RADIUS + SHELL_RADIUS + 4),
    dir: b.heading,
    ttlMs: ttl,
    owner: kart.id,
    bounces: 0,
    targetId,
    trackIdx: b.trackIdx,
  });
}

function dropHazard(work: Work, idx: number, kind: Hazard['kind']): void {
  const kart = work.karts[idx]!;
  const b = kart.body;
  work.hazards.push({
    id: work.nextId++,
    kind,
    x: b.x - Math.cos(b.heading) * (KART_RADIUS + HAZARD_RADIUS + 6),
    y: b.y - Math.sin(b.heading) * (KART_RADIUS + HAZARD_RADIUS + 6),
    owner: kart.id,
  });
}

function grantBoost(work: Work, idx: number, ms: number, source: string): void {
  const kart = work.karts[idx]!;
  work.karts[idx] = {
    ...kart,
    body: { ...kart.body, boostMs: Math.max(kart.body.boostMs, ms) },
  };
  work.events.push({ type: 'boost', player: kart.id, source });
}

/** Fire one use of the held item. No-op when nothing usable (mashing is normal). */
function applyItemUse(work: Work, state: State, idx: number): void {
  const kart = work.karts[idx]!;
  if (
    kart.finished ||
    kart.fallMs > 0 ||
    kart.item === null ||
    work.now < kart.itemRevealAt ||
    kart.body.spinMs > 0
  ) {
    return;
  }
  const item = kart.item;
  const spend = (): void => {
    const cur = work.karts[idx]!;
    const uses = cur.itemUses - 1;
    work.karts[idx] = {
      ...cur,
      itemUses: uses,
      item: uses > 0 ? cur.item : null,
      lastUseAt: work.now,
    };
  };
  work.events.push({ type: 'useItem', player: kart.id, item });

  switch (item) {
    case 'mushroom':
    case 'mushroom3':
      grantBoost(work, idx, MUSHROOM_BOOST_MS, 'mushroom');
      spend();
      break;
    case 'goldenMushroom': {
      if (kart.goldenUntil === null) {
        work.karts[idx] = { ...kart, goldenUntil: work.now + GOLDEN_MS };
      }
      grantBoost(work, idx, GOLDEN_BOOST_MS, 'mushroom');
      work.karts[idx] = { ...work.karts[idx]!, lastUseAt: work.now };
      break;
    }
    case 'green':
    case 'green3':
      fireShell(work, idx, 'green', null);
      spend();
      break;
    case 'red':
    case 'red3': {
      const order = rankKarts(trackOf(state), work.karts);
      const myRank = order.indexOf(kart.id);
      fireShell(work, idx, 'red', myRank > 0 ? order[myRank - 1]! : null);
      spend();
      break;
    }
    case 'blue': {
      const order = rankKarts(trackOf(state), work.karts);
      const leader = order.find((id) => id !== kart.id) ?? null;
      fireShell(work, idx, 'blue', leader);
      work.events.push({ type: 'blueAway', player: kart.id });
      spend();
      break;
    }
    case 'banana':
    case 'banana3':
      dropHazard(work, idx, 'banana');
      spend();
      break;
    case 'fakeBox':
      dropHazard(work, idx, 'fakeBox');
      spend();
      break;
    case 'star':
      work.karts[idx] = { ...kart, body: { ...kart.body, starMs: STAR_MS } };
      work.events.push({ type: 'star', player: kart.id });
      spend();
      break;
    case 'lightning': {
      for (let i = 0; i < work.karts.length; i++) {
        if (i === idx) continue;
        const other = work.karts[i]!;
        if (!isTangible(other) || other.body.starMs > 0) continue;
        spinKart(work, i, SPIN_MS_LIGHTNING, 'lightning');
        const shocked = work.karts[i]!;
        work.karts[i] = { ...shocked, body: { ...shocked.body, shrinkMs: SHRINK_MS_LIGHTNING } };
      }
      work.events.push({ type: 'lightning', player: kart.id });
      spend();
      break;
    }
    case 'boo': {
      spend();
      const self = work.karts[idx]!;
      work.karts[idx] = { ...self, ghostMs: BOO_GHOST_MS };
      // Steal from the nearest rival ahead who's holding something.
      const order = rankKarts(trackOf(state), work.karts);
      const myRank = order.indexOf(kart.id);
      const candidates = order
        .slice(0, myRank)
        .reverse()
        .concat(order.slice(myRank + 1))
        .map((id) => work.karts.findIndex((k) => k.id === id))
        .filter((i) => i >= 0)
        .filter((i) => {
          const v = work.karts[i]!;
          return !v.finished && v.item !== null && v.ghostMs <= 0;
        });
      if (candidates.length > 0) {
        const vIdx = candidates[0]!;
        const victim = work.karts[vIdx]!;
        work.karts[idx] = {
          ...work.karts[idx]!,
          item: victim.item,
          itemUses: victim.itemUses,
          itemRevealAt: work.now, // stolen goods are ready immediately
          goldenUntil: null,
        };
        work.karts[vIdx] = { ...victim, item: null, itemUses: 0, goldenUntil: null };
        work.events.push({ type: 'boo', player: kart.id, victim: victim.id });
      } else {
        work.events.push({ type: 'boo', player: kart.id });
      }
      break;
    }
  }
}

/** Golden mushrooms expire; bots decide when to press the button. */
function itemHousekeeping(work: Work, state: State): void {
  for (let i = 0; i < work.karts.length; i++) {
    const k = work.karts[i]!;
    if (k.goldenUntil !== null && work.now >= k.goldenUntil) {
      work.karts[i] = { ...k, item: null, itemUses: 0, goldenUntil: null };
      continue;
    }
    if (!k.isBot || k.finished || k.item === null || work.now < k.itemRevealAt) continue;
    // Per-bot cadence: first press ~2.5–6s after reveal, stocked repeats ~1.6s.
    // Unhurried on purpose — eight karts' worth of instant triggers is a wall
    // of spin-outs, not a race.
    const delay = 2500 + ((k.seat * 911) % 3500);
    const since = Math.max(k.itemRevealAt, k.lastUseAt);
    const wait = k.lastUseAt >= k.itemRevealAt ? 1600 : delay;
    if (work.now - since >= wait) applyItemUse(work, state, i);
  }
}

// ── Views ──────────────────────────────────────────────────────────────────

const round1 = (v: number): number => Math.round(v * 10) / 10;
const round3 = (v: number): number => Math.round(v * 1000) / 1000;

function kartView(state: State, k: KartState, livePlace: number): KartView {
  return {
    id: k.id,
    name: k.name,
    seat: k.seat,
    driver: k.driver,
    isBot: k.isBot,
    x: round1(k.body.x),
    y: round1(k.body.y),
    heading: round3(k.body.heading),
    speed: round1(k.body.speed),
    driftDir: k.body.driftDir,
    driftTier: turboTier(k.body.driftCharge),
    boostMs: Math.round(k.body.boostMs),
    spinMs: Math.round(k.body.spinMs),
    starMs: Math.round(k.body.starMs),
    shrinkMs: Math.round(k.body.shrinkMs),
    ghostMs: Math.round(k.ghostMs),
    fallMs: Math.round(k.fallMs),
    offroad: k.body.offroad,
    item: k.item,
    itemUses: k.itemUses,
    itemRevealed: k.item !== null && state.clock >= k.itemRevealAt,
    lap: lapOf(k.cpCount, state.laps),
    place: k.finished ? k.place : livePlace,
    finished: k.finished,
    finishMs: k.finishMs,
    dnf: k.dnf,
    lapStamps: k.lapStamps,
    nextCpIdx: trackOf(state).checkpoints[k.cpCount % CHECKPOINT_COUNT]!,
  };
}

// ── Engine ─────────────────────────────────────────────────────────────────

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'karts',
    name: 'Parlour Karts',
    tagline: 'Full 8-kart grid. Drift, boost, and shell your friends across the line.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsSpectators: true,
    tickIntervalMs: 50,
  },

  init(players: GamePlayer[], ctx: EngineCtx): State {
    const trackId = ctx.rng.pick(TRACK_IDS);
    const track = TRACKS[trackId];
    const ordered = players.slice().sort((a, b) => a.seat - b.seat);
    const grid: { id: string; name: string; seat: number; isBot: boolean }[] = ordered.map(
      (gp) => ({ id: gp.id, name: gp.name, seat: gp.seat, isBot: false }),
    );
    const botNames = ctx.rng.shuffle(BOT_NAMES);
    for (let i = grid.length; i < GRID_SIZE; i++) {
      grid.push({ id: `bot-${i}`, name: botNames[i % botNames.length]!, seat: i, isBot: true });
    }
    const karts: KartState[] = grid.map((gp, i) => {
      const slot = startSlot(track, i);
      const body = bodyAt(slot.x, slot.y, slot.heading, 0);
      return {
        id: gp.id,
        name: gp.name,
        seat: gp.seat,
        driver: gp.isBot ? ctx.rng.int(DRIVERS.length) : gp.seat % DRIVERS.length,
        isBot: gp.isBot,
        body: { ...body, trackIdx: nearestSampleIndex(track, body.x, body.y) },
        input: IDLE_INPUT,
        item: null,
        itemUses: 0,
        itemRevealAt: 0,
        goldenUntil: null,
        ghostMs: 0,
        fallMs: 0,
        cpCount: 0,
        finished: false,
        finishMs: null,
        dnf: false,
        place: 0,
        lapStamps: [],
        lastUseAt: 0,
      };
    });
    return {
      trackId,
      laps: track.laps,
      karts,
      shells: [],
      hazards: [],
      boxRespawnAt: track.itemBoxes.map(() => 0),
      startedAt: ctx.now,
      goAt: ctx.now + COUNTDOWN_MS,
      clock: ctx.now,
      firstFinishAt: null,
      ended: false,
      endedAt: null,
      winner: null,
      nextId: 1,
    };
  },

  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx): ActionResult<State> {
    if (state.ended) throw new IllegalActionError('the race has ended');
    const idx = state.karts.findIndex((k) => k.id === player);
    if (idx === -1) throw new IllegalActionError(`unknown player: ${player}`);

    if (action.type === 'input') {
      const k = state.karts[idx]!;
      const input: KartInput = {
        throttle: typeof action.throttle === 'boolean' ? action.throttle : k.input.throttle,
        brake: typeof action.brake === 'boolean' ? action.brake : k.input.brake,
        steer:
          typeof action.steer === 'number' && Number.isFinite(action.steer)
            ? Math.max(-1, Math.min(1, action.steer))
            : k.input.steer,
        drift: typeof action.drift === 'boolean' ? action.drift : k.input.drift,
      };
      const karts = state.karts.slice();
      karts[idx] = { ...k, input };
      return { state: { ...state, karts } };
    }
    if (action.type === 'pickDriver') {
      const d = action.driver;
      if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d >= DRIVERS.length) {
        throw new IllegalActionError(`no such driver: ${String(d)}`);
      }
      if (ctx.now >= state.goAt) return { state }; // grid is set once the lights start
      const karts = state.karts.slice();
      karts[idx] = { ...karts[idx]!, driver: d };
      return { state: { ...state, karts } };
    }
    if (action.type === 'useItem') {
      if (ctx.now < state.goAt) return { state };
      const work = makeWork(state, ctx);
      applyItemUse(work, state, idx);
      return { state: finalize(state, work), events: work.events };
    }
    throw new IllegalActionError(`malformed action: ${JSON.stringify(action)}`);
  },

  tick(state: State, ctx: EngineCtx): ActionResult<State> | null {
    if (ctx.now <= state.clock) return null;
    if (state.ended) {
      // Podium linger: keep the clock moving so status() can flip later.
      return { state: { ...state, clock: ctx.now } };
    }

    // Countdown: karts are frozen on the grid; GO hands out rocket starts.
    if (state.clock < state.goAt) {
      if (ctx.now < state.goAt) return { state: { ...state, clock: ctx.now } };
      const karts = state.karts.map((k) =>
        k.input.throttle && !k.isBot ? { ...k, body: { ...k.body, boostMs: ROCKET_BOOST_MS } } : k,
      );
      return {
        state: { ...state, karts, clock: state.goAt },
        events: [{ type: 'go' }],
      };
    }

    const dtTotal = Math.min(ctx.now - state.clock, MAX_TICK_MS);
    const work = makeWork(state, ctx);
    const steps = Math.max(1, Math.ceil(dtTotal / SUBSTEP_MS));
    const dt = dtTotal / steps;
    for (let s = 0; s < steps; s++) {
      stepKarts(work, state, dt);
      collideKarts(work);
      stepShells(work, state, dt);
      stepHazards(work);
    }
    pickupBoxes(work, state);
    itemHousekeeping(work, state);
    advanceProgress(work, state);

    // DNF cutoffs.
    const graceUp = work.firstFinishAt !== null && ctx.now >= work.firstFinishAt + FINISH_GRACE_MS;
    const timedOut = ctx.now >= state.goAt + RACE_TIMEOUT_MS;
    if (graceUp || timedOut) dnfRemaining(work, state);

    return { state: finalize(state, work), events: work.events };
  },

  view(state: State, viewer: PlayerId | null): View {
    const order = rankedIds(state);
    const places = new Map(order.map((id, i) => [id, i + 1]));
    return {
      trackId: state.trackId,
      laps: state.laps,
      msToGo: Math.max(0, state.goAt - state.clock),
      raceMs: Math.max(0, state.clock - state.goAt),
      karts: state.karts.map((k) => kartView(state, k, places.get(k.id) ?? 0)),
      shells: state.shells.map((s) => ({
        id: s.id,
        kind: s.kind,
        x: round1(s.x),
        y: round1(s.y),
        dir: round3(s.dir),
      })),
      hazards: state.hazards.map((b) => ({ id: b.id, kind: b.kind, x: round1(b.x), y: round1(b.y) })),
      boxes: state.boxRespawnAt.map((t) => t <= state.clock),
      ended: state.ended,
      winner: state.winner,
      you: viewer,
    };
  },

  status(state: State): GameStatus {
    const lingered =
      state.ended && state.endedAt !== null && state.clock - state.endedAt >= FINALE_LINGER_MS;
    if (lingered) {
      const winner = state.winner ? state.karts.find((k) => k.id === state.winner) : undefined;
      // A bot can win the race, but the house never takes the shell's laurels.
      const humanWinner = winner && !winner.isBot ? winner : undefined;
      return {
        phase: 'ended',
        winners: humanWinner ? [humanWinner.id] : [],
        summary: winner
          ? `${winner.name} takes the chequered flag${winner.isBot ? ' for the house' : ''}`
          : 'Race over',
      };
    }
    return { phase: 'active' };
  },
};
