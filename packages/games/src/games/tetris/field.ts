/**
 * Per-player board operations. Boards are immutable 22×10 grids of {@link Cell}
 * (row 0 = top). Rows 0–1 are the hidden spawn buffer; rows 2–21 are the 20
 * visible rows. Every mutating helper returns a NEW board and copies only the
 * rows it changes (structural sharing of the untouched rows).
 */

import type { Piece, PieceKind, RotateDir } from './pieces.js';
import { cells, kickOffsets, nextRot } from './pieces.js';

/** A board cell: a locked tetromino kind, `'G'` garbage, or `null` empty. */
export type Cell = PieceKind | 'G' | null;

/** Immutable playfield: 22 rows (top→bottom) × 10 columns. */
export type Board = readonly (readonly Cell[])[];

export const WIDTH = 10;
export const HEIGHT = 22;
/** First visible row index; rows above it (0,1) are the hidden spawn buffer. */
export const VISIBLE_TOP = 2;

function emptyRow(): Cell[] {
  return new Array<Cell>(WIDTH).fill(null);
}

/** A fresh, entirely empty board. */
export function emptyBoard(): Board {
  return Array.from({ length: HEIGHT }, emptyRow);
}

/** True if (x,y) is out of bounds or holds a block — i.e. a piece can't sit there. */
function blocked(board: Board, x: number, y: number): boolean {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return true;
  return board[y]![x] !== null;
}

/** True if `piece` overlaps a wall, the floor, or an existing block. */
export function collides(board: Board, piece: Piece): boolean {
  for (const [x, y] of cells(piece)) {
    if (blocked(board, x, y)) return true;
  }
  return false;
}

/** True if the piece cannot move one row down (it is resting on the stack/floor). */
export function grounded(board: Board, piece: Piece): boolean {
  return collides(board, { ...piece, y: piece.y + 1 });
}

/**
 * Resolve an SRS rotation with wall kicks. Returns the kicked piece, or `null`
 * if every kick offset is obstructed (rotation is rejected).
 */
export function tryRotate(board: Board, piece: Piece, dir: RotateDir): Piece | null {
  const to = nextRot(piece.rot, dir);
  for (const [dx, dy] of kickOffsets(piece.kind, piece.rot, to)) {
    const cand: Piece = { kind: piece.kind, x: piece.x + dx, y: piece.y + dy, rot: to };
    if (!collides(board, cand)) return cand;
  }
  return null;
}

/** The furthest-down y the piece can hard-drop to on this board. */
export function dropY(board: Board, piece: Piece): number {
  let y = piece.y;
  while (!collides(board, { ...piece, y: y + 1 })) y++;
  return y;
}

/** Board with `piece` stamped into it. Only the affected rows are copied. */
export function lockPiece(board: Board, piece: Piece): Board {
  const next = board.slice() as Cell[][];
  const copied = new Set<number>();
  for (const [x, y] of cells(piece)) {
    if (y < 0 || y >= HEIGHT) continue;
    if (!copied.has(y)) {
      next[y] = board[y]!.slice();
      copied.add(y);
    }
    next[y]![x] = piece.kind;
  }
  return next;
}

/** All cells of `piece` lie in the hidden buffer (a top-out lock-out). */
export function fullyHidden(piece: Piece): boolean {
  return cells(piece).every(([, y]) => y < VISIBLE_TOP);
}

/** Remove full rows, dropping the stack; new empty rows fill in at the top. */
export function clearLines(board: Board): { board: Board; cleared: number } {
  const kept = board.filter((row) => row.some((c) => c === null));
  const cleared = HEIGHT - kept.length;
  if (cleared === 0) return { board, cleared: 0 };
  const fresh = Array.from({ length: cleared }, emptyRow);
  return { board: [...fresh, ...kept], cleared };
}

/** True when the board is completely empty (used for perfect-clear bonus). */
export function isBoardEmpty(board: Board): boolean {
  return board.every((row) => row.every((c) => c === null));
}

/**
 * Raise the stack by `rows` garbage lines from the bottom, each solid except a
 * single `hole` column. `overflow` is true if a block was pushed off the top
 * (an out-of-room top-out).
 */
export function addGarbage(
  board: Board,
  rows: number,
  hole: number,
): { board: Board; overflow: boolean } {
  if (rows <= 0) return { board, overflow: false };
  const overflow = board.slice(0, rows).some((row) => row.some((c) => c !== null));
  const garbage: Cell[] = new Array<Cell>(WIDTH).fill('G');
  garbage[hole] = null;
  const risen: Board = [
    ...board.slice(rows),
    ...Array.from({ length: rows }, () => garbage.slice()),
  ];
  return { board: risen, overflow };
}
