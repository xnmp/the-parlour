/**
 * Tetromino geometry: SRS shapes, spawn positions, and the guideline wall-kick
 * tables (standard JLSTZ table + the Arika/guideline I table).
 *
 * Coordinate system: board coordinates with x increasing rightward and y
 * increasing DOWNWARD. Cells within a piece are stored as [col, row] offsets
 * inside the piece's bounding box; absolute cells are (x + col, y + row).
 *
 * The published SRS kick tables use y-UP; every dy here has been negated so the
 * tables read directly in our y-DOWN board space.
 */

export type PieceKind = 'I' | 'J' | 'L' | 'O' | 'S' | 'T' | 'Z';

/** Rotation state: 0 = spawn, 1 = clockwise, 2 = 180, 3 = counter-clockwise. */
export type Rot = 0 | 1 | 2 | 3;

/** An active tetromino: its kind, bounding-box origin (x,y) and rotation. */
export interface Piece {
  readonly kind: PieceKind;
  readonly x: number;
  readonly y: number;
  readonly rot: Rot;
}

/** The canonical 7-bag contents in fixed order (shuffled per bag by the rng). */
export const PIECES: readonly PieceKind[] = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

type Offset = readonly [number, number];
type ShapeRots = readonly [
  readonly Offset[],
  readonly Offset[],
  readonly Offset[],
  readonly Offset[],
];

/** Occupied [col,row] cells per rotation state, in the SRS bounding box. */
const SHAPES: Readonly<Record<PieceKind, ShapeRots>> = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
  O: [
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [0, 1], [1, 1]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
};

/** Bounding-box spawn x per kind (y is always 0 — the hidden buffer top). */
const SPAWN_X: Readonly<Record<PieceKind, number>> = {
  I: 3,
  J: 3,
  L: 3,
  O: 4,
  S: 3,
  T: 3,
  Z: 3,
};

/** A freshly spawned piece of `kind` at its guideline spawn position. */
export function spawn(kind: PieceKind): Piece {
  return { kind, x: SPAWN_X[kind], y: 0, rot: 0 };
}

/** Absolute board cells occupied by `piece`, as [x,y] pairs. */
export function cells(piece: Piece): readonly (readonly [number, number])[] {
  const shape = SHAPES[piece.kind][piece.rot];
  return shape.map(([cx, cy]) => [piece.x + cx, piece.y + cy] as const);
}

// Standard SRS wall-kick data (dy negated into y-DOWN board coordinates).
const JLSTZ_KICKS: Readonly<Record<string, readonly Offset[]>> = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const I_KICKS: Readonly<Record<string, readonly Offset[]>> = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

export type RotateDir = 'cw' | 'ccw';

/** The target rotation state after turning `dir` from `rot`. */
export function nextRot(rot: Rot, dir: RotateDir): Rot {
  return (((rot + (dir === 'cw' ? 1 : 3)) % 4) as Rot);
}

/**
 * Ordered kick offsets to attempt for a rotation. O never displaces; JLSTZ and
 * I use their respective guideline tables.
 */
export function kickOffsets(kind: PieceKind, from: Rot, to: Rot): readonly Offset[] {
  if (kind === 'O') return [[0, 0]];
  const key = `${from}>${to}`;
  const table = kind === 'I' ? I_KICKS : JLSTZ_KICKS;
  return table[key] ?? [[0, 0]];
}
