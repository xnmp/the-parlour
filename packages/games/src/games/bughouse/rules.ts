import { Chess } from 'chess.js';
import type { Color, Square } from 'chess.js';
import { IllegalActionError } from '@parlour/shared';

/**
 * Pure per-board chess mechanics for Transfer Chess (bughouse).
 *
 * chess.js owns standard move legality; this module adds the two things it
 * cannot express natively:
 *  - piece drops (via `.put()` plus a manual FEN fix-up), and
 *  - promoted-piece bookkeeping (a captured promoted pawn pockets as a pawn).
 *
 * Everything here is a pure function of its arguments — a chess.js instance is
 * reconstructed from a FEN on every call and never leaks out.
 */

/** The five piece kinds that can sit in a pocket or be dropped — never a king. */
export type PieceKind = 'p' | 'n' | 'b' | 'r' | 'q';

/** What a pawn may promote to. */
export type PromotionKind = 'n' | 'b' | 'r' | 'q';

const DROPPABLE: readonly PieceKind[] = ['p', 'n', 'b', 'r', 'q'];
const SQUARE_RE = /^[a-h][1-8]$/;

// --- Seating -----------------------------------------------------------------
// Board index 0 is "Board 1", index 1 is "Board 2".
//   Board 1: seat 0 (White) vs seat 2 (Black).
//   Board 2: seat 3 (White) vs seat 1 (Black).
// Partners (0&1, 2&3) therefore play opposite colours, as in real bughouse,
// and — crucially — a player's pocket only ever receives pieces of their own
// colour, because it is filled exclusively by their partner's captures.

export type Team = 'A' | 'B';

/** Board index (0 = Board 1, 1 = Board 2) each seat plays on. */
export const SEAT_BOARD: readonly [0 | 1, 0 | 1, 0 | 1, 0 | 1] = [0, 1, 0, 1];
/** Colour each seat plays. */
export const SEAT_COLOR: readonly [Color, Color, Color, Color] = ['w', 'b', 'b', 'w'];
/** Partner seat for each seat. */
export const SEAT_PARTNER: readonly [number, number, number, number] = [1, 0, 3, 2];
/** Team each seat belongs to. */
export const SEAT_TEAM: readonly [Team, Team, Team, Team] = ['A', 'A', 'B', 'B'];

/** The two seats making up a team, White-then-Black is not implied. */
export const teamSeats = (team: Team): [number, number] => (team === 'A' ? [0, 1] : [2, 3]);

/** The [whiteSeat, blackSeat] pair sitting at a board. */
export const boardSeats = (board: 0 | 1): [number, number] => (board === 0 ? [0, 2] : [3, 1]);

// --- Moves -------------------------------------------------------------------

/** Result of applying a normal (non-drop) move to a board. */
export interface MoveOutcome {
  /** Board FEN after the move. */
  fen: string;
  /** Standard algebraic notation of the move. */
  san: string;
  /**
   * Piece kind to deposit into the *partner's* pocket, or null if no capture.
   * A captured promoted piece is demoted here to `'p'`.
   */
  captured: PieceKind | null;
  /** Squares still holding promoted pieces after the move. */
  promoted: string[];
  isCheckmate: boolean;
  isStalemate: boolean;
  lastMove: { from: string; to: string };
}

/**
 * Apply a normal move. Throws {@link IllegalActionError} if it is not `color`'s
 * turn or the move is illegal per standard chess rules.
 */
export function applyMove(
  fen: string,
  color: Color,
  from: string,
  to: string,
  promotion: PromotionKind | undefined,
  promoted: readonly string[],
): MoveOutcome {
  const chess = new Chess(fen);
  if (chess.turn() !== color) {
    throw new IllegalActionError('not your turn on this board');
  }

  let move;
  try {
    move = chess.move(promotion ? { from, to, promotion } : { from, to });
  } catch {
    throw new IllegalActionError('illegal move');
  }

  // Where did the captured piece stand? For en passant it is not `to`.
  const capturedSquare = move.captured
    ? move.isEnPassant()
      ? `${move.to[0]}${move.from[1]}`
      : (move.to as string)
    : null;

  let captured: PieceKind | null = null;
  if (move.captured && capturedSquare) {
    // A captured promoted piece reverts to a pawn in the pocket.
    captured = promoted.includes(capturedSquare) ? 'p' : (move.captured as PieceKind);
  }

  // Carry the "is promoted" flag with the moving piece, and drop it for any
  // captured or vacated square. A newly promoted pawn marks its landing square.
  const movingWasPromoted = promoted.includes(move.from);
  const nextPromoted = promoted.filter((sq) => sq !== move.from && sq !== capturedSquare);
  if (move.promotion || movingWasPromoted) nextPromoted.push(move.to);

  return {
    fen: chess.fen(),
    san: move.san,
    captured,
    promoted: nextPromoted,
    isCheckmate: chess.isCheckmate(),
    isStalemate: chess.isStalemate(),
    lastMove: { from: move.from, to: move.to },
  };
}

// --- Drops -------------------------------------------------------------------

/** Result of dropping a pocketed piece onto a board. */
export interface DropOutcome {
  fen: string;
  /** Drop notation, e.g. `"N@e5"`. */
  notation: string;
  isCheckmate: boolean;
  isStalemate: boolean;
  lastMove: { drop: PieceKind; square: string };
}

/**
 * Drop a pocketed piece. chess.js has no native drop, so this places the piece
 * with `.put()` and then rebuilds the FEN by hand:
 *  - toggle the side to move,
 *  - clear the en-passant square (a drop forfeits any pending e.p. capture),
 *  - reset the halfmove clock to 0,
 *  - increment the fullmove number iff Black is the one dropping.
 *
 * The board/castling fields are read back from chess.js so they stay exact.
 * Self-check is validated *before* the turn is toggled: right after `.put()`
 * the side to move is still the dropper, so `.inCheck()` reports the dropper's
 * own king. Drops that give check or mate are legal (common online rule).
 *
 * Throws {@link IllegalActionError} on any rule violation.
 */
export function applyDrop(
  fen: string,
  color: Color,
  piece: PieceKind,
  square: string,
): DropOutcome {
  if (!DROPPABLE.includes(piece)) throw new IllegalActionError('cannot drop that piece');
  if (!SQUARE_RE.test(square)) throw new IllegalActionError('invalid target square');

  const chess = new Chess(fen);
  if (chess.turn() !== color) throw new IllegalActionError('not your turn on this board');

  const sq = square as Square;
  if (chess.get(sq)) throw new IllegalActionError('target square is occupied');

  const rank = square[1];
  if (piece === 'p' && (rank === '1' || rank === '8')) {
    throw new IllegalActionError('pawns cannot be dropped on the first or last rank');
  }

  if (!chess.put({ type: piece, color }, sq)) {
    throw new IllegalActionError('cannot place piece there');
  }
  // `.put()` does not toggle the side to move, so turn() is still the dropper —
  // inCheck() therefore reports the dropper's own king.
  if (chess.inCheck()) throw new IllegalActionError('a drop may not leave your king in check');

  // Board + castling are taken verbatim from chess.js; the rest is fixed up.
  const parts = chess.fen().split(' ');
  const board = parts[0]!;
  const castling = parts[2]!;
  const fullmove = Number(parts[5]!);
  const nextTurn: Color = color === 'w' ? 'b' : 'w';
  const nextFullmove = color === 'b' ? fullmove + 1 : fullmove;
  const fixedFen = [board, nextTurn, castling, '-', '0', String(nextFullmove)].join(' ');

  const after = new Chess(fixedFen);
  return {
    fen: fixedFen,
    notation: `${piece.toUpperCase()}@${square}`,
    isCheckmate: after.isCheckmate(),
    isStalemate: after.isStalemate(),
    lastMove: { drop: piece, square },
  };
}

/** Whether the side to move in `fen` is in check. Pure. */
export function inCheck(fen: string): boolean {
  return new Chess(fen).inCheck();
}

/** The side to move in `fen`. Pure. */
export function turnOf(fen: string): Color {
  return new Chess(fen).turn();
}

/** A fresh standard starting position. */
export function startingFen(): string {
  return new Chess().fen();
}
