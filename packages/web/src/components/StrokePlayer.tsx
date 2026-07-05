import { useEffect, useRef } from 'react';
import { resolveStrokes, type Stroke } from '../lib/strokes';
import { LOGICAL_H, LOGICAL_W, prepareCanvas, renderOps } from './canvasPaint';
import './DrawingCanvas.css';

interface StrokePlayerProps {
  strokes: readonly Stroke[];
  className?: string;
}

/** Read-only playback of an op stream, resolving undo/clear and replaying fills. */
export function StrokePlayer({ strokes, className }: StrokePlayerProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const prepared = prepareCanvas(canvas);
    if (!prepared) return;
    renderOps(canvas, prepared, resolveStrokes(strokes));
  }, [strokes]);

  return (
    <div className={['draw', className].filter(Boolean).join(' ')}>
      <canvas ref={ref} className="draw__canvas" width={LOGICAL_W} height={LOGICAL_H} />
    </div>
  );
}
