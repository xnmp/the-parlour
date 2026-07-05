/**
 * 4-Player Chess — move generation.
 *
 * Two layers, both pure:
 *  1. pseudo-legal generation per piece (respects geometry, occupancy and the
 *     "you may not capture a *living* king" rule, but ignores self-check);
 *  2. a legality filter that simulates each move and rejects any that leave the
 *     mover's own king attacked by a living opponent.
 *
 * Gray (eliminated) armies are physical blockers that give no check: they are
 * never in the attacker set, but they still stop sliding rays and can be
 * captured.
 */

import type { Color, Coord, Move, PieceKind, Square } from './board.js';
import {
  add,
  at,
  BOARD_SIZE,
  DIAG_DIRS,
  FRAMES,
  idx,
  isPlayable,
  isPromotionSquare,
  KING_OFFSETS,
  KNIGHT_OFFSETS,
  kingSquare,
  mul,
  neg,
  ORTHO_DIRS,
} from './board.js';

/**
 * May `moverColor` capture `target`?
 *
 * A living king is never capturable — living kings only ever leave the board
 * via checkmate/stalemate/resignation, which turns their whole army gray. Once
 * gray, the king is an ordinary capturable piece.
 */
export const canCapture = (target: Piece, moverColor: Color, alive: readonly Color[]): boolean => {
  if (target.color === moverColor) return false;
  if (target.kind === 'k' && alive.includes(target.color)) return false;
  return true;
};

// Re-export the Piece type locally for the guard above.
type Piece = NonNullable<Square>;

/**
 * Is square (tx,ty) attacked by any piece whose color is in `attackers`?
 *
 * `attackers` is the set of *living* opponents; gray armies are excluded so
 * they give no check. Blocking, however, respects every piece on the board.
 */
export const isAttacked = (
  board: Square[],
  tx: number,
  ty: number,
  attackers: readonly Color[],
): boolean => {
  // Pawns: an attacker pawn sits on one of the two squares that would capture
  // diagonally forward onto the target.
  for (const color of attackers) {
    const f = FRAMES[color].forward;
    const l = FRAMES[color].left;
    for (const perp of [l, neg(l)]) {
      const sx = tx - f.x - perp.x;
      const sy = ty - f.y - perp.y;
      const p = at(board, sx, sy);
      if (p && p.color === color && p.kind === 'p') return true;
    }
  }

  // Knights.
  for (const [dx, dy] of KNIGHT_OFFSETS) {
    const p = at(board, tx + dx, ty + dy);
    if (p && p.kind === 'n' && attackers.includes(p.color)) return true;
  }

  // Adjacent enemy king.
  for (const [dx, dy] of KING_OFFSETS) {
    const p = at(board, tx + dx, ty + dy);
    if (p && p.kind === 'k' && attackers.includes(p.color)) return true;
  }

  // Orthogonal sliders (rook / queen).
  for (const [dx, dy] of ORTHO_DIRS) {
    let x = tx + dx;
    let y = ty + dy;
    while (isPlayable(x, y)) {
      const p = board[idx(x, y)] ?? null;
      if (p) {
        if ((p.kind === 'r' || p.kind === 'q') && attackers.includes(p.color)) return true;
        break;
      }
      x += dx;
      y += dy;
    }
  }

  // Diagonal sliders (bishop / queen).
  for (const [dx, dy] of DIAG_DIRS) {
    let x = tx + dx;
    let y = ty + dy;
    while (isPlayable(x, y)) {
      const p = board[idx(x, y)] ?? null;
      if (p) {
        if ((p.kind === 'b' || p.kind === 'q') && attackers.includes(p.color)) return true;
        break;
      }
      x += dx;
      y += dy;
    }
  }

  return false;
};

/** Is `color`'s king currently attacked by a living opponent? */
export const isInCheck = (board: Square[], color: Color, alive: readonly Color[]): boolean => {
  const ks = kingSquare(board, color);
  if (!ks) return false;
  return isAttacked(
    board,
    ks.x,
    ks.y,
    alive.filter((c) => c !== color),
  );
};

// --- Pseudo-legal generation ------------------------------------------------

const stepMoves = (
  offsets: ReadonlyArray<readonly [number, number]>,
  board: Square[],
  color: Color,
  x: number,
  y: number,
  alive: readonly Color[],
  kind: PieceKind,
): Move[] => {
  const from: Coord = { x, y };
  const out: Move[] = [];
  for (const [dx, dy] of offsets) {
    const tx = x + dx;
    const ty = y + dy;
    if (!isPlayable(tx, ty)) continue;
    const t = at(board, tx, ty);
    if (t === null) out.push({ from, to: { x: tx, y: ty }, piece: kind, capture: false });
    else if (canCapture(t, color, alive)) out.push({ from, to: { x: tx, y: ty }, piece: kind, capture: true });
  }
  return out;
};

const slideMoves = (
  dirs: ReadonlyArray<readonly [number, number]>,
  board: Square[],
  color: Color,
  x: number,
  y: number,
  alive: readonly Color[],
  kind: PieceKind,
): Move[] => {
  const from: Coord = { x, y };
  const out: Move[] = [];
  for (const [dx, dy] of dirs) {
    let tx = x + dx;
    let ty = y + dy;
    while (isPlayable(tx, ty)) {
      const t = at(board, tx, ty);
      if (t === null) {
        out.push({ from, to: { x: tx, y: ty }, piece: kind, capture: false });
      } else {
        if (canCapture(t, color, alive)) out.push({ from, to: { x: tx, y: ty }, piece: kind, capture: true });
        break;
      }
      tx += dx;
      ty += dy;
    }
  }
  return out;
};

export interface EnPassantTarget {
  /** The empty square the double-stepped pawn skipped over (the capture square). */
  skipped: Coord;
  /** Where the double-stepped pawn actually stands (removed on capture). */
  pawn: Coord;
  color: Color;
}

const pawnMoves = (
  board: Square[],
  color: Color,
  x: number,
  y: number,
  alive: readonly Color[],
  ep: EnPassantTarget | null,
): Move[] => {
  const from: Coord = { x, y };
  const p = board[idx(x, y)]!;
  const f = FRAMES[color].forward;
  const l = FRAMES[color].left;
  const out: Move[] = [];

  const pushPawn = (to: Coord, capture: boolean, capturedSquare?: Coord, enPassant?: boolean): void => {
    if (isPromotionSquare(color, to.x, to.y)) {
      for (const promotion of ['q', 'r', 'b', 'n'] as PieceKind[]) {
        const m: Move = { from, to, piece: 'p', capture, promotion };
        if (enPassant) m.enPassant = true;
        if (capturedSquare) m.capturedSquare = capturedSquare;
        out.push(m);
      }
    } else {
      const m: Move = { from, to, piece: 'p', capture };
      if (enPassant) m.enPassant = true;
      if (capturedSquare) m.capturedSquare = capturedSquare;
      out.push(m);
    }
  };

  // Forward one (and two from home).
  const oneX = x + f.x;
  const oneY = y + f.y;
  if (isPlayable(oneX, oneY) && at(board, oneX, oneY) === null) {
    pushPawn({ x: oneX, y: oneY }, false);
    if (!p.hasMoved) {
      const twoX = oneX + f.x;
      const twoY = oneY + f.y;
      if (isPlayable(twoX, twoY) && at(board, twoX, twoY) === null) {
        out.push({ from, to: { x: twoX, y: twoY }, piece: 'p', capture: false, double: true });
      }
    }
  }

  // Diagonal captures + en passant.
  for (const perp of [l, neg(l)]) {
    const cx = oneX + perp.x;
    const cy = oneY + perp.y;
    if (!isPlayable(cx, cy)) continue;
    const t = at(board, cx, cy);
    if (t && canCapture(t, color, alive)) {
      pushPawn({ x: cx, y: cy }, true);
    } else if (t === null && ep && ep.skipped.x === cx && ep.skipped.y === cy) {
      const captured = at(board, ep.pawn.x, ep.pawn.y);
      if (captured && captured.kind === 'p' && captured.color !== color) {
        pushPawn({ x: cx, y: cy }, true, ep.pawn, true);
      }
    }
  }

  return out;
};

/**
 * Castling moves for `color`'s king. Enforces: king and rook unmoved, squares
 * between them empty, and the king not currently in, passing through, or
 * landing on an attacked square. King-side moves toward the army's right
 * (the near rook, index 7); queen-side toward the left (the far rook, index 0).
 */
const castleMoves = (board: Square[], color: Color, alive: readonly Color[]): Move[] => {
  const frame = FRAMES[color];
  const kingSq = frame.kingSq;
  const king = at(board, kingSq.x, kingSq.y);
  if (!king || king.kind !== 'k' || king.color !== color || king.hasMoved) return [];

  const opponents = alive.filter((c) => c !== color);
  if (isAttacked(board, kingSq.x, kingSq.y, opponents)) return [];

  const out: Move[] = [];
  const tryside = (
    dir: Coord,
    rookSteps: number,
    betweenCount: number,
    side: 'king' | 'queen',
  ): void => {
    const rookSq = add(kingSq, mul(dir, rookSteps));
    const rook = at(board, rookSq.x, rookSq.y);
    if (!rook || rook.kind !== 'r' || rook.color !== color || rook.hasMoved) return;
    // Squares between king and rook must be empty.
    for (let i = 1; i <= betweenCount; i++) {
      const s = add(kingSq, mul(dir, i));
      if (at(board, s.x, s.y) !== null) return;
    }
    // King must not pass through or land on an attacked square.
    for (let i = 1; i <= 2; i++) {
      const s = add(kingSq, mul(dir, i));
      if (isAttacked(board, s.x, s.y, opponents)) return;
    }
    out.push({
      from: kingSq,
      to: add(kingSq, mul(dir, 2)),
      piece: 'k',
      capture: false,
      castle: side,
      rookFrom: rookSq,
      rookTo: add(kingSq, mul(dir, 1)),
    });
  };

  tryside(frame.right, 3, 2, 'king');
  tryside(frame.left, 4, 3, 'queen');
  return out;
};

/** Pseudo-legal moves for the piece at (x,y); [] if it is not `color`'s piece. */
export const pseudoMoves = (
  board: Square[],
  color: Color,
  x: number,
  y: number,
  alive: readonly Color[],
  ep: EnPassantTarget | null,
): Move[] => {
  const p = board[idx(x, y)];
  if (!p || p.color !== color) return [];
  switch (p.kind) {
    case 'p':
      return pawnMoves(board, color, x, y, alive, ep);
    case 'n':
      return stepMoves(KNIGHT_OFFSETS, board, color, x, y, alive, 'n');
    case 'k':
      return [...stepMoves(KING_OFFSETS, board, color, x, y, alive, 'k'), ...castleMoves(board, color, alive)];
    case 'r':
      return slideMoves(ORTHO_DIRS, board, color, x, y, alive, 'r');
    case 'b':
      return slideMoves(DIAG_DIRS, board, color, x, y, alive, 'b');
    case 'q':
      return slideMoves([...ORTHO_DIRS, ...DIAG_DIRS], board, color, x, y, alive, 'q');
    default:
      return [];
  }
};

/**
 * Apply a move to a board immutably, returning the next board. Handles normal
 * moves, promotions, en passant (removes the pawn at `capturedSquare`) and
 * castling (relocates the rook). Self-contained: reads only the Move.
 */
export const boardAfterMove = (board: Square[], move: Move): Square[] => {
  const b = board.slice();
  const piece = b[idx(move.from.x, move.from.y)];
  if (!piece) throw new Error('boardAfterMove: no piece at origin');
  b[idx(move.from.x, move.from.y)] = null;

  if (move.enPassant && move.capturedSquare) {
    b[idx(move.capturedSquare.x, move.capturedSquare.y)] = null;
  }

  b[idx(move.to.x, move.to.y)] = {
    kind: move.promotion ?? piece.kind,
    color: piece.color,
    hasMoved: true,
  };

  if (move.castle && move.rookFrom && move.rookTo) {
    const rook = b[idx(move.rookFrom.x, move.rookFrom.y)];
    b[idx(move.rookFrom.x, move.rookFrom.y)] = null;
    b[idx(move.rookTo.x, move.rookTo.y)] = rook
      ? { kind: 'r', color: rook.color, hasMoved: true }
      : null;
  }

  return b;
};

/**
 * All legal moves for `color`: pseudo-legal moves filtered so the mover's own
 * king is not left attacked by a living opponent. `alive` is the current
 * living set; gray armies neither move nor attack.
 */
export const legalMovesForColor = (
  board: Square[],
  color: Color,
  alive: readonly Color[],
  ep: EnPassantTarget | null,
): Move[] => {
  if (!alive.includes(color)) return [];
  const kingSq = kingSquare(board, color);
  if (!kingSq) return [];
  const opponents = alive.filter((c) => c !== color);
  const out: Move[] = [];

  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      if (!isPlayable(x, y)) continue;
      const p = board[idx(x, y)];
      if (!p || p.color !== color) continue;
      for (const m of pseudoMoves(board, color, x, y, alive, ep)) {
        const nb = boardAfterMove(board, m);
        // The king's post-move square: its destination for a king move, else unchanged.
        const ks = m.piece === 'k' ? m.to : kingSq;
        if (!isAttacked(nb, ks.x, ks.y, opponents)) out.push(m);
      }
    }
  }

  return out;
};
