import type { EngineCtx, GameEngine, GameEvent, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';
import { IllegalActionError } from '@parlour/shared';

import type { Color, Coord, Move, PieceKind, Square } from './board.js';
import {
  BOARD_SIZE,
  COLOR_INITIAL,
  COLOR_NAME,
  PIECE_LETTER,
  SEATS,
  at,
  createInitialBoard,
  key,
  kingSquare,
} from './board.js';
import type { EnPassantTarget } from './movegen.js';
import { boardAfterMove, isInCheck, legalMovesForColor } from './movegen.js';

// Re-export the domain types the UI and tests need.
export type { Color, Coord, Move, Piece, PieceKind, Square } from './board.js';

/** A record of a completed move, kept for the view's `lastMove`. */
export interface LastMove {
  color: Color;
  from: Coord;
  to: Coord;
  capture: boolean;
  promotion?: PieceKind;
  castle?: 'king' | 'queen';
  enPassant?: boolean;
}

/**
 * Full game state. JSON-serializable: the board is a flat 196-cell array
 * (index = y*14 + x), so it can be persisted or replayed verbatim.
 */
export interface State {
  /** 196 cells; corner cells are always null. */
  board: Square[];
  /** Whose turn it is (always a living army while the game is active). */
  turn: Color;
  /** Living armies, in seat order. */
  alive: Color[];
  /** Armies eliminated so far, earliest first. */
  eliminationOrder: Color[];
  /** The single most-recent double-step, available only to the next mover. */
  lastDoubleStep: EnPassantTarget | null;
  /** Algebraic-ish move log, e.g. "R:P(7,1)-(7,3)" or "B:O-O". */
  history: string[];
  /** The previous move, for highlighting; null before the first move. */
  lastMove: LastMove | null;
  /** Seat colour → player id, fixed for the match. */
  playerIds: Record<Color, PlayerId>;
}

/**
 * Player actions. `move` selects a from/to; `promotion` chooses the promoted
 * piece (defaults to queen) and is ignored for non-promoting moves.
 */
export type Action =
  | { type: 'move'; from: Coord; to: Coord; promotion?: PieceKind }
  | { type: 'resign' };

/** A board cell as seen by clients: piece kind/colour plus a gray flag. */
export interface ViewCell {
  kind: PieceKind;
  color: Color;
  /** True iff the owning army has been eliminated (frozen, capturable). */
  gray: boolean;
  hasMoved: boolean;
}

/** Redacted, JSON-serializable state for one viewer. Nothing is hidden here. */
export interface View {
  boardSize: number;
  /** 196 cells (index = y*14 + x); null for empty or corner cells. */
  board: (ViewCell | null)[];
  turn: Color;
  alive: Color[];
  eliminationOrder: Color[];
  /** The viewer's own army, or null for a spectator. */
  yourColor: Color | null;
  yourSeat: number | null;
  lastMove: LastMove | null;
  /** In-check flag per army (false for gray armies). */
  inCheck: Record<Color, boolean>;
  /**
   * Legal moves for the army to move only: from-square key "x,y" → list of
   * destination squares. Promotions collapse to a single destination.
   */
  legalMoves: Record<string, Coord[]>;
  winner: Color | null;
  status: 'active' | 'ended';
}

// --- Helpers ----------------------------------------------------------------

const colorOf = (state: State, player: PlayerId | null): Color | null => {
  if (player === null) return null;
  for (const c of SEATS) {
    if (state.playerIds[c] === player) return c;
  }
  return null;
};

const gameEnded = (state: State): boolean => state.alive.length <= 1;

const nextAlive = (after: Color, alive: readonly Color[]): Color | null => {
  if (alive.length === 0) return null;
  const start = SEATS.indexOf(after);
  for (let i = 1; i <= SEATS.length; i++) {
    const c = SEATS[(start + i) % SEATS.length];
    if (c && alive.includes(c)) return c;
  }
  return null;
};

const isCoord = (v: unknown): v is Coord =>
  typeof v === 'object' &&
  v !== null &&
  Number.isInteger((v as Coord).x) &&
  Number.isInteger((v as Coord).y);

const formatMove = (color: Color, move: Move, capturedColor: Color | null): string => {
  const initial = COLOR_INITIAL[color];
  if (move.castle) return `${initial}:${move.castle === 'king' ? 'O-O' : 'O-O-O'}`;
  const sep = move.capture ? 'x' : '-';
  let s = `${initial}:${PIECE_LETTER[move.piece]}(${move.from.x},${move.from.y})${sep}(${move.to.x},${move.to.y})`;
  if (move.promotion) s += `=${PIECE_LETTER[move.promotion]}`;
  if (move.enPassant) s += ' e.p.';
  void capturedColor;
  return s;
};

/**
 * Advance the turn past the mover, eliminating any player (checkmate or
 * stalemate) who has no legal move as their turn arrives. Cascades until a
 * player with a move is found or ≤1 army remains.
 *
 * En passant is honoured only for the immediate next mover; if that player is
 * eliminated first, the right is cleared for everyone after.
 */
const advanceAndSettle = (
  board: Square[],
  fromColor: Color,
  alive: readonly Color[],
  elimOrder: readonly Color[],
  ep: EnPassantTarget | null,
): {
  turn: Color | null;
  alive: Color[];
  elimOrder: Color[];
  lastDoubleStep: EnPassantTarget | null;
  events: GameEvent[];
} => {
  let aliveArr = [...alive];
  let elim = [...elimOrder];
  const events: GameEvent[] = [];
  let turn = nextAlive(fromColor, aliveArr);
  let first = true;
  let lds = ep;

  while (turn !== null && aliveArr.length > 1) {
    const effectiveEp = first ? lds : null;
    if (legalMovesForColor(board, turn, aliveArr, effectiveEp).length > 0) {
      if (!first) lds = null;
      break;
    }
    const dead = turn;
    aliveArr = aliveArr.filter((c) => c !== dead);
    elim = [...elim, dead];
    events.push({ type: 'eliminated', color: dead });
    turn = nextAlive(dead, aliveArr);
    first = false;
  }

  if (aliveArr.length <= 1) lds = null;
  return { turn, alive: aliveArr, elimOrder: elim, lastDoubleStep: lds, events };
};

// --- Engine -----------------------------------------------------------------

const applyMoveAction = (state: State, color: Color, action: { from: Coord; to: Coord; promotion?: PieceKind }) => {
  if (!isCoord(action.from) || !isCoord(action.to)) {
    throw new IllegalActionError('move requires integer from/to coordinates');
  }

  const legal = legalMovesForColor(state.board, color, state.alive, state.lastDoubleStep);
  const candidates = legal.filter(
    (m) =>
      m.from.x === action.from.x &&
      m.from.y === action.from.y &&
      m.to.x === action.to.x &&
      m.to.y === action.to.y,
  );
  if (candidates.length === 0) throw new IllegalActionError('illegal move');

  let chosen: Move;
  if (candidates.some((m) => m.promotion)) {
    const promotion = action.promotion ?? 'q';
    if (!['q', 'r', 'b', 'n'].includes(promotion)) {
      throw new IllegalActionError('promotion must be one of q, r, b, n');
    }
    const match = candidates.find((m) => m.promotion === promotion);
    if (!match) throw new IllegalActionError('illegal promotion');
    chosen = match;
  } else {
    chosen = candidates[0]!;
  }

  // Capture info (read before mutating).
  const capturedPiece = chosen.enPassant
    ? at(state.board, chosen.capturedSquare!.x, chosen.capturedSquare!.y)
    : chosen.capture
      ? at(state.board, chosen.to.x, chosen.to.y)
      : null;

  const board = boardAfterMove(state.board, chosen);

  let lds: EnPassantTarget | null = null;
  if (chosen.double) {
    lds = {
      skipped: { x: (chosen.from.x + chosen.to.x) / 2, y: (chosen.from.y + chosen.to.y) / 2 },
      pawn: chosen.to,
      color,
    };
  }

  const settle = advanceAndSettle(board, color, state.alive, state.eliminationOrder, lds);

  const lastMove: LastMove = {
    color,
    from: chosen.from,
    to: chosen.to,
    capture: chosen.capture,
  };
  if (chosen.promotion) lastMove.promotion = chosen.promotion;
  if (chosen.castle) lastMove.castle = chosen.castle;
  if (chosen.enPassant) lastMove.enPassant = true;

  const nextState: State = {
    ...state,
    board,
    turn: settle.turn ?? settle.alive[0] ?? color,
    alive: settle.alive,
    eliminationOrder: settle.elimOrder,
    lastDoubleStep: settle.lastDoubleStep,
    history: [...state.history, formatMove(color, chosen, capturedPiece?.color ?? null)],
    lastMove,
  };

  // Note: the destination square is `dest`, not `to` — GameEvent.to is
  // reserved by the shared contract for recipient targeting (PlayerId[]).
  const movedEvent: GameEvent = { type: 'moved', by: color, from: chosen.from, dest: chosen.to };
  if (capturedPiece) movedEvent.capture = { color: capturedPiece.color, kind: capturedPiece.kind };

  return { state: nextState, events: [movedEvent, ...settle.events] };
};

const applyResign = (state: State, color: Color) => {
  const alive = state.alive.filter((c) => c !== color);
  const eliminationOrder = [...state.eliminationOrder, color];
  const history = [...state.history, `${COLOR_INITIAL[color]}:resign`];
  const events: GameEvent[] = [{ type: 'eliminated', color }];

  if (color === state.turn) {
    // The resigning player was to move: advance and settle, dropping e.p.
    const settle = advanceAndSettle(state.board, color, alive, eliminationOrder, null);
    return {
      state: {
        ...state,
        alive: settle.alive,
        eliminationOrder: settle.elimOrder,
        turn: settle.turn ?? settle.alive[0] ?? color,
        lastDoubleStep: settle.lastDoubleStep,
        history,
      },
      events: [...events, ...settle.events],
    };
  }

  // Off-turn resign: the mover is unchanged and keeps any e.p. right. Removing
  // an opponent can only reduce attacks, so the mover still has a legal move.
  return {
    state: { ...state, alive, eliminationOrder, history },
    events,
  };
};

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'chess4',
    name: '4-Player Chess',
    tagline: 'Four armies, one cross-shaped board, no mercy.',
    minPlayers: 4,
    maxPlayers: 4,
    supportsSpectators: true,
  },

  init(players: GamePlayer[], _ctx: EngineCtx): State {
    const playerIds: Record<Color, PlayerId> = { red: '', blue: '', yellow: '', green: '' };
    for (const p of players) {
      const c = SEATS[p.seat];
      if (c) playerIds[c] = p.id;
    }
    return {
      board: createInitialBoard(),
      turn: 'red',
      alive: [...SEATS],
      eliminationOrder: [],
      lastDoubleStep: null,
      history: [],
      lastMove: null,
      playerIds,
    };
  },

  applyAction(state: State, player: PlayerId, action: Action, _ctx: EngineCtx) {
    if (gameEnded(state)) throw new IllegalActionError('the game has ended');
    const color = colorOf(state, player);
    if (!color) throw new IllegalActionError('not a seated player');

    if (action.type === 'resign') {
      if (!state.alive.includes(color)) throw new IllegalActionError('already eliminated');
      return applyResign(state, color);
    }

    if (action.type === 'move') {
      if (!state.alive.includes(color)) throw new IllegalActionError('eliminated player cannot move');
      if (color !== state.turn) throw new IllegalActionError('not your turn');
      return applyMoveAction(state, color, action);
    }

    throw new IllegalActionError(`unknown action: ${(action as { type: string }).type}`);
  },

  view(state: State, viewer: PlayerId | null): View {
    const yourColor = colorOf(state, viewer);
    const board = state.board.map<ViewCell | null>((sq) =>
      sq ? { kind: sq.kind, color: sq.color, gray: !state.alive.includes(sq.color), hasMoved: sq.hasMoved } : null,
    );

    const inCheck: Record<Color, boolean> = { red: false, blue: false, yellow: false, green: false };
    for (const c of SEATS) {
      if (state.alive.includes(c)) inCheck[c] = isInCheck(state.board, c, state.alive);
    }

    const legalMoves: Record<string, Coord[]> = {};
    if (!gameEnded(state)) {
      for (const m of legalMovesForColor(state.board, state.turn, state.alive, state.lastDoubleStep)) {
        const k = key(m.from.x, m.from.y);
        const list = legalMoves[k] ?? (legalMoves[k] = []);
        if (!list.some((c) => c.x === m.to.x && c.y === m.to.y)) list.push({ x: m.to.x, y: m.to.y });
      }
    }

    const ended = gameEnded(state);
    return {
      boardSize: BOARD_SIZE,
      board,
      turn: state.turn,
      alive: [...state.alive],
      eliminationOrder: [...state.eliminationOrder],
      yourColor,
      yourSeat: yourColor ? SEATS.indexOf(yourColor) : null,
      lastMove: state.lastMove,
      inCheck,
      legalMoves,
      winner: ended ? state.alive[0] ?? null : null,
      status: ended ? 'ended' : 'active',
    };
  },

  status(state: State): GameStatus {
    if (!gameEnded(state)) return { phase: 'active' };
    const survivor = state.alive[0] ?? null;
    const winners = survivor ? [state.playerIds[survivor]] : [];
    const summary = survivor ? `${COLOR_NAME[survivor]} wins` : 'No survivors';
    return { phase: 'ended', winners, summary };
  },
};

/**
 * Pure helper: the legal moves for the piece at `sq`, for the UI to render.
 * Returns [] if the game has ended, the square is empty, or the piece does not
 * belong to the army currently to move (only the mover may move).
 */
export const legalMovesFor = (state: State, sq: Coord): Move[] => {
  if (gameEnded(state)) return [];
  const p = at(state.board, sq.x, sq.y);
  if (!p || p.color !== state.turn || !state.alive.includes(state.turn)) return [];
  return legalMovesForColor(state.board, state.turn, state.alive, state.lastDoubleStep).filter(
    (m) => m.from.x === sq.x && m.from.y === sq.y,
  );
};
