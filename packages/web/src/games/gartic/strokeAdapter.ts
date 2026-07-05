/**
 * Bridges the two drawing-op representations in play:
 *  - the web canvas op stream (`Stroke` from `lib/strokes`: tuple points,
 *    `kind`-tagged sentinels for undo/clear, used by DrawingCanvas/StrokePlayer)
 *  - the engine's wire format (`StrokeInput`/`DrawStroke` from the gartic
 *    engine: object points, `'undo'`/`'clear'` string sentinels)
 *
 * Note: the engine has no concept of a flood-fill op — `DrawStroke` is just
 * color/size/points. A fill submitted via the shared DrawingCanvas's fill
 * tool round-trips through the server as an ordinary single-point stroke
 * (the `kind: 'fill'` tag is dropped by the engine's validator), so it will
 * redraw as a small dot rather than a flood fill. That's a limitation of the
 * engine's drawing model, not something this adapter can paper over.
 */
import type { DrawStroke, Point as EnginePoint, StrokeInput } from '@parlour/games/gartic/engine.js';
import { isClear, isUndo, type Point as WebPoint, type Stroke as WebStroke } from '../../lib/strokes';

/** Convert a locally-accumulated op stream into the engine's submitDrawing payload. */
export function toStrokeInputs(ops: readonly WebStroke[]): StrokeInput[] {
  return ops.map((op): StrokeInput => {
    if (isUndo(op)) return 'undo';
    if (isClear(op)) return 'clear';
    return {
      color: op.color,
      size: op.size,
      points: op.points.map(([x, y]): EnginePoint => ({ x: Math.round(x), y: Math.round(y) })),
    };
  });
}

/** Convert committed (already-resolved, sentinel-free) engine strokes into web ops for display. */
export function toWebStrokes(strokes: readonly DrawStroke[]): WebStroke[] {
  return strokes.map((s) => ({
    color: s.color,
    size: s.size,
    points: s.points.map((p): WebPoint => [p.x, p.y]),
  }));
}
