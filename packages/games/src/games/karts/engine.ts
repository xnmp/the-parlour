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

import type { BananaDrop, ItemKind, Shell } from './items.js';
import {
  GREEN_TTL_MS,
  ITEM_REVEAL_MS,
  RED_TTL_MS,
  SHELL_RADIUS,
  rollItem,
  stepShell,
} from './items.js';
import type { KartBody, KartInput } from './physics.js';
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
const COUNTDOWN_MS = 4000; // parade beat + 3·2·1
/** Throttle held at GO within this window → rocket start. */
const ROCKET_BOOST_MS = 850;
const SPIN_MS_SHELL = 1100;
const SPIN_MS_BANANA = 850;
const SPIN_MS_LIGHTNING = 700;
const SHRINK_MS_LIGHTNING = 3500;
const STAR_MS = 6500;
const MUSHROOM_BOOST_MS = 1300;
const ITEM_BOX_RADIUS = 26;
const ITEM_BOX_RESPAWN_MS = 3200;
const BANANA_RADIUS = 14;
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

export { COUNTDOWN_MS, FINISH_GRACE_MS, RACE_TIMEOUT_MS, ITEM_BOX_RESPAWN_MS };

// ── State ──────────────────────────────────────────────────────────────────

export interface KartState {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  readonly body: KartBody;
  readonly input: KartInput;
  readonly item: ItemKind | null;
  /** Clock at which the roulette lands and the item becomes usable. */
  readonly itemRevealAt: number;
  /** Checkpoints passed since the start (start line included). */
  readonly cpCount: number;
  readonly finished: boolean;
  /** Race time in ms, set at the finish line (or the DNF cutoff). */
  readonly finishMs: number | null;
  readonly dnf: boolean;
  /** Final place, assigned when finished; 0 while racing. */
  readonly place: number;
}

export interface State {
  readonly trackId: TrackId;
  readonly laps: number;
  readonly karts: readonly KartState[];
  readonly shells: readonly Shell[];
  readonly bananas: readonly BananaDrop[];
  /** Clock at which each track item box respawns (index-aligned, 0 = live). */
  readonly boxRespawnAt: readonly number[];
  readonly startedAt: number;
  readonly goAt: number;
  readonly clock: number;
  readonly firstFinishAt: number | null;
  readonly ended: boolean;
  readonly endedAt: number | null;
  readonly winner: PlayerId | null;
  readonly nextId: number;
}

export type Action =
  | { type: 'input'; throttle?: boolean; brake?: boolean; steer?: number; drift?: boolean }
  | { type: 'useItem' };

// ── View ───────────────────────────────────────────────────────────────────

export interface KartView {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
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
  readonly offroad: boolean;
  readonly item: ItemKind | null;
  readonly itemRevealed: boolean;
  readonly lap: number;
  readonly place: number;
  readonly finished: boolean;
  readonly finishMs: number | null;
  readonly dnf: boolean;
  /** Arc index of the next checkpoint — feeds HUD + steering assists. */
  readonly nextCpIdx: number;
}

export interface ShellView {
  readonly id: number;
  readonly kind: 'green' | 'red';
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
  readonly bananas: readonly { id: number; x: number; y: number }[];
  /** Live flag per track item box (index-aligned with track.itemBoxes). */
  readonly boxes: readonly boolean[];
  readonly ended: boolean;
  readonly winner: PlayerId | null;
  readonly you: PlayerId | null;
}

// ── Progress / ranking ─────────────────────────────────────────────────────

const trackOf = (state: State): Track => TRACKS[state.trackId];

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
  bananas: BananaDrop[];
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
    bananas: state.bananas.slice(),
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
    bananas: work.bananas,
    boxRespawnAt: work.boxRespawnAt,
    clock: work.now,
    firstFinishAt: work.firstFinishAt,
    ended,
    endedAt,
    winner,
  };
}

// ── Spin/hit helpers ───────────────────────────────────────────────────────

function spinKart(work: Work, idx: number, spinMs: number, cause: string): void {
  const k = work.karts[idx]!;
  if (k.body.starMs > 0 || k.finished) return;
  work.karts[idx] = {
    ...k,
    body: { ...k.body, spinMs: Math.max(k.body.spinMs, spinMs), speed: k.body.speed * 0.3, driftDir: 0, driftCharge: 0 },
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
    item: null,
  };
  if (work.firstFinishAt === null) work.firstFinishAt = work.now;
  work.events.push({ type: 'finish', player: k.id, place, dnf });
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

// ── Simulation ─────────────────────────────────────────────────────────────

/** Steering assist for finished karts: cruise the centerline. */
function cruiseInput(track: Track, body: KartBody): KartInput {
  const n = track.samples.length;
  const ahead = track.samples[(body.trackIdx + 10) % n]!;
  const err = wrapAngle(Math.atan2(ahead.y - body.y, ahead.x - body.x) - body.heading);
  return { throttle: Math.abs(err) < 1.2, brake: false, steer: Math.max(-1, Math.min(1, err * 2.5)), drift: false };
}

function stepKarts(work: Work, state: State, dtMs: number): void {
  const track = trackOf(state);
  for (let i = 0; i < work.karts.length; i++) {
    const k = work.karts[i]!;
    let input = k.input;
    if (k.finished) input = cruiseInput(track, k.body);
    const r = stepKart(k.body, input, track, dtMs);
    let body = r.body;
    const cruiseTop = MAX_SPEED * CRUISE_FACTOR;
    if (k.finished && body.speed > cruiseTop) body = { ...body, speed: cruiseTop };
    work.karts[i] = { ...k, body };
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
      const dx = b.body.x - a.body.x;
      const dy = b.body.y - a.body.y;
      const d2 = dx * dx + dy * dy;
      const minD = KART_RADIUS * 2;
      if (d2 >= minD * minD || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (minD - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      const aStar = a.body.starMs > 0;
      const bStar = b.body.starMs > 0;
      const aPush = bStar && !aStar ? push * 2 : push;
      const bPush = aStar && !bStar ? push * 2 : push;
      work.karts[i] = { ...a, body: { ...a.body, x: a.body.x - nx * aPush, y: a.body.y - ny * aPush } };
      work.karts[j] = { ...b, body: { ...b.body, x: b.body.x + nx * bPush, y: b.body.y + ny * bPush } };
      if (aStar && !bStar) spinKart(work, j, SPIN_MS_SHELL, 'star');
      if (bStar && !aStar) spinKart(work, i, SPIN_MS_SHELL, 'star');
    }
  }
}

function stepShells(work: Work, state: State, dtMs: number): void {
  const track = trackOf(state);
  const next: Shell[] = [];
  for (const shell of work.shells) {
    const target =
      shell.kind === 'red' && shell.targetId
        ? (() => {
            const t = work.karts.find((k) => k.id === shell.targetId && !k.finished);
            return t ? { x: t.body.x, y: t.body.y } : null;
          })()
        : null;
    const r = stepShell(shell, track, target, dtMs);
    if (!r.alive) continue;
    if (r.bounced) work.events.push({ type: 'shellBounce', x: r.shell.x, y: r.shell.y });

    // Hit karts (owner immune for the first beat of a green's life).
    let hit = false;
    for (let i = 0; i < work.karts.length; i++) {
      const k = work.karts[i]!;
      if (k.finished) continue;
      const young = r.shell.kind === 'green' && GREEN_YOUNG_MS > GREEN_TTL_MS - r.shell.ttlMs;
      if (k.id === r.shell.owner && young) continue;
      const dx = k.body.x - r.shell.x;
      const dy = k.body.y - r.shell.y;
      const rad = KART_RADIUS + SHELL_RADIUS;
      if (dx * dx + dy * dy < rad * rad) {
        if (k.body.starMs > 0) {
          work.events.push({ type: 'shellBlocked', player: k.id });
        } else {
          spinKart(work, i, SPIN_MS_SHELL, r.shell.kind);
        }
        hit = true;
        break;
      }
    }
    if (!hit) next.push(r.shell);
  }
  work.shells = next;
}

const GREEN_YOUNG_MS = 450; // owner immune to their own fresh green

function stepBananas(work: Work): void {
  const next: BananaDrop[] = [];
  for (const banana of work.bananas) {
    let hit = false;
    for (let i = 0; i < work.karts.length; i++) {
      const k = work.karts[i]!;
      if (k.finished) continue;
      const dx = k.body.x - banana.x;
      const dy = k.body.y - banana.y;
      const rad = KART_RADIUS + BANANA_RADIUS;
      if (dx * dx + dy * dy < rad * rad) {
        if (k.body.starMs > 0) {
          hit = true; // a star kart mulches it
          break;
        }
        spinKart(work, i, SPIN_MS_BANANA, 'banana');
        hit = true;
        break;
      }
    }
    if (!hit) next.push(banana);
  }
  work.bananas = next;
}

function pickupBoxes(work: Work, state: State): void {
  const track = trackOf(state);
  const ranks = rankKarts(track, work.karts);
  for (let bi = 0; bi < track.itemBoxes.length; bi++) {
    if (work.boxRespawnAt[bi]! > work.now) continue;
    const box = track.itemBoxes[bi]!;
    for (let i = 0; i < work.karts.length; i++) {
      const k = work.karts[i]!;
      if (k.finished || k.item !== null) continue;
      const dx = k.body.x - box.x;
      const dy = k.body.y - box.y;
      const rad = KART_RADIUS + ITEM_BOX_RADIUS;
      if (dx * dx + dy * dy < rad * rad) {
        const place = ranks.indexOf(k.id) + 1;
        const item = rollItem(work.ctx.rng, place, work.karts.length);
        work.karts[i] = { ...k, item, itemRevealAt: work.now + ITEM_REVEAL_MS };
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
    if (k.finished) continue;
    const arc = arcAt(track, k.body.trackIdx, k.body.x, k.body.y);
    const nextCp = checkpointArc(track, k.cpCount % CHECKPOINT_COUNT);
    const dist = Math.min(arcAhead(track, arc, nextCp), arcAhead(track, nextCp, arc));
    if (dist > CHECKPOINT_MARGIN) continue;
    const cpCount = k.cpCount + 1;
    work.karts[i] = { ...k, cpCount };
    const lapBefore = lapOf(k.cpCount, state.laps);
    const lapAfter = lapOf(cpCount, state.laps);
    if (cpCount >= finishCpCount(state.laps)) {
      markFinished(work, i, state, false);
    } else if (lapAfter > lapBefore) {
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

function useItem(state: State, idx: number, ctx: EngineCtx): ActionResult<State> {
  const k = state.karts[idx]!;
  if (k.finished || k.item === null || ctx.now < k.itemRevealAt || k.body.spinMs > 0) {
    return { state }; // silent no-op — mashing the button is normal
  }
  const work = makeWork(state, ctx);
  const track = trackOf(state);
  const kart = work.karts[idx]!;
  const item = kart.item!;
  work.karts[idx] = { ...kart, item: null };
  work.events.push({ type: 'useItem', player: kart.id, item });

  switch (item) {
    case 'mushroom': {
      const body = kart.body;
      work.karts[idx] = {
        ...work.karts[idx]!,
        body: { ...body, boostMs: Math.max(body.boostMs, MUSHROOM_BOOST_MS) },
      };
      work.events.push({ type: 'boost', player: kart.id, source: 'mushroom' });
      break;
    }
    case 'green': {
      const b = kart.body;
      work.shells.push({
        id: work.nextId++,
        kind: 'green',
        x: b.x + Math.cos(b.heading) * (KART_RADIUS + SHELL_RADIUS + 4),
        y: b.y + Math.sin(b.heading) * (KART_RADIUS + SHELL_RADIUS + 4),
        dir: b.heading,
        ttlMs: GREEN_TTL_MS,
        owner: kart.id,
        bounces: 0,
        targetId: null,
        trackIdx: b.trackIdx,
      });
      break;
    }
    case 'red': {
      const order = rankedIds(state);
      const myRank = order.indexOf(kart.id);
      const targetId = myRank > 0 ? order[myRank - 1]! : null;
      const b = kart.body;
      work.shells.push({
        id: work.nextId++,
        kind: 'red',
        x: b.x + Math.cos(b.heading) * (KART_RADIUS + SHELL_RADIUS + 4),
        y: b.y + Math.sin(b.heading) * (KART_RADIUS + SHELL_RADIUS + 4),
        dir: b.heading,
        ttlMs: RED_TTL_MS,
        owner: kart.id,
        bounces: 0,
        targetId,
        trackIdx: b.trackIdx,
      });
      break;
    }
    case 'banana': {
      const b = kart.body;
      work.bananas.push({
        id: work.nextId++,
        x: b.x - Math.cos(b.heading) * (KART_RADIUS + BANANA_RADIUS + 6),
        y: b.y - Math.sin(b.heading) * (KART_RADIUS + BANANA_RADIUS + 6),
        owner: kart.id,
      });
      break;
    }
    case 'star': {
      const body = kart.body;
      work.karts[idx] = { ...work.karts[idx]!, body: { ...body, starMs: STAR_MS } };
      work.events.push({ type: 'star', player: kart.id });
      break;
    }
    case 'lightning': {
      for (let i = 0; i < work.karts.length; i++) {
        if (i === idx) continue;
        const other = work.karts[i]!;
        if (other.finished || other.body.starMs > 0) continue;
        spinKart(work, i, SPIN_MS_LIGHTNING, 'lightning');
        const shocked = work.karts[i]!;
        work.karts[i] = {
          ...shocked,
          body: { ...shocked.body, shrinkMs: SHRINK_MS_LIGHTNING },
        };
      }
      work.events.push({ type: 'lightning', player: kart.id });
      break;
    }
  }
  return { state: finalize(state, work), events: work.events };
}

// ── Views ──────────────────────────────────────────────────────────────────

const round1 = (v: number): number => Math.round(v * 10) / 10;
const round3 = (v: number): number => Math.round(v * 1000) / 1000;

function kartView(state: State, k: KartState, livePlace: number): KartView {
  return {
    id: k.id,
    name: k.name,
    seat: k.seat,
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
    offroad: k.body.offroad,
    item: k.item,
    itemRevealed: k.item !== null && state.clock >= k.itemRevealAt,
    lap: lapOf(k.cpCount, state.laps),
    place: k.finished ? k.place : livePlace,
    finished: k.finished,
    finishMs: k.finishMs,
    dnf: k.dnf,
    nextCpIdx: trackOf(state).checkpoints[k.cpCount % CHECKPOINT_COUNT]!,
  };
}

// ── Engine ─────────────────────────────────────────────────────────────────

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'karts',
    name: 'Parlour Karts',
    tagline: 'Drift, boost, and shell your friends across the line.',
    minPlayers: 1,
    maxPlayers: 8,
    supportsSpectators: true,
    tickIntervalMs: 50,
  },

  init(players: GamePlayer[], ctx: EngineCtx): State {
    const trackId = ctx.rng.pick(TRACK_IDS);
    const track = TRACKS[trackId];
    const ordered = players.slice().sort((a, b) => a.seat - b.seat);
    const karts: KartState[] = ordered.map((gp, i) => {
      const slot = startSlot(track, i);
      const trackIdx = 0;
      const body = bodyAt(slot.x, slot.y, slot.heading, trackIdx);
      return {
        id: gp.id,
        name: gp.name,
        seat: gp.seat,
        body: { ...body, trackIdx: bodyIdx(track, body) },
        input: IDLE_INPUT,
        item: null,
        itemRevealAt: 0,
        cpCount: 0,
        finished: false,
        finishMs: null,
        dnf: false,
        place: 0,
      };
    });
    return {
      trackId,
      laps: track.laps,
      karts,
      shells: [],
      bananas: [],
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
    if (action.type === 'useItem') {
      if (ctx.now < state.goAt) return { state };
      return useItem(state, idx, ctx);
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
        k.input.throttle ? { ...k, body: { ...k.body, boostMs: ROCKET_BOOST_MS } } : k,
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
      stepBananas(work);
    }
    pickupBoxes(work, state);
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
      bananas: state.bananas.map((b) => ({ id: b.id, x: round1(b.x), y: round1(b.y) })),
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
      return {
        phase: 'ended',
        winners: state.winner ? [state.winner] : [],
        summary: winner ? `${winner.name} takes the chequered flag` : 'Race over',
      };
    }
    return { phase: 'active' };
  },
};

/** Nearest-sample for a fresh grid body (no hint yet — full scan). */
function bodyIdx(track: Track, body: KartBody): number {
  return nearestSampleIndex(track, body.x, body.y);
}
