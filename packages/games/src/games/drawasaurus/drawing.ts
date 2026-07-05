import { IllegalActionError } from '@parlour/shared';

/**
 * Drawing-op model + validation for Drawasaurus. Mirrors the shared
 * DrawingCanvas spec (docs/SPEC-web.md, packages/web/src/components/
 * DrawingCanvas.tsx): a fixed 960x540 logical canvas, a 12-swatch palette
 * (10 colors + black/white), and three brush sizes. See
 * docs/games/drawasaurus.md "Drawing" for the exact validation rules.
 */

/** Logical canvas size; all stroke points are integers within these bounds. */
export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;

/** Allowed brush sizes, in logical px. */
export const BRUSH_SIZES = [4, 10, 22] as const;

/**
 * The 12-swatch palette (10 colors + black/white), matching
 * packages/web/src/components/DrawingCanvas.tsx's PALETTE exactly.
 */
export const PALETTE = [
  '#16130f', // black
  '#f2e8d5', // white
  '#d9a441', // brass
  '#a9781f', // amber
  '#e2634f', // coral
  '#c25b3a', // burnt orange
  '#b5788f', // rose
  '#7a5a8f', // plum
  '#3e8f83', // teal
  '#2c5545', // felt
  '#8f9a5b', // olive
  '#6f8fa8', // slate
] as const;

/**
 * The client's eraser tool is not a distinct op — it paints with the
 * canvas's paper (background) color instead — so that color is accepted as
 * a stroke/fill color too, alongside the 12-swatch palette.
 */
export const PAPER_COLOR = '#efe6d2';

const MAX_POINTS_PER_STROKE = 2000;

/** An integer point on the 960x540 logical canvas. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A committed pen stroke. */
export interface Stroke {
  readonly kind: 'stroke';
  readonly color: string;
  readonly size: number;
  readonly points: readonly Point[];
}

/** A bucket-fill op: one anchor point, no brush size. */
export interface Fill {
  readonly kind: 'fill';
  readonly color: string;
  readonly points: readonly [Point];
}

/** One drawing op as stored in state / broadcast for late joiners. */
export type DrawOp = Stroke | Fill;

/**
 * Raw client payload for a `{ type: 'stroke' }` action: a real stroke or
 * fill op, or an 'undo' / 'clear' sentinel — named via `color`, per the
 * shared DrawingCanvas convention. Treated as untrusted; validated by
 * `resolveStroke` before anything is stored.
 */
export type StrokeInput =
  | { readonly color: string; readonly size: number; readonly points: readonly Point[] }
  | { readonly color: string; readonly points: readonly [Point] }
  | { readonly color: 'undo' }
  | { readonly color: 'clear' };

function isValidColor(color: unknown): color is string {
  return (
    typeof color === 'string' &&
    ((PALETTE as readonly string[]).includes(color) || color === PAPER_COLOR)
  );
}

function isValidSize(size: unknown): size is number {
  return typeof size === 'number' && (BRUSH_SIZES as readonly number[]).includes(size);
}

function validatePoint(raw: unknown): Point {
  if (typeof raw !== 'object' || raw === null) {
    throw new IllegalActionError('drawasaurus: malformed stroke point');
  }
  const { x, y } = raw as { x?: unknown; y?: unknown };
  if (!Number.isInteger(x) || !Number.isInteger(y)) {
    throw new IllegalActionError('drawasaurus: stroke points must have integer x/y');
  }
  const px = x as number;
  const py = y as number;
  if (px < 0 || px > CANVAS_WIDTH || py < 0 || py > CANVAS_HEIGHT) {
    throw new IllegalActionError(
      `drawasaurus: stroke points must be within ${CANVAS_WIDTH}x${CANVAS_HEIGHT}`,
    );
  }
  return { x: px, y: py };
}

/**
 * Resolves one raw client stroke payload against the current op list:
 * `color: 'undo'` pops the last op, `color: 'clear'` empties the list;
 * otherwise the payload is validated and appended — as a stroke if it
 * carries a brush `size`, or a fill (exactly one point) if it doesn't.
 * Mirrors gartic's undo/clear handling (packages/games/src/games/gartic/
 * engine.ts's `resolveStrokes`), one op at a time instead of a batch.
 */
export function resolveStroke(ops: readonly DrawOp[], input: unknown): readonly DrawOp[] {
  if (typeof input !== 'object' || input === null) {
    throw new IllegalActionError('drawasaurus: malformed stroke');
  }
  const { color, size, points } = input as { color?: unknown; size?: unknown; points?: unknown };

  if (color === 'undo') return ops.slice(0, -1);
  if (color === 'clear') return [];

  if (!isValidColor(color)) {
    throw new IllegalActionError('drawasaurus: invalid stroke color');
  }
  if (!Array.isArray(points) || points.length === 0) {
    throw new IllegalActionError('drawasaurus: stroke must have at least one point');
  }

  if (size === undefined) {
    if (points.length !== 1) {
      throw new IllegalActionError('drawasaurus: fill must have exactly one point');
    }
    const fill: Fill = { kind: 'fill', color, points: [validatePoint(points[0])] };
    return [...ops, fill];
  }

  if (!isValidSize(size)) {
    throw new IllegalActionError('drawasaurus: invalid brush size');
  }
  if (points.length > MAX_POINTS_PER_STROKE) {
    throw new IllegalActionError(`drawasaurus: stroke exceeds ${MAX_POINTS_PER_STROKE} points`);
  }
  const stroke: Stroke = { kind: 'stroke', color, size, points: points.map(validatePoint) };
  return [...ops, stroke];
}
