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
import {
  applyDrop,
  applyMove,
  boardSeats,
  inCheck,
  SEAT_BOARD,
  SEAT_COLOR,
  SEAT_PARTNER,
  SEAT_TEAM,
  startingFen,
  teamSeats,
  turnOf,
} from './rules.js';
import type { PieceKind, PromotionKind, Team } from './rules.js';

// =============================================================================
// State
// =============================================================================

/** A seated player, addressed by their stable 0..3 seat index. */
export interface PlayerSlot {
  id: PlayerId;
  name: string;
  seat: number;
}

/** The last thing that happened on a board — a move or a drop. */
export type LastMove =
  | { from: string; to: string }
  | { drop: PieceKind; square: string };

/** One of the two boards. */
export interface BoardState {
  /** Current position. */
  fen: string;
  /** Move list (SAN for moves, `"N@e5"` for drops), oldest first. */
  history: string[];
  lastMove: LastMove | null;
  /**
   * Squares currently occupied by promoted pieces; if captured, such a piece
   * pockets as a pawn.
   */
  promoted: string[];
  /** True once the side to move is stalemated — the board accepts no more actions. */
  frozen: boolean;
}

/** How the whole match ended. `null` while it is still running. */
export type Result =
  | { kind: 'checkmate'; board: 1 | 2; winningTeam: Team; losingSeat: number }
  | { kind: 'resign'; winningTeam: Team; bySeat: number }
  | { kind: 'draw'; reason: 'both-boards-frozen' };

type PlayerTuple = [PlayerSlot, PlayerSlot, PlayerSlot, PlayerSlot];
type BoardTuple = [BoardState, BoardState];
type PocketTuple = [PieceKind[], PieceKind[], PieceKind[], PieceKind[]];

/**
 * Full, serialisable match state. Players and pockets are indexed by seat
 * (0..3); boards[0] is Board 1 and boards[1] is Board 2.
 */
export interface State {
  players: PlayerTuple;
  boards: BoardTuple;
  /** Each seat's pocket of droppable piece kinds (filled by the partner's captures). */
  pockets: PocketTuple;
  result: Result | null;
}

// =============================================================================
// Actions
// =============================================================================

/**
 * A player action. Moves and drops only apply on the acting player's own board
 * and colour; resignation ends the whole match.
 */
export type Action =
  | { type: 'move'; from: string; to: string; promotion?: PromotionKind }
  | { type: 'drop'; piece: PieceKind; square: string }
  | { type: 'resign' };

// =============================================================================
// View
// =============================================================================

/** A board as shown to a viewer — no hidden information exists in bughouse. */
export interface BoardView {
  id: 1 | 2;
  fen: string;
  turn: 'w' | 'b';
  check: boolean;
  frozen: boolean;
  lastMove: LastMove | null;
  history: string[];
  white: { seat: number; name: string };
  black: { seat: number; name: string };
}

/** One seat's pocket. */
export interface PocketView {
  seat: number;
  name: string;
  pieces: PieceKind[];
}

/**
 * The redacted view. Since spectators may see everything, the only
 * viewer-specific fields are the "you" pointers, which are null for spectators.
 */
export interface View {
  boards: [BoardView, BoardView];
  pockets: [PocketView, PocketView, PocketView, PocketView];
  players: { seat: number; name: string; team: Team }[];
  yourSeat: number | null;
  yourBoard: 1 | 2 | null;
  yourColor: 'w' | 'b' | null;
  partnerName: string | null;
  result: Result | null;
}

// =============================================================================
// Seat helpers
// =============================================================================

interface SeatInfo {
  board: 0 | 1;
  color: 'w' | 'b';
  partner: number;
  team: Team;
}

/** Static facts about a seat. Seats are always 0..3 (a 4-player game). */
function seatInfo(seat: number): SeatInfo {
  return {
    board: SEAT_BOARD[seat]!,
    color: SEAT_COLOR[seat]!,
    partner: SEAT_PARTNER[seat]!,
    team: SEAT_TEAM[seat]!,
  };
}

// =============================================================================
// Immutable updates
// =============================================================================

function withBoard(boards: BoardTuple, idx: 0 | 1, next: BoardState): BoardTuple {
  return idx === 0 ? [next, boards[1]] : [boards[0], next];
}

function addToPocket(pockets: PocketTuple, seat: number, piece: PieceKind): PocketTuple {
  return pockets.map((p, i) => (i === seat ? [...p, piece] : p)) as PocketTuple;
}

function removeFromPocket(pockets: PocketTuple, seat: number, piece: PieceKind): PocketTuple {
  return pockets.map((p, i) => {
    if (i !== seat) return p;
    const at = p.indexOf(piece);
    return at < 0 ? p : [...p.slice(0, at), ...p.slice(at + 1)];
  }) as PocketTuple;
}

/**
 * Decide the match result after an action on `board`. Checkmate ends the whole
 * match immediately (the mated player's team loses); otherwise the match is a
 * draw only once *both* boards are frozen.
 */
function resolveResult(
  boards: BoardTuple,
  board: 0 | 1,
  movingSeat: number,
  isCheckmate: boolean,
): Result | null {
  if (isCheckmate) {
    const [a, b] = boardSeats(board);
    const losingSeat = a === movingSeat ? b : a;
    return {
      kind: 'checkmate',
      board: (board + 1) as 1 | 2,
      winningTeam: seatInfo(movingSeat).team,
      losingSeat,
    };
  }
  if (boards[0].frozen && boards[1].frozen) {
    return { kind: 'draw', reason: 'both-boards-frozen' };
  }
  return null;
}

// =============================================================================
// Action handlers
// =============================================================================

function handleMove(state: State, seat: number, action: Extract<Action, { type: 'move' }>): ActionResult<State> {
  const { board: boardIdx, color } = seatInfo(seat);
  const board = state.boards[boardIdx];
  if (board.frozen) throw new IllegalActionError('this board is frozen');
  if (typeof action.from !== 'string' || typeof action.to !== 'string') {
    throw new IllegalActionError('a move needs `from` and `to` squares');
  }

  const outcome = applyMove(board.fen, color, action.from, action.to, action.promotion, board.promoted);

  const nextBoard: BoardState = {
    fen: outcome.fen,
    history: [...board.history, outcome.san],
    lastMove: outcome.lastMove,
    promoted: outcome.promoted,
    frozen: outcome.isStalemate,
  };
  const boards = withBoard(state.boards, boardIdx, nextBoard);

  const events: GameEvent[] = [
    { type: 'moved', board: boardIdx + 1, san: outcome.san, by: state.players[seat]!.id },
  ];

  let pockets = state.pockets;
  if (outcome.captured) {
    const partner = SEAT_PARTNER[seat]!;
    pockets = addToPocket(state.pockets, partner, outcome.captured);
    events.push({ type: 'pocket', player: state.players[partner]!.id, piece: outcome.captured });
  }

  const result = resolveResult(boards, boardIdx, seat, outcome.isCheckmate);
  return { state: { ...state, boards, pockets, result }, events };
}

function handleDrop(state: State, seat: number, action: Extract<Action, { type: 'drop' }>): ActionResult<State> {
  const { board: boardIdx, color } = seatInfo(seat);
  const board = state.boards[boardIdx];
  if (board.frozen) throw new IllegalActionError('this board is frozen');

  const piece = action.piece;
  const pocket = state.pockets[seat]!;
  if (!pocket.includes(piece)) throw new IllegalActionError('that piece is not in your pocket');

  const outcome = applyDrop(board.fen, color, piece, action.square);

  const nextBoard: BoardState = {
    fen: outcome.fen,
    history: [...board.history, outcome.notation],
    lastMove: outcome.lastMove,
    // Dropped pieces are never promoted, so promoted-square tracking is unchanged.
    promoted: board.promoted,
    frozen: outcome.isStalemate,
  };
  const boards = withBoard(state.boards, boardIdx, nextBoard);
  const pockets = removeFromPocket(state.pockets, seat, piece);

  const events: GameEvent[] = [
    { type: 'moved', board: boardIdx + 1, drop: outcome.notation, by: state.players[seat]!.id },
  ];

  const result = resolveResult(boards, boardIdx, seat, outcome.isCheckmate);
  return { state: { ...state, boards, pockets, result }, events };
}

function handleResign(state: State, seat: number): ActionResult<State> {
  const winningTeam: Team = seatInfo(seat).team === 'A' ? 'B' : 'A';
  const result: Result = { kind: 'resign', winningTeam, bySeat: seat };
  return {
    state: { ...state, result },
    events: [{ type: 'resigned', by: state.players[seat]!.id }],
  };
}

// =============================================================================
// View builders
// =============================================================================

function boardView(state: State, idx: 0 | 1): BoardView {
  const board = state.boards[idx];
  const [whiteSeat, blackSeat] = boardSeats(idx);
  return {
    id: (idx + 1) as 1 | 2,
    fen: board.fen,
    turn: turnOf(board.fen),
    check: inCheck(board.fen),
    frozen: board.frozen,
    lastMove: board.lastMove,
    history: [...board.history],
    white: { seat: whiteSeat, name: state.players[whiteSeat]!.name },
    black: { seat: blackSeat, name: state.players[blackSeat]!.name },
  };
}

// =============================================================================
// Engine
// =============================================================================

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'bughouse',
    name: 'Transfer Chess',
    tagline: "Two boards, captured pieces change hands. Chaos, cooperatively.",
    minPlayers: 4,
    maxPlayers: 4,
    supportsSpectators: true,
  },

  init(players: GamePlayer[], _ctx: EngineCtx): State {
    const slots: PlayerSlot[] = [];
    for (const p of players) slots[p.seat] = { id: p.id, name: p.name, seat: p.seat };

    const fresh = (): BoardState => ({
      fen: startingFen(),
      history: [],
      lastMove: null,
      promoted: [],
      frozen: false,
    });

    return {
      players: slots as PlayerTuple,
      boards: [fresh(), fresh()],
      pockets: [[], [], [], []],
      result: null,
    };
  },

  applyAction(state: State, player: PlayerId, action: Action, _ctx: EngineCtx): ActionResult<State> {
    if (state.result) throw new IllegalActionError('the match is over');
    const seat = state.players.findIndex((p) => p.id === player);
    if (seat < 0) throw new IllegalActionError('you are not seated in this match');

    switch (action.type) {
      case 'move':
        return handleMove(state, seat, action);
      case 'drop':
        return handleDrop(state, seat, action);
      case 'resign':
        return handleResign(state, seat);
      default:
        throw new IllegalActionError(`unknown action: ${(action as { type: string }).type}`);
    }
  },

  view(state: State, viewer: PlayerId | null): View {
    const boards: [BoardView, BoardView] = [boardView(state, 0), boardView(state, 1)];
    const pockets = state.pockets.map((pieces, seat) => ({
      seat,
      name: state.players[seat]!.name,
      pieces: [...pieces],
    })) as [PocketView, PocketView, PocketView, PocketView];
    const players = state.players.map((p) => ({
      seat: p.seat,
      name: p.name,
      team: SEAT_TEAM[p.seat]!,
    }));

    let yourSeat: number | null = null;
    let yourBoard: 1 | 2 | null = null;
    let yourColor: 'w' | 'b' | null = null;
    let partnerName: string | null = null;
    if (viewer) {
      const seat = state.players.findIndex((p) => p.id === viewer);
      if (seat >= 0) {
        const info = seatInfo(seat);
        yourSeat = seat;
        yourBoard = (info.board + 1) as 1 | 2;
        yourColor = info.color;
        partnerName = state.players[info.partner]!.name;
      }
    }

    return { boards, pockets, players, yourSeat, yourBoard, yourColor, partnerName, result: state.result };
  },

  status(state: State): GameStatus {
    const r = state.result;
    if (!r) return { phase: 'active' };
    if (r.kind === 'draw') {
      return { phase: 'ended', winners: [], summary: 'Draw — both boards stalemated.' };
    }
    const winners = teamSeats(r.winningTeam).map((seat) => state.players[seat]!.id);
    const summary =
      r.kind === 'checkmate'
        ? `Team ${r.winningTeam} wins by checkmate on board ${r.board}.`
        : `Team ${r.winningTeam} wins by resignation.`;
    return { phase: 'ended', winners, summary };
  },
};
