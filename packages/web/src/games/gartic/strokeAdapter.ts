/**
 * Bridges the two drawing-op representations in play:
 *  - the web canvas op stream (`Stroke` from `lib/strokes`: tuple points,
 *    `kind`-tagged sentinels for undo/clear/fill, used by
 *    DrawingCanvas/StrokePlayer)
 *  - the engine's wire format (`StrokeInput`/`DrawStroke` from the gartic
 *    engine: object points, `'undo'`/`'clear'` string sentinels, and
 *    `kind: 'fill'` on the committed op itself)
 *
 * A fill submitted via the shared DrawingCanvas's fill tool now round-trips
 * faithfully: `kind: 'fill'` survives both directions, so StrokePlayer
 * replays it as a real flood fill rather than a single-point dot.
 */
import type { DrawStroke, Point as EnginePoint, StrokeInput } from '@parlour/games/gartic/engine.js';
import { isClear, isFill, isUndo, type Point as WebPoint, type Stroke as WebStroke } from '../../lib/strokes';

/** Convert a locally-accumulated op stream into the engine's submitDrawing payload. */
export function toStrokeInputs(ops: readonly WebStroke[]): StrokeInput[] {
  return ops.map((op): StrokeInput => {
    if (isUndo(op)) return 'undo';
    if (isClear(op)) return 'clear';
    const points = op.points.map(([x, y]): EnginePoint => ({ x: Math.round(x), y: Math.round(y) }));
    return isFill(op) ? { kind: 'fill', color: op.color, size: op.size, points } : { color: op.color, size: op.size, points };
  });
}

/** Convert committed (already-resolved, sentinel-free) engine strokes into web ops for display. */
export function toWebStrokes(strokes: readonly DrawStroke[]): WebStroke[] {
  return strokes.map((s) => {
    const points = s.points.map((p): WebPoint => [p.x, p.y]);
    return s.kind === 'fill' ? { kind: 'fill', color: s.color, size: s.size, points } : { color: s.color, size: s.size, points };
  });
}
