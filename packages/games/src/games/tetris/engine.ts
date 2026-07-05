import type {
  ActionResult,
  EngineCtx,
  GameEngine,
  GameEvent,
  GamePlayer,
  GameStatus,
  PlayerId,
  Rng,
} from '@parlour/shared';
import { IllegalActionError } from '@parlour/shared';

import type { Board } from './field.js';
import {
  WIDTH,
  addGarbage,
  clearLines,
  collides,
  dropY,
  emptyBoard,
  fullyHidden,
  isBoardEmpty,
  lockPiece,
  tryRotate,
} from './field.js';
import type { Piece, PieceKind, Rot } from './pieces.js';
import { PIECES, cells, spawn } from './pieces.js';

// ── Tuning (all from docs/games/tetris.md) ─────────────────────────────────
const GRAVITY_START_MS = 800;
const GRAVITY_FLOOR_MS = 80;
const GRAVITY_FACTOR = 0.85;
const SPEEDUP_INTERVAL_MS = 30_000;
const LOCK_DELAY_MS = 500;
const MAX_LOCK_RESETS = 15;
const QUEUE_SIZE = 5;
const PERFECT_CLEAR_BONUS = 6;
/**
 * Finale beat: once the match is decided the state freezes (`ended` is true,
 * further actions are rejected, and views show the result banner / KO stamps /
 * final standings), but {@link engine.status} keeps reporting 'active' for
 * this long so the shell doesn't tear the board down before anyone sees the
 * finale. Without it the deciding KO and the teardown land in the same
 * broadcast and the in-game result UI can never render.
 */
const FINALE_LINGER_MS = 2500;
/** Garbage rows sent per line-clear count (before combo/b2b/pc bonuses). */
const LINE_ATTACK: Readonly<Record<number, number>> = { 0: 0, 1: 0, 2: 1, 3: 2, 4: 4 };

/** Inputs to the garbage formula for a single lock that cleared lines. */
export interface ClearContext {
  /** Lines cleared this lock (0–4). */
  readonly lines: number;
  /** 1-based count of consecutive clears including this one. */
  readonly combo: number;
  /** Whether the previous clear was a tetris (arms back-to-back). */
  readonly b2b: boolean;
  /** Whether the board is empty after this clear. */
  readonly perfect: boolean;
}

/**
 * Guideline garbage rows sent for a clear: base by line count, +1 back-to-back
 * tetris, +1 per combo step ≥ 2, +6 perfect clear.
 */
export function attackRows(c: ClearContext): number {
  if (c.lines <= 0) return 0;
  return (
    (LINE_ATTACK[c.lines] ?? 0) +
    (c.lines === 4 && c.b2b ? 1 : 0) +
    Math.max(0, c.combo - 1) +
    (c.perfect ? PERFECT_CLEAR_BONUS : 0)
  );
}

/** Gravity interval (ms/row) for elapsed game time; ×0.85 per 30s, floor 80ms. */
export function gravityIntervalMs(elapsedMs: number): number {
  const level = Math.max(0, Math.floor(elapsedMs / SPEEDUP_INTERVAL_MS));
  return Math.max(GRAVITY_FLOOR_MS, GRAVITY_START_MS * Math.pow(GRAVITY_FACTOR, level));
}

// ── Public state / action / view types ─────────────────────────────────────

/** A pending batch of garbage: `rows` lines sharing one `hole`, sent by `from`. */
export interface GarbageBatch {
  readonly rows: number;
  readonly hole: number;
  readonly from: PlayerId;
}

/** One player's complete Tetris state within a match. */
export interface PlayerState {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  /** 22×10 playfield (rows 0–1 hidden). */
  readonly board: Board;
  /** The falling piece, or `null` once the player is out. */
  readonly active: Piece | null;
  readonly hold: PieceKind | null;
  /** False after a hold until the next piece locks (hold once per drop). */
  readonly canHold: boolean;
  /** Upcoming pieces (>= 5 visible), drawn ahead of `bag`. */
  readonly queue: readonly PieceKind[];
  /** Remaining pieces in the current 7-bag. */
  readonly bag: readonly PieceKind[];
  /** Incoming garbage awaiting the next lock (visible meter). */
  readonly garbageQueue: readonly GarbageBatch[];
  /** Lines cleared — the royale score. */
  readonly lines: number;
  /** Opponents knocked out by this player's garbage. */
  readonly kos: number;
  /** Consecutive line-clearing locks (0 = no active combo). */
  readonly combo: number;
  /** True while the last clear was a tetris (arms the back-to-back bonus). */
  readonly b2b: boolean;
  readonly alive: boolean;
  /** Reference timestamp gravity is measured from (jitter-robust). */
  readonly fallTimerAt: number;
  /** When grounded, the ms deadline to lock; `null` while airborne. */
  readonly lockDeadline: number | null;
  /** Lock-delay resets used by this piece (capped at {@link MAX_LOCK_RESETS}). */
  readonly lockResets: number;
}

/** Whole-match state. Plain data — JSON-serializable and structurally shared. */
export interface State {
  readonly players: readonly PlayerState[];
  readonly startedAt: number;
  /** Last observed `ctx.now`; drives the view's clock/speed readout. */
  readonly clock: number;
  /** Player ids in the order they were eliminated (first out first). */
  readonly eliminationOrder: readonly PlayerId[];
  /** True from the instant the match is decided (actions rejected, finale UI shown). */
  readonly ended: boolean;
  /** Clock at which the match was decided; drives the {@link FINALE_LINGER_MS} beat. */
  readonly endedAt: number | null;
  readonly winner: PlayerId | null;
}

/** Every discrete input a living player may send. */
export type Action =
  | { type: 'left' }
  | { type: 'right' }
  | { type: 'softDrop' }
  | { type: 'hardDrop' }
  | { type: 'rotateCw' }
  | { type: 'rotateCcw' }
  | { type: 'hold' };

/** The active piece as rendered for its owner. */
export interface ActivePieceView {
  readonly kind: PieceKind;
  readonly x: number;
  readonly y: number;
  readonly rot: Rot;
  readonly cells: readonly (readonly [number, number])[];
  /** Row the piece would hard-drop to (ghost preview). */
  readonly ghostY: number;
}

/** The viewer's own detailed field. */
export interface SelfField {
  readonly board: readonly string[];
  readonly active: ActivePieceView | null;
  readonly hold: PieceKind | null;
  readonly canHold: boolean;
  readonly next: readonly PieceKind[];
  readonly incoming: number;
  readonly lines: number;
  readonly kos: number;
  readonly alive: boolean;
}

/** A compressed opponent field. */
export interface OpponentField {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  readonly board: readonly string[];
  readonly alive: boolean;
  readonly incoming: number;
  readonly lines: number;
  readonly kos: number;
}

/** A player's rank line in the standings table. */
export interface Standing {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
  readonly place: number;
  readonly alive: boolean;
}

/** Redacted per-viewer render model (see {@link GameEngine.view}). */
export interface View {
  /** The viewer's own field, or `null` for spectators. */
  readonly you: SelfField | null;
  readonly opponents: readonly OpponentField[];
  readonly speedLevel: number;
  readonly timeMs: number;
  readonly standings: readonly Standing[];
  readonly ended: boolean;
  readonly winner: PlayerId | null;
}

// ── Randomizer (7-bag) ─────────────────────────────────────────────────────

function drawPiece(bag: readonly PieceKind[], rng: Rng): { kind: PieceKind; bag: readonly PieceKind[] } {
  const b = bag.length === 0 ? rng.shuffle(PIECES) : bag;
  return { kind: b[0]!, bag: b.slice(1) };
}

function refill(
  queue: readonly PieceKind[],
  bag: readonly PieceKind[],
  rng: Rng,
): { queue: readonly PieceKind[]; bag: readonly PieceKind[] } {
  const q = queue.slice();
  let b = bag;
  while (q.length < QUEUE_SIZE) {
    const d = drawPiece(b, rng);
    q.push(d.kind);
    b = d.bag;
  }
  return { queue: q, bag: b };
}

// ── Timing helpers ─────────────────────────────────────────────────────────

function gravityMs(state: State, now: number): number {
  return gravityIntervalMs(now - state.startedAt);
}

function isGrounded(board: Board, piece: Piece): boolean {
  return collides(board, { ...piece, y: piece.y + 1 });
}

/**
 * Apply lock-delay bookkeeping after a successful player move/rotate. Airborne
 * → clear the deadline; grounded → reset it (up to the reset cap).
 */
function afterMove(pp: PlayerState, now: number): PlayerState {
  if (!pp.active || !isGrounded(pp.board, pp.active)) {
    return pp.lockDeadline === null ? pp : { ...pp, lockDeadline: null };
  }
  if (pp.lockResets < MAX_LOCK_RESETS) {
    return { ...pp, lockDeadline: now + LOCK_DELAY_MS, lockResets: pp.lockResets + 1 };
  }
  // Reset cap reached: keep the standing deadline (or seed one if none yet).
  return pp.lockDeadline === null ? { ...pp, lockDeadline: now + LOCK_DELAY_MS } : pp;
}

// ── Mutation scratchpad ────────────────────────────────────────────────────
// Locks can touch several players (garbage, KOs), so lock/tick logic works
// against a shallow-cloned players array; untouched players keep their refs.

interface Work {
  players: PlayerState[];
  eliminationOrder: PlayerId[];
  events: GameEvent[];
  rng: Rng;
  now: number;
}

function makeWork(state: State, ctx: EngineCtx): Work {
  return {
    players: state.players.slice(),
    eliminationOrder: state.eliminationOrder.slice(),
    events: [],
    rng: ctx.rng,
    now: ctx.now,
  };
}

function replacePlayer(state: State, idx: number, pp: PlayerState, now: number): State {
  const players = state.players.slice();
  players[idx] = pp;
  return { ...state, players, clock: now };
}

function eliminate(work: Work, idx: number, by: PlayerId | undefined): void {
  const pp = work.players[idx]!;
  if (!pp.alive) return;
  work.players[idx] = { ...pp, alive: false, active: null };
  work.eliminationOrder.push(pp.id);
  if (by !== undefined) {
    const bIdx = work.players.findIndex((p) => p.id === by);
    const killer = bIdx === -1 ? undefined : work.players[bIdx]!;
    if (killer && killer.alive) {
      work.players[bIdx] = { ...killer, kos: killer.kos + 1 };
    }
    work.events.push({ type: 'ko', player: pp.id, by });
  } else {
    work.events.push({ type: 'ko', player: pp.id });
  }
}

/** Drop the oldest `amount` rows from a garbage queue (partial batches split). */
function drainQueue(queue: readonly GarbageBatch[], amount: number): readonly GarbageBatch[] {
  const out: GarbageBatch[] = [];
  let rem = amount;
  for (const b of queue) {
    if (rem <= 0) {
      out.push(b);
    } else if (b.rows <= rem) {
      rem -= b.rows;
    } else {
      out.push({ ...b, rows: b.rows - rem });
      rem = 0;
    }
  }
  return out;
}

/** Give player `idx` their next piece; block-out eliminates them. */
function spawnNext(work: Work, idx: number): void {
  const pp = work.players[idx]!;
  const kind = pp.queue[0]!;
  const r = refill(pp.queue.slice(1), pp.bag, work.rng);
  const piece = spawn(kind);
  const base: PlayerState = { ...pp, queue: r.queue, bag: r.bag, canHold: true };
  if (collides(pp.board, piece)) {
    work.players[idx] = { ...base, active: null };
    eliminate(work, idx, undefined);
    return;
  }
  work.players[idx] = {
    ...base,
    active: piece,
    fallTimerAt: work.now,
    lockDeadline: null,
    lockResets: 0,
  };
}

/**
 * Lock player `idx`'s active piece: stamp it, clear lines, resolve garbage
 * (cancel then apply), fire the outgoing attack, and spawn the next piece.
 * Handles all three top-out paths (lock-out, garbage overflow, block-out).
 */
function lockPlayer(work: Work, idx: number): void {
  const pp = work.players[idx]!;
  const active = pp.active;
  if (!active) return;

  let board = lockPiece(pp.board, active);

  // Lock-out: the whole piece came to rest in the hidden buffer.
  if (fullyHidden(active)) {
    work.players[idx] = { ...pp, board, active: null };
    eliminate(work, idx, undefined);
    return;
  }

  const { board: cleared, cleared: lines } = clearLines(board);
  board = cleared;
  const perfect = lines > 0 && isBoardEmpty(board);

  let combo = pp.combo;
  let b2b = pp.b2b;
  let attack = 0;
  if (lines > 0) {
    combo = pp.combo + 1;
    attack = attackRows({ lines, combo, b2b: pp.b2b, perfect });
    b2b = lines === 4;
    work.events.push({ type: 'clear', player: pp.id, lines });
  } else {
    combo = 0; // b2b survives a non-clearing lock
  }

  // Counter-attack: outgoing cancels queued incoming 1:1.
  let queue = pp.garbageQueue;
  const incoming = queue.reduce((s, b) => s + b.rows, 0);
  if (attack > 0 && incoming > 0) {
    const cancel = Math.min(attack, incoming);
    attack -= cancel;
    queue = drainQueue(queue, cancel);
  }

  // Remaining incoming garbage lands on this lock.
  let overflow = false;
  let killer: PlayerId | undefined;
  for (const batch of queue) {
    const g = addGarbage(board, batch.rows, batch.hole);
    board = g.board;
    if (g.overflow) {
      overflow = true;
      killer = batch.from;
    }
  }

  work.players[idx] = {
    ...pp,
    board,
    garbageQueue: [],
    lines: pp.lines + lines,
    combo,
    b2b,
  };

  if (overflow) {
    eliminate(work, idx, killer);
    return;
  }

  // Fire the surviving attack at a random living opponent (re-rolled each time).
  if (attack > 0) {
    const targets = work.players.filter((p) => p.alive && p.id !== pp.id);
    if (targets.length > 0) {
      const target = work.rng.pick(targets);
      const hole = work.rng.int(WIDTH);
      const tIdx = work.players.findIndex((p) => p.id === target.id);
      const tpp = work.players[tIdx]!;
      work.players[tIdx] = {
        ...tpp,
        garbageQueue: [...tpp.garbageQueue, { rows: attack, hole, from: pp.id }],
      };
      // Broadcast so every client can flash the arrow; `target` is a data
      // field (GameEvent.to is reserved for server-side delivery scoping).
      work.events.push({ type: 'attack', from: pp.id, target: target.id, rows: attack });
    }
  }

  spawnNext(work, idx);
}

/** Advance one player's gravity + lock-delay for the elapsed time. */
function stepGravity(work: Work, idx: number, gm: number): void {
  const pp = work.players[idx]!;
  if (!pp.alive || !pp.active) return;
  const now = work.now;

  let piece = pp.active;
  let fallTimerAt = pp.fallTimerAt;
  let moved = false;
  while (!collides(pp.board, { ...piece, y: piece.y + 1 }) && now - fallTimerAt >= gm) {
    piece = { ...piece, y: piece.y + 1 };
    fallTimerAt += gm;
    moved = true;
  }

  const grounded = collides(pp.board, { ...piece, y: piece.y + 1 });
  let lockDeadline = pp.lockDeadline;
  if (!grounded) {
    lockDeadline = null;
  } else if (lockDeadline === null) {
    lockDeadline = now + LOCK_DELAY_MS;
  }

  if (moved || lockDeadline !== pp.lockDeadline) {
    work.players[idx] = { ...pp, active: piece, fallTimerAt, lockDeadline };
  }

  if (grounded && lockDeadline !== null && now >= lockDeadline) {
    lockPlayer(work, idx);
  }
}

// ── Match resolution ───────────────────────────────────────────────────────

function simultaneousWinner(work: Work, prior: readonly PlayerId[]): PlayerId {
  const priorSet = new Set(prior);
  const lastBatch = work.eliminationOrder.filter((id) => !priorSet.has(id));
  const pool = lastBatch.length > 0 ? lastBatch : work.eliminationOrder;
  let best = work.players.find((p) => p.id === pool[0])!;
  for (const id of pool) {
    const p = work.players.find((x) => x.id === id)!;
    if (p.seat > best.seat) best = p; // earlier seat loses the tie
  }
  return best.id;
}

function finalize(state: State, work: Work): State {
  const alive = work.players.filter((p) => p.alive);
  let ended = false;
  let winner: PlayerId | null = null;
  if (work.players.length >= 2 && alive.length <= 1) {
    ended = true;
    winner = alive.length === 1 ? alive[0]!.id : simultaneousWinner(work, state.eliminationOrder);
  }
  return {
    players: work.players,
    startedAt: state.startedAt,
    clock: work.now,
    eliminationOrder: work.eliminationOrder,
    ended,
    endedAt: ended ? work.now : null,
    winner,
  };
}

// ── Action handlers ────────────────────────────────────────────────────────

function shift(state: State, idx: number, ctx: EngineCtx, dx: number): ActionResult<State> {
  const pp = state.players[idx]!;
  if (!pp.active) return { state };
  const moved: Piece = { ...pp.active, x: pp.active.x + dx };
  if (collides(pp.board, moved)) return { state };
  return { state: replacePlayer(state, idx, afterMove({ ...pp, active: moved }, ctx.now), ctx.now) };
}

function softDrop(state: State, idx: number, ctx: EngineCtx): ActionResult<State> {
  const pp = state.players[idx]!;
  if (!pp.active) return { state };
  const moved: Piece = { ...pp.active, y: pp.active.y + 1 };
  if (collides(pp.board, moved)) return { state };
  // Re-anchor gravity so the manual nudge and auto-gravity don't compound.
  const nudged = afterMove({ ...pp, active: moved, fallTimerAt: ctx.now }, ctx.now);
  return { state: replacePlayer(state, idx, nudged, ctx.now) };
}

function rotate(state: State, idx: number, ctx: EngineCtx, dir: 'cw' | 'ccw'): ActionResult<State> {
  const pp = state.players[idx]!;
  if (!pp.active) return { state };
  const rotated = tryRotate(pp.board, pp.active, dir);
  if (!rotated) return { state };
  return { state: replacePlayer(state, idx, afterMove({ ...pp, active: rotated }, ctx.now), ctx.now) };
}

function hardDrop(state: State, idx: number, ctx: EngineCtx): ActionResult<State> {
  const pp = state.players[idx]!;
  if (!pp.active) return { state };
  const work = makeWork(state, ctx);
  const cur = work.players[idx]!;
  work.players[idx] = { ...cur, active: { ...cur.active!, y: dropY(cur.board, cur.active!) } };
  lockPlayer(work, idx);
  return { state: finalize(state, work), events: work.events };
}

function hold(state: State, idx: number, ctx: EngineCtx): ActionResult<State> {
  const pp = state.players[idx]!;
  if (!pp.active || !pp.canHold) return { state };
  const work = makeWork(state, ctx);
  const cur = work.players[idx]!;
  const held = cur.active!.kind;

  let queue = cur.queue;
  let nextKind: PieceKind;
  if (cur.hold === null) {
    nextKind = queue[0]!;
    queue = queue.slice(1);
  } else {
    nextKind = cur.hold;
  }
  const r = refill(queue, cur.bag, work.rng);
  const piece = spawn(nextKind);
  const base: PlayerState = {
    ...cur,
    hold: held,
    canHold: false,
    queue: r.queue,
    bag: r.bag,
  };
  if (collides(cur.board, piece)) {
    work.players[idx] = { ...base, active: null };
    eliminate(work, idx, undefined);
    return { state: finalize(state, work), events: work.events };
  }
  work.players[idx] = {
    ...base,
    active: piece,
    fallTimerAt: work.now,
    lockDeadline: null,
    lockResets: 0,
  };
  return { state: finalize(state, work), events: work.events };
}

// ── View builders ──────────────────────────────────────────────────────────

function compress(board: Board): string[] {
  return board.map((row) => row.map((c) => c ?? '.').join(''));
}

function incomingRows(pp: PlayerState): number {
  return pp.garbageQueue.reduce((s, b) => s + b.rows, 0);
}

function activeView(pp: PlayerState): ActivePieceView | null {
  if (!pp.active) return null;
  return {
    kind: pp.active.kind,
    x: pp.active.x,
    y: pp.active.y,
    rot: pp.active.rot,
    cells: cells(pp.active),
    ghostY: dropY(pp.board, pp.active),
  };
}

function selfField(pp: PlayerState): SelfField {
  return {
    board: compress(pp.board),
    active: activeView(pp),
    hold: pp.hold,
    canHold: pp.canHold,
    next: pp.queue.slice(0, QUEUE_SIZE),
    incoming: incomingRows(pp),
    lines: pp.lines,
    kos: pp.kos,
    alive: pp.alive,
  };
}

function opponentField(pp: PlayerState): OpponentField {
  return {
    id: pp.id,
    name: pp.name,
    seat: pp.seat,
    board: compress(pp.board),
    alive: pp.alive,
    incoming: incomingRows(pp),
    lines: pp.lines,
    kos: pp.kos,
  };
}

function standingsOf(state: State): Standing[] {
  const byId = new Map(state.players.map((p) => [p.id, p]));
  const winnerId = state.ended ? state.winner : null;
  const alive = state.players
    .filter((p) => p.alive && p.id !== winnerId)
    .sort((a, b) => b.lines - a.lines || a.seat - b.seat);
  const dead = state.eliminationOrder
    .slice()
    .reverse()
    .filter((id) => id !== winnerId)
    .map((id) => byId.get(id)!);
  const winnerP = winnerId ? byId.get(winnerId) : undefined;
  const ordered = [...(winnerP ? [winnerP] : []), ...alive, ...dead];
  return ordered.map((p, i) => ({ id: p.id, name: p.name, seat: p.seat, place: i + 1, alive: p.alive }));
}

// ── Engine ─────────────────────────────────────────────────────────────────

const KNOWN_ACTIONS = new Set<Action['type']>([
  'left',
  'right',
  'softDrop',
  'hardDrop',
  'rotateCw',
  'rotateCcw',
  'hold',
]);

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'tetris',
    name: 'Tetris Royale',
    tagline: 'Clear lines, bury rivals. Last stack standing.',
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    tickIntervalMs: 100,
  },

  init(players: GamePlayer[], ctx: EngineCtx): State {
    const now = ctx.now;
    const ordered = players.slice().sort((a, b) => a.seat - b.seat);
    const ps: PlayerState[] = ordered.map((gp) => {
      const first = drawPiece([], ctx.rng);
      const r = refill([], first.bag, ctx.rng);
      return {
        id: gp.id,
        name: gp.name,
        seat: gp.seat,
        board: emptyBoard(),
        active: spawn(first.kind),
        hold: null,
        canHold: true,
        queue: r.queue,
        bag: r.bag,
        garbageQueue: [],
        lines: 0,
        kos: 0,
        combo: 0,
        b2b: false,
        alive: true,
        fallTimerAt: now,
        lockDeadline: null,
        lockResets: 0,
      };
    });
    return {
      players: ps,
      startedAt: now,
      clock: now,
      eliminationOrder: [],
      ended: false,
      endedAt: null,
      winner: null,
    };
  },

  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx): ActionResult<State> {
    if (state.ended) throw new IllegalActionError('the match has ended');
    const idx = state.players.findIndex((p) => p.id === player);
    if (idx === -1) throw new IllegalActionError(`unknown player: ${player}`);
    if (!KNOWN_ACTIONS.has((action as { type: Action['type'] }).type)) {
      throw new IllegalActionError(`malformed action: ${JSON.stringify(action)}`);
    }
    if (!state.players[idx]!.alive) throw new IllegalActionError('player is out');

    switch (action.type) {
      case 'left':
        return shift(state, idx, ctx, -1);
      case 'right':
        return shift(state, idx, ctx, 1);
      case 'softDrop':
        return softDrop(state, idx, ctx);
      case 'rotateCw':
        return rotate(state, idx, ctx, 'cw');
      case 'rotateCcw':
        return rotate(state, idx, ctx, 'ccw');
      case 'hardDrop':
        return hardDrop(state, idx, ctx);
      case 'hold':
        return hold(state, idx, ctx);
      default:
        throw new IllegalActionError(`malformed action: ${JSON.stringify(action)}`);
    }
  },

  tick(state: State, ctx: EngineCtx): ActionResult<State> | null {
    if (state.ended) {
      // Finale beat: the decided board stays on screen; only the clock
      // advances until status() flips to 'ended' and the shell tears down.
      if (ctx.now <= state.clock) return null;
      return { state: { ...state, clock: ctx.now } };
    }
    const work = makeWork(state, ctx);
    const gm = gravityMs(state, ctx.now);
    let changed = false;
    for (let idx = 0; idx < work.players.length; idx++) {
      const before = work.players[idx]!;
      if (!before.alive || !before.active) continue;
      stepGravity(work, idx, gm);
      if (work.players[idx] !== before) changed = true;
    }
    if (!changed) return null;
    return { state: finalize(state, work), events: work.events };
  },

  view(state: State, viewer: PlayerId | null): View {
    const timeMs = Math.max(0, state.clock - state.startedAt);
    const speedLevel = Math.floor(timeMs / SPEEDUP_INTERVAL_MS);
    const selfIdx = viewer === null ? -1 : state.players.findIndex((p) => p.id === viewer);
    const you = selfIdx === -1 ? null : selfField(state.players[selfIdx]!);
    const opponents = state.players.filter((_, i) => i !== selfIdx).map(opponentField);
    return {
      you,
      opponents,
      speedLevel,
      timeMs,
      standings: standingsOf(state),
      ended: state.ended,
      winner: state.winner,
    };
  },

  status(state: State): GameStatus {
    const lingered =
      state.ended && state.endedAt !== null && state.clock - state.endedAt >= FINALE_LINGER_MS;
    if (lingered) {
      const winnerP = state.winner ? state.players.find((p) => p.id === state.winner) : undefined;
      return {
        phase: 'ended',
        winners: state.winner ? [state.winner] : [],
        summary: winnerP ? `${winnerP.name} wins` : 'Draw',
      };
    }
    return { phase: 'active' };
  },
};
