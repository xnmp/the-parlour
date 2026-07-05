/**
 * 4-Player Chess — board geometry, piece model and initial setup.
 *
 * The board is a 14×14 grid with the four 3×3 corners removed (the classic
 * cross). All geometry lives here; nothing in this file knows about moves or
 * game flow. Every export is pure and free of side effects.
 */

/** The four armies, indexed by seat: 0 red, 1 blue, 2 yellow, 3 green. */
export type Color = 'red' | 'blue' | 'yellow' | 'green';

/** Piece kinds, single lowercase letters (king, queen, rook, bishop, knight, pawn). */
export type PieceKind = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

/** A piece occupying one square. `hasMoved` gates castling and pawn double-steps. */
export interface Piece {
  kind: PieceKind;
  color: Color;
  hasMoved: boolean;
}

/** A board cell: a piece or an empty square. */
export type Square = Piece | null;

/** Integer board coordinate, x = file (0–13), y = rank (0–13). */
export interface Coord {
  x: number;
  y: number;
}

/**
 * A fully-resolved move. Produced by the generator, consumed by the reducer.
 * `capture` is true for any capture (including en passant). Optional fields
 * describe special moves so that {@link boardAfterMove} is self-contained.
 */
export interface Move {
  from: Coord;
  to: Coord;
  piece: PieceKind;
  capture: boolean;
  /** Present iff this move promotes a pawn (one Move per q/r/b/n choice). */
  promotion?: PieceKind;
  /** Present iff this is a castling move. */
  castle?: 'king' | 'queen';
  /** True iff this capture is en passant. */
  enPassant?: boolean;
  /** True iff this is a pawn two-square advance (sets the e.p. target). */
  double?: boolean;
  /** For en passant: the square of the pawn being removed (differs from `to`). */
  capturedSquare?: Coord;
  /** For castling: where the rook starts and lands. */
  rookFrom?: Coord;
  rookTo?: Coord;
}

export const BOARD_SIZE = 14;
export const TOTAL_CELLS = BOARD_SIZE * BOARD_SIZE; // 196

/** Turn order, clockwise. Seat index === array index. */
export const SEATS: readonly Color[] = ['red', 'blue', 'yellow', 'green'];

/** Back-rank layout read from each army's own left: R N B Q K B N R. */
export const BACK_RANK_ORDER: readonly PieceKind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

export const COLOR_INITIAL: Record<Color, string> = {
  red: 'R',
  blue: 'B',
  yellow: 'Y',
  green: 'G',
};

export const COLOR_NAME: Record<Color, string> = {
  red: 'Red',
  blue: 'Blue',
  yellow: 'Yellow',
  green: 'Green',
};

export const PIECE_LETTER: Record<PieceKind, string> = {
  k: 'K',
  q: 'Q',
  r: 'R',
  b: 'B',
  n: 'N',
  p: 'P',
};

// --- Direction tables -------------------------------------------------------

export const KNIGHT_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

export const KING_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

export const ORTHO_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export const DIAG_DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

// --- Vector helpers ---------------------------------------------------------

export const add = (a: Coord, b: Coord): Coord => ({ x: a.x + b.x, y: a.y + b.y });
export const mul = (v: Coord, s: number): Coord => ({ x: v.x * s, y: v.y * s });
export const neg = (v: Coord): Coord => ({ x: -v.x, y: -v.y });
export const coordEq = (a: Coord, b: Coord): boolean => a.x === b.x && a.y === b.y;

// --- Geometry ---------------------------------------------------------------

export const inBounds = (x: number, y: number): boolean =>
  x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;

/** A square is in a removed corner iff both coordinates are in an edge triple. */
export const isCorner = (x: number, y: number): boolean =>
  (x < 3 || x > 10) && (y < 3 || y > 10);

/** Playable = on the board and not in a removed corner. */
export const isPlayable = (x: number, y: number): boolean => inBounds(x, y) && !isCorner(x, y);

export const idx = (x: number, y: number): number => y * BOARD_SIZE + x;

/** Map key for from/to lookups in the view. */
export const key = (x: number, y: number): string => `${x},${y}`;

// --- Per-army frames --------------------------------------------------------

/**
 * Everything orientation-dependent for one army.
 *
 * `forward` is the pawn advance direction. `left`/`right` are the army's own
 * left/right when facing forward (right = -left), used for the back-rank
 * ordering, pawn capture diagonals and castling. `kingSq` is the king's home
 * square. `promo(x,y)` is true on the army's promotion rank.
 */
export interface Frame {
  forward: Coord;
  left: Coord;
  right: Coord;
  /** Leftmost playable back-rank square (start of the R N B Q K B N R read). */
  backStart: Coord;
  kingSq: Coord;
  promo: (x: number, y: number) => boolean;
}

/**
 * Promotion rule (chosen line, documented per spec).
 *
 * A pawn promotes on the **11th rank in its travel direction**: Red y===10,
 * Yellow y===3, Blue x===10, Green x===3. On the board's edge files the 11th
 * rank coincides with the furthest playable row, and on central files the
 * 11th rank is reached first — so this equals the spec's "furthest playable
 * row OR the 11th row, whichever comes first". A pawn always lands exactly on
 * this rank (it is reached one step at a time), so no pawn ever overshoots.
 */
export const FRAMES: Record<Color, Frame> = {
  red: {
    forward: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    backStart: { x: 3, y: 0 },
    kingSq: { x: 7, y: 0 },
    promo: (_x, y) => y === 10,
  },
  blue: {
    forward: { x: 1, y: 0 },
    left: { x: 0, y: 1 },
    right: { x: 0, y: -1 },
    backStart: { x: 0, y: 10 },
    kingSq: { x: 0, y: 6 },
    promo: (x, _y) => x === 10,
  },
  yellow: {
    forward: { x: 0, y: -1 },
    left: { x: 1, y: 0 },
    right: { x: -1, y: 0 },
    backStart: { x: 10, y: 13 },
    kingSq: { x: 6, y: 13 },
    promo: (_x, y) => y === 3,
  },
  green: {
    forward: { x: -1, y: 0 },
    left: { x: 0, y: -1 },
    right: { x: 0, y: 1 },
    backStart: { x: 13, y: 3 },
    kingSq: { x: 13, y: 7 },
    promo: (x, _y) => x === 3,
  },
};

export const isPromotionSquare = (color: Color, x: number, y: number): boolean =>
  FRAMES[color].promo(x, y);

// --- Board construction -----------------------------------------------------

/** A 196-cell board of all nulls (index = y*14 + x; corner cells stay null). */
export const createEmptyBoard = (): Square[] => new Array<Square>(TOTAL_CELLS).fill(null);

/**
 * The standard opening position: 16 pieces per army (64 total). Back ranks are
 * laid out R N B Q K B N R from each army's own left, with pawns one step
 * forward. Rotationally symmetric by 90°.
 */
export const createInitialBoard = (): Square[] => {
  const b = createEmptyBoard();
  for (const color of SEATS) {
    const f = FRAMES[color];
    for (let i = 0; i < 8; i++) {
      const sq = add(f.backStart, mul(f.right, i));
      b[idx(sq.x, sq.y)] = { kind: BACK_RANK_ORDER[i]!, color, hasMoved: false };
      const pawn = add(sq, f.forward);
      b[idx(pawn.x, pawn.y)] = { kind: 'p', color, hasMoved: false };
    }
  }
  return b;
};

/** Piece at (x,y), or null when empty or off the playable board. */
export const at = (board: Square[], x: number, y: number): Square =>
  isPlayable(x, y) ? board[idx(x, y)] ?? null : null;

/** Locate an army's king, or null if it has none on the board. */
export const kingSquare = (board: Square[], color: Color): Coord | null => {
  for (let y = 0; y < BOARD_SIZE; y++) {
    for (let x = 0; x < BOARD_SIZE; x++) {
      const p = board[idx(x, y)];
      if (p && p.kind === 'k' && p.color === color) return { x, y };
    }
  }
  return null;
};
