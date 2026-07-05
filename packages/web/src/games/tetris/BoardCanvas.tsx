import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { ActivePieceView } from '@parlour/games/tetris/engine.js';
import type { CellChar } from './colors';
import { PIECE_COLORS } from './colors';
import { COLS, HIDDEN_ROWS, VISIBLE_ROWS, drawActive, drawGhost, drawStack, drawWell } from './render';

const TRAIL_MS = 130;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

interface Trail {
  readonly cols: number[];
  readonly yTop: number;
  readonly yBottom: number;
  readonly kind: CellChar;
  readonly born: number;
}

export interface BoardHandle {
  /** Streak the drop columns from the piece down to its landing (~2 frames). */
  spawnTrail(
    cells: readonly (readonly [number, number])[],
    activeY: number,
    ghostY: number,
    kind: CellChar,
  ): void;
}

interface Props {
  readonly board: readonly string[];
  readonly active: ActivePieceView | null;
  readonly alive: boolean;
  readonly cell: number;
  readonly reducedMotion: boolean;
}

/**
 * The viewer's own playfield, drawn on a DPR-scaled canvas. Base frames redraw
 * on every server view (a React effect); the hard-drop trail animates on its
 * own short rAF loop so it never waits on — or blocks — input.
 */
export const BoardCanvas = forwardRef<BoardHandle, Props>(function BoardCanvas(props, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const trailRef = useRef<Trail | null>(null);
  const rafRef = useRef(0);

  const draw = (): void => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { board, active, alive, cell } = propsRef.current;
    drawWell(ctx, cell);
    drawStack(ctx, board, cell, !alive);
    if (alive && active) {
      drawGhost(ctx, active, cell);
      drawActive(ctx, active, cell);
    }
    const trail = trailRef.current;
    if (trail) {
      const age = now() - trail.born;
      const alpha = Math.max(0, 1 - age / TRAIL_MS) * 0.5;
      const { hi } = PIECE_COLORS[trail.kind];
      ctx.globalAlpha = alpha;
      ctx.fillStyle = hi;
      const top = (trail.yTop - HIDDEN_ROWS) * cell;
      const h = (trail.yBottom - trail.yTop + 1) * cell;
      for (const cx of trail.cols) ctx.fillRect(cx * cell + 2, Math.max(0, top), cell - 4, h);
      ctx.globalAlpha = 1;
    }
  };

  // Size + DPR scale once per cell size; redraw immediately after.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = COLS * props.cell;
    const h = VISIBLE_ROWS * props.cell;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // Only the width is pinned; CSS `height:auto` keeps the 1:2 aspect so the
    // board scales down cleanly on narrow viewports without distortion.
    canvas.style.width = `${w}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.cell]);

  // Repaint on every server view update.
  useEffect(draw);

  useImperativeHandle(
    ref,
    (): BoardHandle => ({
      spawnTrail(cells, activeY, ghostY, kind) {
        if (propsRef.current.reducedMotion || cells.length === 0) return;
        const dy = ghostY - activeY;
        const ys = cells.map(([, y]) => y);
        trailRef.current = {
          cols: [...new Set(cells.map(([x]) => x))],
          yTop: Math.min(...ys),
          yBottom: Math.max(...ys) + dy,
          kind,
          born: now(),
        };
        if (rafRef.current) return; // a loop is already running
        const loop = (): void => {
          const t = trailRef.current;
          if (t && now() - t.born >= TRAIL_MS) trailRef.current = null;
          draw();
          if (trailRef.current) {
            rafRef.current = requestAnimationFrame(loop);
          } else {
            rafRef.current = 0;
          }
        };
        rafRef.current = requestAnimationFrame(loop);
      },
    }),
  );

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return (
    <canvas
      ref={canvasRef}
      className="tetris__canvas"
      data-testid="tetris-board"
      role="img"
      aria-label="Your playfield"
    />
  );
});
