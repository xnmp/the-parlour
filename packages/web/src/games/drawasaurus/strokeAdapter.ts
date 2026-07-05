/**
 * Bridges the two drawing-op representations in play:
 *  - the web canvas op stream (`Stroke` from `lib/strokes`: tuple points,
 *    `kind`-tagged sentinels for undo/clear, used by DrawingCanvas/StrokePlayer)
 *  - the drawasaurus engine's wire format (`DrawOp`/`StrokeInput` from
 *    packages/games/src/games/drawasaurus/drawing.ts: object points, a real
 *    `fill` op kind, and `{color:'undo'}`/`{color:'clear'}` object sentinels).
 *
 * Unlike gartic's engine, drawasaurus's model already has a first-class fill
 * op, so — unlike gartic's adapter — fills round-trip losslessly here.
 */
import type { DrawOp, StrokeInput } from '@parlour/games/drawasaurus/engine.js';
import {
  CLEAR,
  isClear,
  isFill,
  isUndo,
  UNDO,
  type Point as WebPoint,
  type Stroke as WebStroke,
} from '../../lib/strokes';

/** Convert one locally-accumulated web op into the engine's `stroke` action payload. */
export function toStrokeInput(op: WebStroke): StrokeInput {
  if (isUndo(op)) return { color: 'undo' };
  if (isClear(op)) return { color: 'clear' };
  if (isFill(op)) {
    const anchor: WebPoint = op.points[0] ?? [0, 0];
    const point: readonly [{ x: number; y: number }] = [
      { x: Math.round(anchor[0]), y: Math.round(anchor[1]) },
    ];
    return { color: op.color, points: point };
  }
  return {
    color: op.color,
    size: op.size,
    points: op.points.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })),
  };
}

/** Convert committed (already-resolved, sentinel-free) engine ops into web ops for display. */
export function toWebStrokes(ops: readonly DrawOp[]): WebStroke[] {
  return ops.map((op): WebStroke => {
    const points: WebPoint[] = op.points.map((p): WebPoint => [p.x, p.y]);
    return op.kind === 'fill'
      ? { kind: 'fill', color: op.color, size: 0, points }
      : { color: op.color, size: op.size, points };
  });
}

/**
 * Best-effort parse of a raw `stroke` game-event payload (the exact
 * `StrokeInput` the drawer sent) into a web op, for a watcher's live-tail
 * buffer (see DrawStage.tsx). Returns null for anything unrecognized rather
 * than throwing — the tail is a belt-and-braces smoothing layer, never a
 * source of truth (the view's `ops` already carries the resolved list).
 */
export function fromStrokeInput(raw: unknown): WebStroke | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { color, size, points } = raw as { color?: unknown; size?: unknown; points?: unknown };
  if (color === 'undo') return UNDO;
  if (color === 'clear') return CLEAR;
  if (typeof color !== 'string' || !Array.isArray(points)) return null;

  const parsed: WebPoint[] = [];
  for (const p of points) {
    if (typeof p !== 'object' || p === null) return null;
    const { x, y } = p as { x?: unknown; y?: unknown };
    if (typeof x !== 'number' || typeof y !== 'number') return null;
    parsed.push([x, y]);
  }
  if (parsed.length === 0) return null;

  return typeof size === 'number'
    ? { color, size, points: parsed }
    : { kind: 'fill', color, size: 0, points: parsed };
}
