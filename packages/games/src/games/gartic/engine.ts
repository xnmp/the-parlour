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

// See docs/games/gartic.md for the full spec.
//
// The heart of the game is the album rotation formula: the album owned by
// seat `s` is worked on, during passing round `r` (r = 1..N-1), by seat
// `(s + r) % N`. Equivalently — and this is the direction the engine
// actually needs, since it must find *a seat's* assignment, not an album's
// worker — the player sitting in seat `p` works, during round `r`, on the
// album at index `(p - r) mod N`. Round 0 ("write") is the exception: every
// seat writes into its own album. See `assignedAlbum`.

const WRITE_DEADLINE_MS = 60_000;
const DRAW_DEADLINE_MS = 120_000;
const DESCRIBE_DEADLINE_MS = 60_000;
/**
 * How long the post-reveal album browse (the 'ended' phase) stays open
 * before the match actually closes. Seat 0 can close it early with a second
 * `finish` — the same early-advance pattern every timed round has.
 *
 * BUG FIX: status() used to report 'ended' the moment `finish` flipped the
 * phase, so the hub tore the match down in the same action and the browsable
 * ended view — which the spec ("ended: everything") and the web UI's
 * EndedPhase both define — never reached players. The 'ended' phase is now
 * an active, timed epilogue; only `closed` (early close by seat 0, or this
 * deadline via tick) ends the match.
 */
const ENDED_BROWSE_MS = 60_000;
const MAX_STROKES = 300;
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;

/** Auto-fill prompts used when a player misses the write-phase deadline. */
export const DEFAULT_PROMPTS = [
  'a duel at dawn',
  'regret',
  'three raccoons in a trenchcoat',
  'the last slice of pizza',
  'a haunted vending machine',
  'my landlord, probably',
] as const;

/** Placeholder caption used when a player misses the describe-phase deadline. */
const SPEECHLESS = '(speechless)';

/** A point on the 960x540 drawing canvas; integer pixel coordinates. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * One resolved (already-committed) drawing op: either an ordinary pen
 * stroke (`kind` absent) or a flood fill (`kind: 'fill'`, exactly one seed
 * point) — mirrors the shared web canvas op model (`lib/strokes.ts`'s
 * `Stroke`), minus the 'undo'/'clear' sentinels, which never reach storage.
 */
export interface DrawStroke {
  /** Absent means an ordinary paint stroke. */
  readonly kind?: 'fill';
  readonly color: string;
  readonly size: number;
  readonly points: readonly Point[];
}

/**
 * What a client sends for a drawing submission: a mix of concrete strokes
 * (or fills) and the 'undo' / 'clear' sentinels produced by the drawing UI's
 * undo stack. The engine resolves these into a flat, validated `DrawStroke[]`
 * before storing anything (see `resolveStrokes`) — album content never
 * contains sentinels or unvalidated points. Undo/clear apply uniformly to
 * strokes and fills alike: undo pops whichever op landed last.
 */
export type StrokeInput = DrawStroke | 'undo' | 'clear';

/** One chain entry: the starting prompt, or a later caption. */
export interface TextItem {
  readonly kind: 'text';
  readonly author: PlayerId;
  readonly text: string;
}

/** One chain entry: a drawing responding to the previous text item. */
export interface DrawingItem {
  readonly kind: 'drawing';
  readonly author: PlayerId;
  readonly strokes: readonly DrawStroke[];
}

/** A single entry in an album's chain. */
export type AlbumItem = TextItem | DrawingItem;

/** Match phases, in the order the game moves through them. */
export type Phase = 'write' | 'draw' | 'describe' | 'reveal' | 'ended';

/**
 * Position of the host's reveal pointer. `album` is the index of the album
 * currently being (or about to be) revealed; `step` is how many of that
 * album's items have been shown so far. Once `album === players.length`,
 * every album has been fully revealed and only `finish` remains legal.
 */
export interface RevealCursor {
  readonly album: number;
  readonly step: number;
}

/**
 * Gartic Phone engine state.
 *
 * `albums[s]` is the chain owned by seat `s`. Every album grows by exactly
 * one item per round and ends up with exactly `players.length` items once
 * the passing rounds finish. `submitted` tracks who has acted this round
 * (reset at the start of every round). `reveal` is null until the reveal
 * phase begins.
 */
export interface State {
  readonly phase: Phase;
  /** Seat-ordered: `players[i].seat === i`. */
  readonly players: readonly GamePlayer[];
  /** 0 = write phase; 1..players.length-1 = passing rounds; beyond = reveal. */
  readonly round: number;
  /**
   * ms-epoch deadline for the current round; null in reveal. During 'ended'
   * it is the album-browse auto-close deadline (null once closed).
   */
  readonly deadline: number | null;
  readonly albums: readonly (readonly AlbumItem[])[];
  /** Ids of players who have acted this round. */
  readonly submitted: readonly PlayerId[];
  readonly reveal: RevealCursor | null;
  /** True once the ended-phase album browse is over — the terminal state. */
  readonly closed: boolean;
}

/** Actions accepted by the Gartic Phone engine. */
export type Action =
  /** Write phase (your starting prompt) or describe phase (your caption). */
  | { readonly type: 'submitText'; readonly text: string }
  /** Draw phase: your drawing of the previous text item. */
  | { readonly type: 'submitDrawing'; readonly strokes: readonly StrokeInput[] }
  /** Reveal phase, seat 0 only: reveal the next chain item. */
  | { readonly type: 'revealNext' }
  /**
   * Seat 0 only. In the reveal phase (once fully revealed): roll the
   * credits — open the album-browse epilogue. In the 'ended' phase: close
   * the browse early and end the match.
   */
  | { readonly type: 'finish' };

/**
 * Per-viewer projection of `State`.
 *
 * Write/draw/describe views carry only the viewer's own assignment — every
 * other album is invisible until its turn in the reveal. The reveal view
 * exposes chain items only up to the current cursor, so future steps and
 * unstarted albums stay spoiler-free.
 */
export type View =
  | {
      readonly phase: 'write';
      readonly round: number;
      readonly deadline: number;
      /** Display names of players who have submitted this round. */
      readonly submitted: readonly string[];
      readonly yourSubmitted: boolean;
    }
  | {
      readonly phase: 'draw';
      readonly round: number;
      readonly deadline: number;
      /** The previous text you must draw; null for spectators. */
      readonly assignment: { readonly text: string } | null;
      readonly submitted: readonly string[];
      readonly yourSubmitted: boolean;
    }
  | {
      readonly phase: 'describe';
      readonly round: number;
      readonly deadline: number;
      /** The previous drawing you must caption; null for spectators. */
      readonly assignment: { readonly strokes: readonly DrawStroke[] } | null;
      readonly submitted: readonly string[];
      readonly yourSubmitted: boolean;
    }
  | {
      readonly phase: 'reveal';
      readonly cursor: RevealCursor;
      /** Seat 0's id — the "projectionist" who drives the reveal. */
      readonly driver: PlayerId;
      /** Albums, redacted: full chains before the cursor, partial at it, empty after. */
      readonly albums: readonly (readonly AlbumItem[])[];
    }
  | {
      readonly phase: 'ended';
      readonly albums: readonly (readonly AlbumItem[])[];
    };

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

/** Which album seat `seat` works on during `round` (0 = write, own album). */
function assignedAlbum(round: number, seat: number, playerCount: number): number {
  if (round === 0) return seat;
  return (((seat - round) % playerCount) + playerCount) % playerCount;
}

function requirePlayer(state: State, playerId: PlayerId): GamePlayer {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) throw new IllegalActionError(`gartic: unknown player '${playerId}'`);
  return player;
}

function requireSeat(state: State, seat: number): GamePlayer {
  const player = state.players.find((p) => p.seat === seat);
  if (!player) throw new Error(`gartic: no player seated at ${seat}`);
  return player;
}

function albumAt(albums: readonly (readonly AlbumItem[])[], index: number): readonly AlbumItem[] {
  const chain = albums[index];
  if (!chain) throw new Error(`gartic: no album at index ${index}`);
  return chain;
}

function itemAt(chain: readonly AlbumItem[], index: number): AlbumItem {
  const item = chain[index];
  if (!item) throw new Error(`gartic: no chain item at index ${index}`);
  return item;
}

function asText(item: AlbumItem): TextItem {
  if (item.kind !== 'text') throw new Error('gartic: expected a text chain item');
  return item;
}

function asDrawing(item: AlbumItem): DrawingItem {
  if (item.kind !== 'drawing') throw new Error('gartic: expected a drawing chain item');
  return item;
}

function requireDeadline(state: State): number {
  if (state.deadline === null) throw new Error('gartic: expected a deadline to be set');
  return state.deadline;
}

/** Only 'write' | 'draw' | 'describe' rounds ever need auto-fill/rotation. */
function assertRoundPhase(phase: Phase): 'write' | 'draw' | 'describe' {
  if (phase === 'reveal' || phase === 'ended') {
    throw new Error(`gartic: no active round during '${phase}'`);
  }
  return phase;
}

function appendItem(
  albums: readonly (readonly AlbumItem[])[],
  index: number,
  item: AlbumItem,
): readonly (readonly AlbumItem[])[] {
  return albums.map((chain, i) => (i === index ? [...chain, item] : chain));
}

function validatePoint(point: unknown): Point {
  if (typeof point !== 'object' || point === null) {
    throw new IllegalActionError('gartic: malformed stroke point');
  }
  const { x, y } = point as Point;
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    throw new IllegalActionError('gartic: stroke points must have integer x/y');
  }
  if (x < 0 || x > CANVAS_WIDTH || y < 0 || y > CANVAS_HEIGHT) {
    throw new IllegalActionError(
      `gartic: stroke points must be within ${CANVAS_WIDTH}x${CANVAS_HEIGHT}`,
    );
  }
  return { x, y };
}

function validateStroke(stroke: unknown): DrawStroke {
  if (typeof stroke !== 'object' || stroke === null) {
    throw new IllegalActionError('gartic: malformed stroke');
  }
  const { kind, color, size, points } = stroke as DrawStroke;
  if (kind !== undefined && kind !== 'fill') {
    throw new IllegalActionError(`gartic: unknown stroke kind '${String(kind)}'`);
  }
  if (typeof color !== 'string' || typeof size !== 'number' || !Array.isArray(points)) {
    throw new IllegalActionError('gartic: malformed stroke');
  }
  const validPoints = points.map(validatePoint);
  if (kind === 'fill') {
    // A fill is a flood fill seeded at exactly one point — never a multi-point path.
    if (validPoints.length !== 1) {
      throw new IllegalActionError('gartic: a fill op must have exactly one point');
    }
    return { kind: 'fill', color, size, points: validPoints };
  }
  if (validPoints.length === 0) {
    throw new IllegalActionError('gartic: stroke must have at least one point');
  }
  return { color, size, points: validPoints };
}

/**
 * Resolves a client-submitted strokes payload — a mix of concrete strokes
 * and 'undo' / 'clear' sentinels from the drawing UI's undo stack — into a
 * flat, validated array of committed strokes (mirrors drawasaurus's
 * undo/clear handling; stored album content never contains sentinels).
 */
function resolveStrokes(input: readonly unknown[]): readonly DrawStroke[] {
  let resolved: DrawStroke[] = [];
  for (const entry of input) {
    if (entry === 'clear') {
      resolved = [];
    } else if (entry === 'undo') {
      resolved = resolved.slice(0, -1);
    } else {
      resolved = [...resolved, validateStroke(entry)];
    }
  }
  if (resolved.length > MAX_STROKES) {
    throw new IllegalActionError(`gartic: drawing exceeds ${MAX_STROKES} strokes`);
  }
  return resolved;
}

function autoFillItem(
  phase: 'write' | 'draw' | 'describe',
  author: PlayerId,
  ctx: EngineCtx,
): AlbumItem {
  if (phase === 'write') return { kind: 'text', author, text: ctx.rng.pick(DEFAULT_PROMPTS) };
  if (phase === 'draw') return { kind: 'drawing', author, strokes: [] };
  return { kind: 'text', author, text: SPEECHLESS };
}

/**
 * Ends the current round: auto-fills anyone who hasn't submitted, appends
 * everything into the right albums, and advances to the next round/phase —
 * or into the reveal once the last passing round is done.
 */
function completeRound(state: State, ctx: EngineCtx): ActionResult<State> {
  const n = state.players.length;
  const phase = assertRoundPhase(state.phase);
  let albums = state.albums;
  for (const player of state.players) {
    if (state.submitted.includes(player.id)) continue;
    const target = assignedAlbum(state.round, player.seat, n);
    albums = appendItem(albums, target, autoFillItem(phase, player.id, ctx));
  }

  const nextRound = state.round + 1;
  if (nextRound > n - 1) {
    const nextState: State = {
      ...state,
      phase: 'reveal',
      round: nextRound,
      deadline: null,
      albums,
      submitted: [],
      reveal: { album: 0, step: 0 },
    };
    return { state: nextState, events: [{ type: 'phase', phase: 'reveal', round: nextRound }] };
  }

  const nextPhase: Phase = nextRound % 2 === 1 ? 'draw' : 'describe';
  const deadlineMs = nextPhase === 'draw' ? DRAW_DEADLINE_MS : DESCRIBE_DEADLINE_MS;
  const nextState: State = {
    ...state,
    phase: nextPhase,
    round: nextRound,
    deadline: ctx.now + deadlineMs,
    albums,
    submitted: [],
  };
  return { state: nextState, events: [{ type: 'phase', phase: nextPhase, round: nextRound }] };
}

function maybeAdvance(state: State, ctx: EngineCtx): ActionResult<State> {
  if (state.submitted.length === state.players.length) return completeRound(state, ctx);
  return { state };
}

function applySubmitText(
  state: State,
  playerId: PlayerId,
  rawText: unknown,
  ctx: EngineCtx,
): ActionResult<State> {
  if (state.phase !== 'write' && state.phase !== 'describe') {
    throw new IllegalActionError(`gartic: submitText is not valid during '${state.phase}'`);
  }
  const author = requirePlayer(state, playerId);
  if (state.submitted.includes(playerId)) {
    throw new IllegalActionError('gartic: you have already submitted this round');
  }
  if (typeof rawText !== 'string') {
    throw new IllegalActionError('gartic: text must be a string');
  }
  const text = rawText.trim();
  if (text.length < 1 || text.length > 100) {
    throw new IllegalActionError('gartic: text must be 1-100 characters');
  }
  const target = assignedAlbum(state.round, author.seat, state.players.length);
  const item: TextItem = { kind: 'text', author: playerId, text };
  const withSubmission: State = {
    ...state,
    albums: appendItem(state.albums, target, item),
    submitted: [...state.submitted, playerId],
  };
  return maybeAdvance(withSubmission, ctx);
}

function applySubmitDrawing(
  state: State,
  playerId: PlayerId,
  strokesInput: unknown,
  ctx: EngineCtx,
): ActionResult<State> {
  if (state.phase !== 'draw') {
    throw new IllegalActionError(`gartic: submitDrawing is not valid during '${state.phase}'`);
  }
  const author = requirePlayer(state, playerId);
  if (state.submitted.includes(playerId)) {
    throw new IllegalActionError('gartic: you have already submitted this round');
  }
  if (!Array.isArray(strokesInput)) {
    throw new IllegalActionError('gartic: strokes must be an array');
  }
  const strokes = resolveStrokes(strokesInput);
  const target = assignedAlbum(state.round, author.seat, state.players.length);
  const item: DrawingItem = { kind: 'drawing', author: playerId, strokes };
  const withSubmission: State = {
    ...state,
    albums: appendItem(state.albums, target, item),
    submitted: [...state.submitted, playerId],
  };
  return maybeAdvance(withSubmission, ctx);
}

function applyRevealNext(state: State, playerId: PlayerId): ActionResult<State> {
  if (state.phase !== 'reveal') {
    throw new IllegalActionError(`gartic: revealNext is not valid during '${state.phase}'`);
  }
  const author = requirePlayer(state, playerId);
  if (author.seat !== 0) {
    throw new IllegalActionError('gartic: only seat 0 drives the reveal');
  }
  const n = state.players.length;
  const cursor = state.reveal ?? { album: 0, step: 0 };
  const revealed = cursor.album * n + cursor.step;
  if (revealed >= n * n) {
    throw new IllegalActionError('gartic: reveal is already complete; call finish');
  }
  const next = revealed + 1;
  const nextCursor: RevealCursor = { album: Math.floor(next / n), step: next % n };
  return {
    state: { ...state, reveal: nextCursor },
    events: [{ type: 'revealStep', album: nextCursor.album, step: nextCursor.step }],
  };
}

/** Terminal transition out of the ended-phase album browse. */
function closeMatch(state: State): State {
  return { ...state, closed: true, deadline: null };
}

function applyFinish(state: State, playerId: PlayerId, ctx: EngineCtx): ActionResult<State> {
  const author = requirePlayer(state, playerId);
  if (author.seat !== 0) {
    throw new IllegalActionError('gartic: only seat 0 drives the reveal');
  }
  if (state.phase === 'ended') {
    if (state.closed) {
      throw new IllegalActionError('gartic: the album is already closed');
    }
    return { state: closeMatch(state) };
  }
  if (state.phase !== 'reveal') {
    throw new IllegalActionError(`gartic: finish is not valid during '${state.phase}'`);
  }
  const n = state.players.length;
  const cursor = state.reveal ?? { album: 0, step: 0 };
  if (cursor.album * n + cursor.step < n * n) {
    throw new IllegalActionError('gartic: cannot finish before the last reveal step');
  }
  return {
    state: { ...state, phase: 'ended', deadline: ctx.now + ENDED_BROWSE_MS },
    events: [{ type: 'phase', phase: 'ended', round: state.round }],
  };
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'gartic',
    name: 'Gartic Phone',
    tagline: "Telephone, but the whispers are drawings.",
    minPlayers: 2,
    maxPlayers: 10,
    supportsSpectators: true,
    tickIntervalMs: 500,
  },
  init(players: GamePlayer[], ctx: EngineCtx): State {
    const seated = [...players].sort((a, b) => a.seat - b.seat);
    return {
      phase: 'write',
      players: seated,
      round: 0,
      deadline: ctx.now + WRITE_DEADLINE_MS,
      albums: seated.map(() => []),
      submitted: [],
      reveal: null,
      closed: false,
    };
  },
  applyAction(
    state: State,
    player: PlayerId,
    action: Action,
    ctx: EngineCtx,
  ): ActionResult<State> {
    switch (action.type) {
      case 'submitText':
        return applySubmitText(state, player, action.text, ctx);
      case 'submitDrawing':
        return applySubmitDrawing(state, player, action.strokes, ctx);
      case 'revealNext':
        return applyRevealNext(state, player);
      case 'finish':
        return applyFinish(state, player, ctx);
      default:
        throw new IllegalActionError(
          `gartic: unknown action type '${(action as { type: string }).type}'`,
        );
    }
  },
  tick(state: State, ctx: EngineCtx): ActionResult<State> | null {
    let current = state;
    const events: GameEvent[] = [];
    let changed = false;
    while (current.deadline !== null && ctx.now >= current.deadline) {
      if (current.phase === 'ended') {
        // Album-browse epilogue timed out — close the match for real.
        current = closeMatch(current);
        changed = true;
        continue;
      }
      const result = completeRound(current, ctx);
      current = result.state;
      if (result.events) events.push(...result.events);
      changed = true;
    }
    return changed ? { state: current, events } : null;
  },
  view(state: State, viewer: PlayerId | null): View {
    if (state.phase === 'ended') {
      return { phase: 'ended', albums: state.albums };
    }

    if (state.phase === 'reveal') {
      const cursor = state.reveal ?? { album: 0, step: 0 };
      const albums = state.albums.map((chain, i) => {
        if (i < cursor.album) return chain;
        if (i === cursor.album) return chain.slice(0, cursor.step);
        return [];
      });
      const driver = requireSeat(state, 0);
      return { phase: 'reveal', cursor, driver: driver.id, albums };
    }

    const n = state.players.length;
    const submittedNames = state.submitted
      .map((id) => state.players.find((p) => p.id === id)?.name)
      .filter((name): name is string => name !== undefined);
    const yourSubmitted = viewer !== null && state.submitted.includes(viewer);
    const deadline = requireDeadline(state);
    const viewerPlayer = viewer === null ? null : (state.players.find((p) => p.id === viewer) ?? null);

    if (state.phase === 'write') {
      return { phase: 'write', round: state.round, deadline, submitted: submittedNames, yourSubmitted };
    }

    if (state.phase === 'draw') {
      const assignment = viewerPlayer
        ? {
            text: asText(
              itemAt(
                albumAt(state.albums, assignedAlbum(state.round, viewerPlayer.seat, n)),
                state.round - 1,
              ),
            ).text,
          }
        : null;
      return {
        phase: 'draw',
        round: state.round,
        deadline,
        assignment,
        submitted: submittedNames,
        yourSubmitted,
      };
    }

    const assignment = viewerPlayer
      ? {
          strokes: asDrawing(
            itemAt(
              albumAt(state.albums, assignedAlbum(state.round, viewerPlayer.seat, n)),
              state.round - 1,
            ),
          ).strokes,
        }
      : null;
    return {
      phase: 'describe',
      round: state.round,
      deadline,
      assignment,
      submitted: submittedNames,
      yourSubmitted,
    };
  },
  status(state: State): GameStatus {
    // The 'ended' phase itself is the (still-active) album-browse epilogue;
    // the match only ends once it is closed. See ENDED_BROWSE_MS.
    if (state.phase !== 'ended' || !state.closed) return { phase: 'active' };
    return {
      phase: 'ended',
      winners: state.players.map((p) => p.id),
      summary: 'The telephone is broken beyond repair',
    };
  },
};
