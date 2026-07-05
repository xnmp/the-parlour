import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { appendSampled, CLEAR, fillOp, resolveStrokes, UNDO, type Stroke } from '../lib/strokes';
import { LOGICAL_H, LOGICAL_W, PAPER, prepareCanvas, renderOps } from './canvasPaint';
import './DrawingCanvas.css';

// 12 swatches: black + white + 10 colors.
const PALETTE = [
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

// Must match the drawasaurus engine's stroke validation (docs/games/drawasaurus.md).
const SIZES = [4, 10, 22] as const;

type Tool = 'brush' | 'eraser' | 'fill';

interface DrawingCanvasProps {
  strokes: readonly Stroke[];
  onStroke?: (s: Stroke) => void;
  disabled?: boolean;
}

export function DrawingCanvas({ strokes, onStroke, disabled = false }: DrawingCanvasProps) {
  const [tool, setTool] = useState<Tool>('brush');
  const [color, setColor] = useState<string>('#16130f');
  const [size, setSize] = useState<number>(SIZES[1]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const current = useRef<Stroke | null>(null);

  const repaint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prepared = prepareCanvas(canvas);
    if (!prepared) return;
    const committed = resolveStrokes(strokes);
    const live = current.current;
    renderOps(canvas, prepared, live ? [...committed, live] : committed);
  }, [strokes]);

  useEffect(repaint, [repaint]);

  const toLogical = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    return [Math.min(Math.max(x, 0), LOGICAL_W), Math.min(Math.max(y, 0), LOGICAL_H)];
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (disabled || !onStroke) return;
    const [x, y] = toLogical(e);
    if (tool === 'fill') {
      onStroke(fillOp(color, x, y));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const inkColor = tool === 'eraser' ? PAPER : color;
    current.current = { color: inkColor, size, points: appendSampled([], x, y) };
    repaint();
  };

  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (!drawing.current || !current.current) return;
    const [x, y] = toLogical(e);
    current.current = { ...current.current, points: appendSampled(current.current.points, x, y) };
    repaint();
  };

  const finish = (): void => {
    if (!drawing.current) return;
    drawing.current = false;
    const s = current.current;
    current.current = null;
    if (s && s.points.length > 0) onStroke?.(s);
    repaint();
  };

  const active = !disabled && !!onStroke;
  const canvasCursor = tool === 'fill' ? 'draw__canvas--fill' : 'draw__canvas--live';

  return (
    <div className="draw">
      <canvas
        ref={canvasRef}
        className={`draw__canvas ${active ? canvasCursor : ''}`}
        width={LOGICAL_W}
        height={LOGICAL_H}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        onPointerLeave={finish}
      />
      {active && (
        <div className="draw__tools">
          <div className="draw__group" role="radiogroup" aria-label="Tool">
            {(['brush', 'eraser', 'fill'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tool === t}
                className={`draw__tool ${tool === t ? 'is-on' : ''}`}
                onClick={() => setTool(t)}
              >
                {t === 'brush' ? 'Brush' : t === 'eraser' ? 'Eraser' : 'Fill'}
              </button>
            ))}
          </div>

          <div className="draw__swatches" role="radiogroup" aria-label="Ink">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={color === c}
                aria-label={`Ink ${c}`}
                className={`draw__swatch ${color === c ? 'is-on' : ''}`}
                style={{ background: c }}
                onClick={() => {
                  setColor(c);
                  if (tool === 'eraser') setTool('brush');
                }}
              />
            ))}
          </div>

          <div className="draw__sizes" role="radiogroup" aria-label="Brush size">
            {SIZES.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={size === n}
                aria-label={`Brush ${n}`}
                className={`draw__size ${size === n ? 'is-on' : ''}`}
                onClick={() => setSize(n)}
              >
                <span className="draw__dot" style={{ width: n, height: n }} />
              </button>
            ))}
          </div>

          <div className="draw__ops">
            <button type="button" className="draw__op" onClick={() => onStroke?.(UNDO)}>
              Undo
            </button>
            <button type="button" className="draw__op" onClick={() => onStroke?.(CLEAR)}>
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
