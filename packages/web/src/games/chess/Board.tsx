import { useMemo, useState, type DragEvent } from 'react';
import { isLegalDropTarget } from './dragTarget';
import {
  boardGrid,
  isPromotionMove,
  isSquare,
  kingSquare,
  legalMovesFrom,
  readPosition,
  squareAt,
  type PieceColor,
  type PromotionPiece,
  type Square,
} from './moves';
import { PIECE_NAMES, PieceGlyph, pieceCode } from './pieces';
import { PromotionPicker } from './PromotionPicker';
import { playSound } from '../../lib/sound';
import './Board.css';

interface BoardProps {
  fen: string;
  /** Render black at the bottom. */
  flipped: boolean;
  lastMove: { from: string; to: string } | null;
  /** Whether the SAN of `lastMove` was a capture — drives the landing flourish. */
  lastMoveWasCapture: boolean;
  inCheck: boolean;
  turn: PieceColor;
  /** False for spectators, the side not to move, or once the game has ended. */
  interactive: boolean;
  onMove: (from: Square, to: Square, promotion?: PromotionPiece) => void;
}

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

export function Board({
  fen,
  flipped,
  lastMove,
  lastMoveWasCapture,
  inCheck,
  turn,
  interactive,
  onMove,
}: BoardProps) {
  const position = useMemo(() => readPosition(fen), [fen]);
  const grid = useMemo(() => boardGrid(position), [position]);
  const checkSquare = useMemo(() => (inCheck ? kingSquare(position, turn) : null), [inCheck, position, turn]);

  const [selected, setSelected] = useState<Square | null>(null);
  const [hovered, setHovered] = useState<Square | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square } | null>(null);
  /** Origin square of an in-flight HTML5 drag — drives the `.piece--lifted` look. */
  const [draggingSquare, setDraggingSquare] = useState<Square | null>(null);
  /** Square currently under the drag cursor that is a legal drop target. */
  const [dropSquare, setDropSquare] = useState<Square | null>(null);

  // A selection that no longer makes sense (piece moved away, turn passed) simply
  // resolves to "nothing selected" — derived fresh each render, no effect needed.
  const activeSquare = useMemo<Square | null>(() => {
    if (pendingPromo) return pendingPromo.from;
    const candidate = selected ?? (interactive ? hovered : null);
    if (!candidate) return null;
    const piece = position.get(candidate);
    return piece && piece.color === turn && interactive ? candidate : null;
  }, [selected, hovered, pendingPromo, position, turn, interactive]);

  const targetInfo = useMemo(() => {
    if (!activeSquare || pendingPromo) return new Map<Square, boolean>();
    const moves = legalMovesFrom(position, activeSquare);
    return new Map(moves.map((m) => [m.to, m.captured !== undefined] as const));
  }, [activeSquare, position, pendingPromo]);

  function attemptMove(from: Square, to: Square): void {
    if (isPromotionMove(position, from, to)) {
      setPendingPromo({ from, to });
      setSelected(null);
      return;
    }
    onMove(from, to);
    setSelected(null);
  }

  function handleSquareClick(square: Square): void {
    if (pendingPromo) return;
    if (activeSquare && targetInfo.has(square)) {
      attemptMove(activeSquare, square);
      return;
    }
    const piece = position.get(square);
    if (interactive && piece && piece.color === turn) {
      setSelected((s) => (s === square ? null : square));
    } else {
      setSelected(null);
    }
  }

  function endDrag(): void {
    setSelected(null);
    setDraggingSquare(null);
    setDropSquare(null);
  }

  function handleDragStart(square: Square, e: DragEvent): void {
    const piece = position.get(square);
    if (!interactive || !piece || piece.color !== turn || !e.dataTransfer) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData('text/plain', square);
    e.dataTransfer.effectAllowed = 'move';
    setSelected(square);
    setDraggingSquare(square);
    playSound('tap');

    // Custom drag ghost: a slightly enlarged, drop-shadowed clone of the
    // piece so dragging feels tactile instead of showing the browser's flat
    // default snapshot. The clone lives off-screen and is removed once the
    // browser has captured its drag-image snapshot.
    const source = e.currentTarget as HTMLElement;
    const rect = source.getBoundingClientRect();
    const clone = source.cloneNode(true) as HTMLElement;
    clone.style.position = 'fixed';
    clone.style.top = '-9999px';
    clone.style.left = '-9999px';
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    clone.style.transform = 'scale(1.15)';
    clone.style.filter = 'drop-shadow(0 8px 16px rgba(0, 0, 0, 0.45))';
    clone.style.pointerEvents = 'none';
    document.body.appendChild(clone);
    e.dataTransfer.setDragImage(clone, rect.width / 2, rect.height / 2);
    window.setTimeout(() => clone.remove(), 0);
  }

  function handleDragEnter(square: Square, e: DragEvent): void {
    e.preventDefault();
    if (isLegalDropTarget(square, targetInfo)) setDropSquare(square);
  }

  function handleDragLeave(square: Square, e: DragEvent): void {
    // dragleave fires like mouseout — moving onto a CHILD of the square (the
    // piece, a hint dot) exits the square element itself. Only clear the drop
    // ring when the cursor genuinely left the square's subtree.
    const next = e.relatedTarget as Node | null;
    if (next && (e.currentTarget as HTMLElement).contains(next)) return;
    setDropSquare((d) => (d === square ? null : d));
  }

  function handleDrop(square: Square, e: DragEvent): void {
    e.preventDefault();
    const from = e.dataTransfer.getData('text/plain');
    setDropSquare(null);
    if (!isSquare(from) || !legalMovesFrom(position, from).some((m) => m.to === square)) {
      setSelected(null);
      return;
    }
    attemptMove(from, square);
  }

  return (
    <div className="board-wrap">
      <div className="board" role="grid" aria-label="Chess board">
        {ROWS.map((row) => (
          <div className="board__row" role="row" key={row}>
            {ROWS.map((col) => {
              const gridRow = flipped ? 7 - row : row;
              const gridCol = flipped ? 7 - col : col;
              const square = squareAt(gridRow, gridCol);
              const cell = grid[gridRow]?.[gridCol] ?? null;
              const light = (row + col) % 2 === 0;
              const isLastMove = square === lastMove?.from || square === lastMove?.to;
              const isSelected = square === selected && square === activeSquare;
              const hint = targetInfo.get(square);
              const isCheck = square === checkSquare;
              const isDropTarget = square === dropSquare;
              const showRank = col === 0;
              const showFile = row === 7;

              const squareClass = [
                'square',
                light ? 'square--light' : 'square--dark',
                isLastMove && 'square--last-move',
                isSelected && 'square--selected',
                isCheck && 'square--check',
                isDropTarget && 'square--drop',
              ]
                .filter(Boolean)
                .join(' ');

              const isLandingSquare = square === lastMove?.to;
              const pieceClass = [
                'piece',
                isLandingSquare && (lastMoveWasCapture ? 'piece--capture' : 'piece--settle'),
                square === draggingSquare && 'piece--lifted',
              ]
                .filter(Boolean)
                .join(' ');

              const canFocus = interactive && (cell?.color === turn || hint !== undefined);
              const label = cell
                ? `${square}, ${cell.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[cell.type]}`
                : square;

              return (
                <div
                  key={square}
                  data-testid={`chess-square-${square}`}
                  className={squareClass}
                  role="gridcell"
                  aria-label={label}
                  tabIndex={canFocus ? 0 : -1}
                  onClick={() => handleSquareClick(square)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSquareClick(square);
                    }
                  }}
                  onMouseEnter={() => setHovered(square)}
                  onMouseLeave={() => setHovered((h) => (h === square ? null : h))}
                  onDragOver={(e) => e.preventDefault()}
                  onDragEnter={(e) => handleDragEnter(square, e)}
                  onDragLeave={(e) => handleDragLeave(square, e)}
                  onDrop={(e) => handleDrop(square, e)}
                >
                  {showRank && <span className="square__coord square__coord--rank oldstyle">{square[1]}</span>}
                  {showFile && <span className="square__coord square__coord--file">{square[0]}</span>}
                  {isCheck && <span className="square__check-ring" aria-hidden="true" />}
                  {hint !== undefined && (
                    <span className={`square__hint ${hint ? 'square__hint--capture' : ''}`} aria-hidden="true" />
                  )}
                  {cell && (
                    <div
                      key={isLandingSquare ? fen : 'static'}
                      data-testid={`chess-piece-${square}`}
                      data-piece={pieceCode(cell.type, cell.color)}
                      className={pieceClass}
                      draggable={interactive && cell.color === turn}
                      onDragStart={(e) => handleDragStart(square, e)}
                      onDragEnd={endDrag}
                    >
                      <PieceGlyph type={cell.type} color={cell.color} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {pendingPromo && (
        <PromotionPicker
          color={turn}
          onPick={(piece) => {
            onMove(pendingPromo.from, pendingPromo.to, piece);
            setPendingPromo(null);
          }}
          onCancel={() => setPendingPromo(null)}
        />
      )}
    </div>
  );
}
