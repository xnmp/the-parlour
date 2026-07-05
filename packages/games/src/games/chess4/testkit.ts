/**
 * Test helpers for chess4. Not part of the public engine surface — only the
 * *.test.ts suites import this. Builds arbitrary positions as {@link State} so
 * that edge cases (pins, en passant, castling orientations, gray armies) can be
 * constructed directly rather than reached through long move sequences.
 */

import type { Color, Coord, Move, PieceKind, Square } from './board.js';
import { SEATS, createEmptyBoard, idx } from './board.js';
import type { EnPassantTarget } from './movegen.js';
import type { State } from './engine.js';

export interface PieceSpec {
  x: number;
  y: number;
  kind: PieceKind;
  color: Color;
  /** Defaults to true (a piece placed mid-board has already moved). */
  hasMoved?: boolean;
}

export interface StateOpts {
  turn?: Color;
  alive?: Color[];
  eliminationOrder?: Color[];
  lastDoubleStep?: EnPassantTarget | null;
}

/** Build a State from an explicit piece list; sensible defaults elsewhere. */
export const makeState = (pieces: PieceSpec[], opts: StateOpts = {}): State => {
  const board: Square[] = createEmptyBoard();
  for (const p of pieces) {
    board[idx(p.x, p.y)] = { kind: p.kind, color: p.color, hasMoved: p.hasMoved ?? true };
  }
  return {
    board,
    turn: opts.turn ?? 'red',
    alive: opts.alive ?? [...SEATS],
    eliminationOrder: opts.eliminationOrder ?? [],
    lastDoubleStep: opts.lastDoubleStep ?? null,
    history: [],
    lastMove: null,
    playerIds: { red: 'p-red', blue: 'p-blue', yellow: 'p-yellow', green: 'p-green' },
  };
};

/** Every player mapped to a distinct id, matching {@link makeState}. */
export const PLAYER_IDS: Record<Color, string> = {
  red: 'p-red',
  blue: 'p-blue',
  yellow: 'p-yellow',
  green: 'p-green',
};

/** Find the (unique) move in `moves` from → to, optionally by promotion. */
export const findMove = (
  moves: Move[],
  from: Coord,
  to: Coord,
  promotion?: PieceKind,
): Move | undefined =>
  moves.find(
    (m) =>
      m.from.x === from.x &&
      m.from.y === from.y &&
      m.to.x === to.x &&
      m.to.y === to.y &&
      (promotion === undefined || m.promotion === promotion),
  );

/** Set of destination "x,y" keys for a list of moves (dedups promotions). */
export const destinations = (moves: Move[]): Set<string> =>
  new Set(moves.map((m) => `${m.to.x},${m.to.y}`));

export const c = (x: number, y: number): Coord => ({ x, y });
