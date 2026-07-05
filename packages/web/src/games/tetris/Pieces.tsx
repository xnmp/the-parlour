import type { CSSProperties } from 'react';
import type { PieceKind } from '@parlour/games/tetris/pieces.js';
import { cells as pieceCells, spawn } from '@parlour/games/tetris/pieces.js';
import { PIECE_COLORS } from './colors';

/** Spawn-orientation cells of a kind, normalized to a tight bounding box. */
function shape(kind: PieceKind): { w: number; h: number; filled: Set<string> } {
  const cs = pieceCells(spawn(kind));
  const xs = cs.map(([x]) => x);
  const ys = cs.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    w: Math.max(...xs) - minX + 1,
    h: Math.max(...ys) - minY + 1,
    filled: new Set(cs.map(([x, y]) => `${x - minX},${y - minY}`)),
  };
}

interface PreviewProps {
  readonly kind: PieceKind;
  readonly cellPx: number;
  /** Render grayed (hold on cooldown). */
  readonly dim?: boolean;
}

/** A single tetromino rendered as a bevelled CSS grid — crisp at any size. */
export function PiecePreview({ kind, cellPx, dim = false }: PreviewProps) {
  const { w, h, filled } = shape(kind);
  const bevel = PIECE_COLORS[dim ? 'G' : kind];
  const b = Math.max(1, Math.round(cellPx * 0.16));
  const style: CSSProperties = {
    gridTemplateColumns: `repeat(${w}, ${cellPx}px)`,
    gridTemplateRows: `repeat(${h}, ${cellPx}px)`,
    opacity: dim ? 0.55 : 1,
  };
  return (
    <div className="tetris-piece" style={style} aria-hidden="true">
      {Array.from({ length: w * h }, (_, i) => {
        const cx = i % w;
        const cy = Math.floor(i / w);
        if (!filled.has(`${cx},${cy}`)) return <span key={i} />;
        return (
          <span
            key={i}
            className="tetris-piece__cell"
            style={{
              background: bevel.base,
              boxShadow: `inset ${b}px ${b}px 0 ${bevel.hi}, inset -${b}px -${b}px 0 ${bevel.lo}`,
            }}
          />
        );
      })}
    </div>
  );
}

interface HoldProps {
  readonly hold: PieceKind | null;
  readonly canHold: boolean;
}

export function HoldBox({ hold, canHold }: HoldProps) {
  return (
    <div className="tetris-bay" data-testid="tetris-hold">
      <div className="tetris-bay__label">Hold</div>
      <div className={`tetris-bay__slot${!canHold ? ' tetris-bay__slot--locked' : ''}`}>
        {hold ? (
          <PiecePreview kind={hold} cellPx={15} dim={!canHold} />
        ) : (
          <span className="tetris-bay__empty" aria-hidden="true">
            —
          </span>
        )}
      </div>
      <div className="sr-only">
        {hold ? `Holding ${hold}${canHold ? '' : ' (locked until this piece lands)'}` : 'Hold empty'}
      </div>
    </div>
  );
}

interface NextProps {
  readonly next: readonly PieceKind[];
}

export function NextQueue({ next }: NextProps) {
  return (
    <div className="tetris-bay tetris-bay--next" data-testid="tetris-next">
      <div className="tetris-bay__label">Next</div>
      <ol className="tetris-next__list">
        {next.map((kind, i) => (
          <li key={i} className={`tetris-next__item${i === 0 ? ' tetris-next__item--head' : ''}`}>
            <PiecePreview kind={kind} cellPx={i === 0 ? 15 : 12} />
          </li>
        ))}
      </ol>
      <div className="sr-only">Next pieces: {next.join(', ')}</div>
    </div>
  );
}
