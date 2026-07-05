import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Action, DrawOp } from '@parlour/games/drawasaurus/engine.js';
import { DrawingCanvas } from '../../components/DrawingCanvas';
import { StrokePlayer } from '../../components/StrokePlayer';
import type { Stroke as WebStroke } from '../../lib/strokes';
import { fromStrokeInput, toStrokeInput, toWebStrokes } from './strokeAdapter';

interface DrawStageProps {
  isDrawer: boolean;
  ops: readonly DrawOp[];
  send: (action: Action) => void;
  onEvent: (cb: (e: { type: string; [k: string]: unknown }) => void) => () => void;
}

/**
 * The canvas area: an interactive `DrawingCanvas` for the drawer (brush
 * cursor preview ring included — see docs/DESIGN-BAR.md), or a read-only
 * `StrokePlayer` replay for everyone else. Mount this keyed by turn (e.g.
 * `key={`${round}-${drawer}`}`) so both local op logs reset for free on a
 * new turn instead of needing an effect to clear them.
 */
export function DrawStage({ isDrawer, ops, send, onEvent }: DrawStageProps) {
  // Drawer: local-first op log, seeded from the view (covers reconnect
  // mid-turn) and appended to optimistically. Never reconciled from the
  // server — only the drawer can draw, so there's nothing to race against.
  const [drawerOps, setDrawerOps] = useState<WebStroke[]>(() => toWebStrokes(ops));
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  // Watcher: `view.ops` is always fresh (the server sends a gameView before
  // every stroke event, so it's never stale — see docs/games/drawasaurus.md).
  // We still fold in live `stroke` events between renders as a
  // belt-and-braces smoothing layer, discarding the tail the instant a new
  // view catches up to it (an "adjust state while rendering" reset, not an
  // effect — see https://react.dev/learn/you-might-not-need-an-effect).
  const [seenLen, setSeenLen] = useState(ops.length);
  const [tail, setTail] = useState<WebStroke[]>([]);
  if (!isDrawer && ops.length !== seenLen) {
    setSeenLen(ops.length);
    setTail([]);
  }

  useEffect(() => {
    if (isDrawer) return;
    return onEvent((e) => {
      if (e.type !== 'stroke') return;
      const web = fromStrokeInput(e.stroke);
      if (web) setTail((t) => [...t, web]);
    });
  }, [isDrawer, onEvent]);

  const handleStroke = (op: WebStroke): void => {
    setDrawerOps((prev) => [...prev, op]);
    send({ type: 'stroke', stroke: toStrokeInput(op) });
  };

  const trackCursor = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div className="dz-stage" data-testid="draw-canvas">
      {isDrawer ? (
        <div
          className="dz-stage__interactive"
          onPointerMove={trackCursor}
          onPointerLeave={() => setCursor(null)}
        >
          <DrawingCanvas strokes={drawerOps} onStroke={handleStroke} />
          {cursor && (
            <span
              className="dz-stage__cursor-ring"
              style={{ left: cursor.x, top: cursor.y }}
              aria-hidden="true"
            />
          )}
        </div>
      ) : (
        <StrokePlayer strokes={[...toWebStrokes(ops), ...tail]} />
      )}
    </div>
  );
}
