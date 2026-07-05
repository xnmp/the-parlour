/**
 * Drawing op model + pure geometry, shared by DrawingCanvas / StrokePlayer.
 * Logical coordinate space is 960×540; points are integers.
 *
 * An op stream is a discriminated list. `kind` (absent = 'stroke') selects:
 *   - stroke : paint a polyline in `color`/`size`
 *   - fill   : flood-fill the current bitmap at points[0] with `color`
 *   - undo   : pop the last paintable op (stroke or fill)
 *   - clear  : empty the canvas
 * The eraser is not a distinct kind — it is a normal stroke drawn in the
 * canvas paper color (purely client-side).
 */

export type Point = [number, number];

export type StrokeKind = 'stroke' | 'fill' | 'undo' | 'clear';

export interface Stroke {
  /** Absent means a normal paint stroke. */
  kind?: StrokeKind;
  color: string;
  size: number;
  points: Point[];
}

export const UNDO: Stroke = { kind: 'undo', color: 'undo', size: 0, points: [] };
export const CLEAR: Stroke = { kind: 'clear', color: 'clear', size: 0, points: [] };

export const fillOp = (color: string, x: number, y: number): Stroke => ({
  kind: 'fill',
  color,
  size: 0,
  points: [[Math.round(x), Math.round(y)]],
});

export const opKind = (s: Stroke): StrokeKind => s.kind ?? 'stroke';
export const isUndo = (s: Stroke): boolean => opKind(s) === 'undo';
export const isClear = (s: Stroke): boolean => opKind(s) === 'clear';
export const isFill = (s: Stroke): boolean => opKind(s) === 'fill';
/** Paintable ops leave marks on the canvas (strokes and fills). */
export const isPaintable = (s: Stroke): boolean => {
  const k = opKind(s);
  return k === 'stroke' || k === 'fill';
};

/** Minimum travel between sampled points, in logical px. */
export const MIN_SAMPLE_DIST = 4;

export const distance = (a: Point, b: Point): number => {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return Math.hypot(dx, dy);
};

/**
 * Append `(x, y)` to `points` only if it is at least `minDist` from the last
 * sample (thinning a raw pointer trail). Pure — returns a new array when it
 * appends, otherwise the original reference.
 */
export function appendSampled(
  points: Point[],
  x: number,
  y: number,
  minDist: number = MIN_SAMPLE_DIST,
): Point[] {
  const p: Point = [Math.round(x), Math.round(y)];
  const last = points[points.length - 1];
  if (last && distance(last, p) < minDist) return points;
  return [...points, p];
}

/**
 * Fold an op stream into the concrete paintable ops (strokes + fills), oldest →
 * newest, resolving undo/clear. Undo pops the last paintable op; clear empties.
 * Fill ops are kept in place so the renderer can replay them on the bitmap.
 */
export function resolveStrokes(raw: readonly Stroke[]): Stroke[] {
  const out: Stroke[] = [];
  for (const s of raw) {
    const k = opKind(s);
    if (k === 'clear') out.length = 0;
    else if (k === 'undo') out.pop();
    else out.push(s); // stroke or fill
  }
  return out;
}
