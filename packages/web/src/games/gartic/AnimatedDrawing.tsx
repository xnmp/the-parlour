import { useEffect, useState } from 'react';
import type { DrawStroke } from '@parlour/games/gartic/engine.js';
import { StrokePlayer } from '../../components/StrokePlayer';
import { blankDrawingCaption } from './copy';
import { toWebStrokes } from './strokeAdapter';
import { usePrefersReducedMotion } from './useReducedMotion';

const MS_PER_STROKE = 90;
const MIN_MS = 260;
const MAX_MS = 2200;

interface AnimatedDrawingProps {
  strokes: readonly DrawStroke[];
  /** True while this item is the freshly-revealed one; plays the replay once. */
  active: boolean;
  className?: string;
}

/** Replays `strokes` one at a time when freshly revealed (StrokePlayer replay mode). */
export function AnimatedDrawing({ strokes, active, className }: AnimatedDrawingProps) {
  const reducedMotion = usePrefersReducedMotion();
  const total = strokes.length;
  const animate = active && !reducedMotion && total > 0;
  const [shown, setShown] = useState(() => (animate ? 0 : total));

  if (!animate && shown < total) {
    setShown(total);
  }

  useEffect(() => {
    if (!animate) return;
    const totalMs = Math.min(MAX_MS, Math.max(MIN_MS, total * MS_PER_STROKE));
    const stepMs = totalMs / total;
    const id = setInterval(() => {
      setShown((s) => {
        if (s >= total) {
          clearInterval(id);
          return s;
        }
        return s + 1;
      });
    }, stepMs);
    return () => clearInterval(id);
    // Intentionally runs once at mount: this instance owns one item's
    // one-time reveal timeline, keyed by the parent's item index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (total === 0) {
    return (
      <div className={['gartic-drawing gartic-drawing--blank view-enter', className].filter(Boolean).join(' ')}>
        <p className="gartic-drawing__blank-caption">{blankDrawingCaption}</p>
      </div>
    );
  }

  return <StrokePlayer strokes={toWebStrokes(strokes).slice(0, shown)} className={className} />;
}
