import type { ReactNode } from 'react';
import type { Coord } from '@parlour/games/chess4/board.js';
import { BOARD_SIZE, idx, isPlayable, key } from '@parlour/games/chess4/board.js';
import type { View } from '@parlour/games/chess4/engine.js';
import { ARMY_NAME, PIECE_NAME, PieceGlyph } from './pieces';
import { toGame } from './orient';

const FILES = 'abcdefghijklmn';

interface PopMark {
  x: number;
  y: number;
  tok: number;
}

interface BoardProps {
  view: View;
  seat: number;
  canAct: boolean;
  selected: Coord | null;
  onSelect: (square: Coord) => void;
  pop: PopMark | null;
}

const squareLabel = (g: Coord, cell: View['board'][number]): string => {
  const coord = `${FILES[g.x]}${BOARD_SIZE - g.y}`;
  if (!cell) return `Empty square ${coord}`;
  const owner = cell.gray ? `${ARMY_NAME[cell.color]}, eliminated` : ARMY_NAME[cell.color];
  return `${coord}: ${owner} ${PIECE_NAME[cell.kind]}`;
};

/**
 * The cross-shaped 14×14 board. Renders every screen cell of the full 14×14
 * grid; cells that fall in a removed corner render as blank spacers (no
 * border, no fill) so the cross shape is genuinely absent, not just inert.
 * All game logic (legality, whose turn) comes from `view` — this component
 * only ever asks "is this square in `view.legalMoves`", never computes it.
 */
export function Board({ view, seat, canAct, selected, onSelect, pop }: BoardProps) {
  const targets = canAct && selected ? (view.legalMoves[key(selected.x, selected.y)] ?? []) : [];
  const cells: ReactNode[] = [];

  for (let sy = 0; sy < BOARD_SIZE; sy++) {
    for (let sx = 0; sx < BOARD_SIZE; sx++) {
      const g = toGame({ x: sx, y: sy }, seat);
      if (!isPlayable(g.x, g.y)) {
        cells.push(<div key={`void-${sx}-${sy}`} className="chess4-void" aria-hidden="true" />);
        continue;
      }

      const cell = view.board[idx(g.x, g.y)] ?? null;
      const isDark = (g.x + g.y) % 2 === 1;
      const isSelected = !!selected && selected.x === g.x && selected.y === g.y;
      const isTarget = targets.some((t) => t.x === g.x && t.y === g.y);
      const lastMove = view.lastMove;
      const isLastFrom = !!lastMove && lastMove.from.x === g.x && lastMove.from.y === g.y;
      const isLastTo = !!lastMove && lastMove.to.x === g.x && lastMove.to.y === g.y;
      const inCheckHere = !!cell && cell.kind === 'k' && !cell.gray && view.inCheck[cell.color];
      const isPop = !!pop && pop.x === g.x && pop.y === g.y;

      const cls = [
        'chess4-square',
        isDark ? 'chess4-square--dark' : 'chess4-square--light',
        isSelected && 'chess4-square--selected',
        isTarget && 'chess4-square--target',
        (isLastFrom || isLastTo) && 'chess4-square--last-move',
      ]
        .filter(Boolean)
        .join(' ');

      cells.push(
        <button
          key={`sq-${g.x}-${g.y}`}
          type="button"
          className={cls}
          data-testid={`chess4-square-${g.x}-${g.y}`}
          aria-label={squareLabel(g, cell)}
          aria-pressed={isSelected}
          aria-disabled={!canAct}
          onClick={() => onSelect(g)}
        >
          {sy === BOARD_SIZE - 1 && <span className="chess4-coord chess4-coord--file">{FILES[sx]}</span>}
          {sx === 0 && <span className="chess4-coord chess4-coord--rank">{BOARD_SIZE - sy}</span>}
          {cell && (
            <PieceGlyph
              key={isPop ? `piece-${g.x}-${g.y}-${pop.tok}` : `piece-${g.x}-${g.y}`}
              x={g.x}
              y={g.y}
              kind={cell.kind}
              color={cell.color}
              gray={cell.gray}
              popped={isPop}
              inCheck={inCheckHere}
            />
          )}
          {isTarget && <span className={cell ? 'chess4-capture-ring' : 'chess4-dot'} aria-hidden="true" />}
        </button>,
      );
    }
  }

  return (
    <div className="chess4-board" role="grid" aria-label="4-player chess board">
      {cells}
    </div>
  );
}
