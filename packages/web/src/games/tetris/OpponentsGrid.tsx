import type { CSSProperties } from 'react';
import type { OpponentField } from '@parlour/games/tetris/engine.js';
import { OpponentBoard } from './OpponentBoard';

interface Props {
  readonly opponents: readonly OpponentField[];
  readonly attackFlash: Readonly<Record<string, number>>;
  readonly reducedMotion: boolean;
  /** Mini cell size — small alongside your board, larger in spectator view. */
  readonly cell: number;
  readonly heading: string;
}

export function OpponentsGrid({ opponents, attackFlash, reducedMotion, cell, heading }: Props) {
  const ordered = [...opponents].sort((a, b) => a.seat - b.seat);
  return (
    <section className="tetris-rivals" aria-label={heading}>
      <h3 className="tetris-rivals__title">{heading}</h3>
      <div className="tetris-rivals__grid" style={{ '--mini-w': `${10 * cell}px` } as CSSProperties}>
        {ordered.map((f) => (
          <OpponentBoard
            key={f.id}
            field={f}
            cell={cell}
            attackNonce={attackFlash[f.id] ?? 0}
            reducedMotion={reducedMotion}
          />
        ))}
      </div>
    </section>
  );
}
