import { useEffect, useRef, useState } from 'react';
import type { OpponentField } from '@parlour/games/tetris/engine.js';
import { COLS, VISIBLE_ROWS, drawStack, drawWell } from './render';

/** A read-only mini playfield, redrawn whenever its board changes. */
function MiniBoardCanvas({ board, alive, cell }: { board: readonly string[]; alive: boolean; cell: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = COLS * cell;
    const h = VISIBLE_ROWS * cell;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWell(ctx, cell);
    drawStack(ctx, board, cell, !alive);
  }, [board, alive, cell]);
  return <canvas ref={ref} className="tetris-mini__canvas" />;
}

interface Props {
  readonly field: OpponentField;
  readonly cell: number;
  /** Bumped each time this player is attacked — retriggers the flash. */
  readonly attackNonce: number;
  readonly reducedMotion: boolean;
}

/**
 * One opponent's live board: dimmed palette, name + lines/KOs, a stamped K.O.
 * on death, and a coral flash when garbage is hurled their way.
 */
export function OpponentBoard({ field, cell, attackNonce, reducedMotion }: Props) {
  const [flash, setFlash] = useState(false);
  const prev = useRef(attackNonce);
  useEffect(() => {
    if (attackNonce === prev.current) return;
    prev.current = attackNonce;
    setFlash(true);
    const ms = reducedMotion ? 120 : 320;
    const t = setTimeout(() => setFlash(false), ms);
    return () => clearTimeout(t);
  }, [attackNonce, reducedMotion]);

  return (
    <figure
      className={`tetris-mini${!field.alive ? ' tetris-mini--out' : ''}${flash ? ' tetris-mini--hit' : ''}`}
      data-testid={`tetris-opponent-${field.id}`}
    >
      <figcaption className="tetris-mini__head">
        <span className="tetris-mini__name" title={field.name}>
          {field.name}
        </span>
        <span className="tetris-mini__score mono" aria-label={`${field.lines} lines, ${field.kos} KOs`}>
          {field.lines}
          <span className="tetris-mini__ko">✦{field.kos}</span>
        </span>
      </figcaption>
      <div className="tetris-mini__well">
        <MiniBoardCanvas board={field.board} alive={field.alive} cell={cell} />
        {field.incoming > 0 && field.alive && (
          <span className="tetris-mini__incoming mono" aria-hidden="true">
            +{field.incoming}
          </span>
        )}
        {!field.alive && (
          <span className="tetris-mini__stamp" aria-hidden="true">
            K.O.
          </span>
        )}
      </div>
    </figure>
  );
}
