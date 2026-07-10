import { useState, type DragEvent, type ReactNode } from 'react';
import type { Coord } from '@parlour/games/chess4/board.js';
import { BOARD_SIZE, idx, isPlayable, key } from '@parlour/games/chess4/board.js';
import type { View } from '@parlour/games/chess4/engine.js';
import { playSound } from '../../lib/sound';
import { activePreviewSquare, sameSquare } from './dragPreview';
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
  // Hover preview (mouse) and the in-progress drag source are both local —
  // neither is meaningful to anything outside this board, unlike `selected`
  // (a click or drag pickup) which the parent owns because it can trigger a
  // move.
  const [hovered, setHovered] = useState<Coord | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<Coord | null>(null);
  const [dropHover, setDropHover] = useState<Coord | null>(null);

  const previewSquare = activePreviewSquare(selected, hovered, canAct, view.legalMoves);
  const targets = canAct && previewSquare ? (view.legalMoves[key(previewSquare.x, previewSquare.y)] ?? []) : [];

  function handleDragStart(g: Coord, e: DragEvent): void {
    if (!canAct || !view.legalMoves[key(g.x, g.y)]) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', key(g.x, g.y));
    e.dataTransfer.effectAllowed = 'move';
    setDraggedFrom(g);
    // Dragstart selects its origin square exactly like a click would — the
    // drop below then reuses `onSelect` again for the destination, so a
    // drag is just a click-pair with the mouse held down in between.
    if (!sameSquare(selected, g)) onSelect(g);
    playSound('tap');
  }

  function handleDragEnd(): void {
    setDraggedFrom(null);
    setDropHover(null);
  }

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
      const isLifted = sameSquare(draggedFrom, g);
      const isDropHover = !!draggedFrom && isTarget && sameSquare(dropHover, g);
      const isDraggablePiece = canAct && !!cell && !!view.legalMoves[key(g.x, g.y)];

      const cls = [
        'chess4-square',
        isDark ? 'chess4-square--dark' : 'chess4-square--light',
        isSelected && 'chess4-square--selected',
        isTarget && 'chess4-square--target',
        (isLastFrom || isLastTo) && 'chess4-square--last-move',
        isDropHover && 'chess4-square--drop',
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
          onMouseEnter={() => canAct && setHovered(g)}
          onMouseLeave={() => setHovered((h) => (sameSquare(h, g) ? null : h))}
          onDragOver={(e) => {
            if (!draggedFrom || !isTarget) return;
            e.preventDefault();
            if (!sameSquare(dropHover, g)) setDropHover(g);
          }}
          onDragLeave={(e) => {
            // dragleave fires like mouseout — entering a CHILD (glyph, coord)
            // exits the square element; only clear when truly leaving it.
            const next = e.relatedTarget as Node | null;
            if (next && e.currentTarget.contains(next)) return;
            setDropHover((h) => (sameSquare(h, g) ? null : h));
          }}
          onDrop={(e) => {
            e.preventDefault();
            const wasTarget = !!draggedFrom && isTarget;
            setDraggedFrom(null);
            setDropHover(null);
            if (wasTarget) onSelect(g);
          }}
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
              draggable={isDraggablePiece}
              lifted={isLifted}
              onDragStart={(e) => handleDragStart(g, e)}
              onDragEnd={handleDragEnd}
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
