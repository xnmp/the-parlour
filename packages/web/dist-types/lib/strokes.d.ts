/**
 * Drawing stroke model + pure geometry, shared by DrawingCanvas / StrokePlayer.
 * Logical coordinate space is 960×540; points are integers.
 */
export type Point = [number, number];
export interface Stroke {
    color: string;
    size: number;
    points: Point[];
}
/** Sentinel strokes carry no points; their `color` names the operation. */
export declare const UNDO: Stroke;
export declare const CLEAR: Stroke;
export declare const isUndo: (s: Stroke) => boolean;
export declare const isClear: (s: Stroke) => boolean;
export declare const isSentinel: (s: Stroke) => boolean;
/** Minimum travel between sampled points, in logical px. */
export declare const MIN_SAMPLE_DIST = 4;
export declare const distance: (a: Point, b: Point) => number;
/**
 * Append `(x, y)` to `points` only if it is at least `minDist` from the last
 * sample (thinning a raw pointer trail). Pure — returns a new array when it
 * appends, otherwise the original reference.
 */
export declare function appendSampled(points: Point[], x: number, y: number, minDist?: number): Point[];
/**
 * Fold a raw stroke stream (which may contain undo/clear sentinels) into the
 * concrete strokes that should be painted, oldest → newest. Undo pops the last
 * painted stroke; clear empties the canvas.
 */
export declare function resolveStrokes(raw: readonly Stroke[]): Stroke[];
//# sourceMappingURL=strokes.d.ts.map