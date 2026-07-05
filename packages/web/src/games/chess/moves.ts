/**
 * Pure chess.js wrappers. The server is the rules authority; everything here
 * exists only to give the UI legal-move hints (dots, drag targets, promotion
 * detection) from the FEN the server already sent. No mutation, no network.
 */
import { Chess, SQUARES } from 'chess.js';
import type { Move } from 'chess.js';

/** All 64 algebraic squares — derived from chess.js's own value so it's
 *  guaranteed to line up with the (unexported) `Square` type it uses. */
export type Square = (typeof SQUARES)[number];

type BoardCell = ReturnType<Chess['board']>[number][number];
type PieceInfo = NonNullable<BoardCell>;

export type PieceColor = PieceInfo['color'];
export type PieceType = PieceInfo['type'];
/** The four pieces a pawn may promote to — matches the engine's Action type. */
export type PromotionPiece = Exclude<PieceType, 'p' | 'k'>;

export interface BoardPiece {
  readonly square: Square;
  readonly color: PieceColor;
  readonly type: PieceType;
}

export const PROMOTION_PIECES: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];

const SQUARE_SET = new Set<string>(SQUARES);

/** Narrows an arbitrary string (e.g. a drag-and-drop payload) to a real square. */
export function isSquare(value: string): value is Square {
  return SQUARE_SET.has(value);
}

const PIECE_TYPE_SET = new Set<string>(['p', 'n', 'b', 'r', 'q', 'k']);

/** Narrows the engine view's plain `string[]` capture lists to real piece types. */
export function isPieceType(value: string): value is PieceType {
  return PIECE_TYPE_SET.has(value);
}

/** Parses a FEN into a read-only-by-convention chess.js instance. Never mutated. */
export function readPosition(fen: string): Chess {
  return new Chess(fen);
}

/** 8x8 grid, rank 8 → rank 1 (rows) and file a → h (cols), chess.js's own order. */
export function boardGrid(position: Chess): (BoardPiece | null)[][] {
  return position.board();
}

/** Legal moves for the piece on `from` — empty if there's no piece there, or
 *  it isn't that side's turn. */
export function legalMovesFrom(position: Chess, from: Square): Move[] {
  return position.moves({ square: from, verbose: true });
}

/** Every square `from` can legally reach right now. */
export function legalTargets(position: Chess, from: Square): Square[] {
  return legalMovesFrom(position, from).map((m) => m.to);
}

/** True if completing from→to requires the mover to choose a promotion piece. */
export function isPromotionMove(position: Chess, from: Square, to: Square): boolean {
  return legalMovesFrom(position, from).some((m) => m.to === to && m.promotion !== undefined);
}

/** True if landing on `to` from `from` captures a piece (including en passant). */
export function isCaptureMove(position: Chess, from: Square, to: Square): boolean {
  return legalMovesFrom(position, from).some((m) => m.to === to && m.captured !== undefined);
}

/** SAN carries capture ('x') and check/checkmate ('+' / '#') markers directly. */
export const sanIsCapture = (san: string): boolean => san.includes('x');
export const sanIsCheck = (san: string): boolean => san.includes('+') || san.includes('#');

/** The square of the given color's king, or null (shouldn't happen on a legal board). */
export function kingSquare(position: Chess, color: PieceColor): Square | null {
  return position.findPiece({ color, type: 'k' })[0] ?? null;
}

/** Row/col (0-based, screen order top-left origin) for a square under the given
 *  orientation. `flipped` means the black side is rendered at the top. */
export function squareCoords(square: Square, flipped: boolean): { row: number; col: number } {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0);
  const rank = Number(square[1]);
  const row = 8 - rank;
  return flipped ? { row: 7 - row, col: 7 - file } : { row, col: file };
}

/** Inverse of `squareCoords`'s unflipped case: chess.js's own row/col (0,0 = a8) → algebraic. */
export function squareAt(row: number, col: number): Square {
  const file = String.fromCharCode('a'.charCodeAt(0) + col);
  const rank = 8 - row;
  return `${file}${rank}` as Square;
}

/** Classic board coloring: a1 is dark. Parity is orientation-invariant. */
export function isLightSquare(row: number, col: number): boolean {
  return (row + col) % 2 === 0;
}

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;
