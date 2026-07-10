import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { Action, BoardView, PocketView, View } from '@parlour/games/bughouse/engine.js';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { PlayerChip } from '../../components/PlayerChip';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import './Bughouse.css';
import {
  boardTestId,
  findKingSquare,
  isDarkSquare,
  parseFenPlacement,
  pocketTestId,
  RESIGN_TEST_ID,
  RESULT_TEST_ID,
  squareTestId,
  squaresForOrientation,
  turnTestId,
} from './boardGeometry';
import { enteredCheck } from './checkAlarm';
import { computeDropTargets } from './dragTargets';
import { canDropAt } from './dropRules';
import { legalDestinations } from './legalMoves';
import { flyPieceToPocket } from './pocketFlight';
import { pieceName, PieceGlyph } from './pieces';
import {
  boardOrientation,
  matchupLine,
  resultCopy,
  seatColor,
  teamOf,
  turnCopy,
} from './viewHelpers';

type DropPiece = Extract<Action, { type: 'drop' }>['piece'];
type Promotion = NonNullable<Extract<Action, { type: 'move' }>['promotion']>;

type Selection =
  | { kind: 'square'; boardIdx: 0 | 1; square: string }
  | { kind: 'pocket'; seat: number; piece: DropPiece }
  | null;

interface PromoPending {
  boardIdx: 0 | 1;
  from: string;
  to: string;
}

const POCKET_ORDER: readonly DropPiece[] = ['p', 'n', 'b', 'r', 'q'];
const PROMO_CHOICES: readonly Promotion[] = ['q', 'r', 'b', 'n'];
const RESIGN_ARM_MS = 4000;

const teamTone = (team: 'A' | 'B'): 'teal' | 'coral' => (team === 'A' ? 'teal' : 'coral');

function countPieces(pieces: readonly DropPiece[]): Partial<Record<DropPiece, number>> {
  const out: Partial<Record<DropPiece, number>> = {};
  for (const p of pieces) out[p] = (out[p] ?? 0) + 1;
  return out;
}

/** One seat's row of pocket slots — always all five kinds, dimmed when empty. */
function PocketRow({
  seat,
  pocket,
  color,
  selection,
  clickable,
  draggingPiece,
  onPick,
  onDragStart,
  onDragEnd,
}: {
  seat: number;
  pocket: PocketView;
  color: 'w' | 'b';
  selection: Selection;
  clickable: boolean;
  draggingPiece: DropPiece | null;
  onPick: (seat: number, piece: DropPiece, count: number) => void;
  onDragStart: (seat: number, piece: DropPiece, count: number) => boolean;
  onDragEnd: () => void;
}) {
  const counts = countPieces(pocket.pieces);
  return (
    <div className="bh__pocket" role="group" aria-label={`${pocket.name}'s pocket`}>
      {POCKET_ORDER.map((piece) => {
        const count = counts[piece] ?? 0;
        const canClick = clickable && count > 0;
        const isSelected = selection?.kind === 'pocket' && selection.seat === seat && selection.piece === piece;
        const isDragging = draggingPiece === piece;
        const cls = [
          'bh__pocket-slot',
          count === 0 && 'bh__pocket-slot--empty',
          canClick && 'bh__pocket-slot--clickable',
          isSelected && 'bh__pocket-slot--selected',
          isDragging && 'bh__pocket-slot--dragging',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <button
            key={piece}
            type="button"
            className={cls}
            data-testid={pocketTestId(seat, piece)}
            disabled={!canClick}
            draggable={canClick}
            aria-label={`${count} ${pieceName(piece)}${count === 1 ? '' : 's'} in ${pocket.name}'s pocket${canClick ? ' — drop one' : ''}`}
            aria-pressed={isSelected}
            onClick={() => onPick(seat, piece, count)}
            onDragStart={(e) => {
              if (!onDragStart(seat, piece, count)) {
                e.preventDefault();
                return;
              }
              e.dataTransfer.setData('text/plain', piece);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onDragEnd={onDragEnd}
          >
            <PieceGlyph piece={piece} color={color} size={22} />
            {count > 0 && <span className="bh__pocket-count">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface BoardPanelProps {
  boardIdx: 0 | 1;
  board: BoardView;
  view: View;
  isPrimary: boolean;
  isYourBoard: boolean;
  interactive: boolean;
  selection: Selection;
  pockets: readonly [PocketView, PocketView, PocketView, PocketView];
  promoPending: PromoPending | null;
  onSquareClick: (boardIdx: 0 | 1, square: string) => void;
  onPocketPick: (seat: number, piece: DropPiece, count: number) => void;
  onSquareDragStart: (boardIdx: 0 | 1, square: string) => boolean;
  onPocketDragStart: (seat: number, piece: DropPiece, count: number) => boolean;
  onConfirmPromotion: (p: Promotion) => void;
  onCancelPromotion: () => void;
}

function BoardPanel({
  boardIdx,
  board,
  view,
  isPrimary,
  isYourBoard,
  interactive,
  selection,
  pockets,
  promoPending,
  onSquareClick,
  onPocketPick,
  onSquareDragStart,
  onPocketDragStart,
  onConfirmPromotion,
  onCancelPromotion,
}: BoardPanelProps) {
  const orientation = boardOrientation(boardIdx, view);
  const squares = squaresForOrientation(orientation);
  const placement = useMemo(() => parseFenPlacement(board.fen), [board.fen]);
  const kingSquare = board.check ? findKingSquare(board.fen, board.turn) : null;
  const lastMove = board.lastMove;
  const lastFrom = lastMove && 'from' in lastMove ? lastMove.from : null;
  const lastTo = lastMove ? ('to' in lastMove ? lastMove.to : lastMove.square) : null;
  const lastWasCapture = board.history.length > 0 && (board.history[board.history.length - 1] ?? '').includes('x');

  // Drag-in-progress UI state — purely local. `dragSource` names what's being
  // dragged (a board square or a pocket piece) so the source can dim; the
  // legality of any given drop square is computed once via `computeDropTargets`
  // (pure, tested) and reused for both the preventDefault gate and the hover
  // ring.
  const [dragSource, setDragSource] = useState<{ kind: 'square'; square: string } | { kind: 'pocket'; piece: DropPiece } | null>(
    null,
  );
  const [dropHover, setDropHover] = useState<string | null>(null);

  const legalTargets = useMemo(() => {
    if (!interactive || selection?.kind !== 'square' || selection.boardIdx !== boardIdx) {
      return new Map<string, boolean>();
    }
    return new Map(legalDestinations(board.fen, selection.square).map((d) => [d.to, d.promotion]));
  }, [interactive, selection, boardIdx, board.fen]);

  const dropTargets = useMemo(
    () => computeDropTargets(selection, boardIdx, board.fen, squares, new Set(legalTargets.keys())),
    [selection, boardIdx, board.fen, squares, legalTargets],
  );

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation;
  const topPlayer = topColor === 'w' ? board.white : board.black;
  const bottomPlayer = bottomColor === 'w' ? board.white : board.black;
  const topTeam = teamOf(view, topPlayer.seat) ?? 'A';
  const bottomTeam = teamOf(view, bottomPlayer.seat) ?? 'A';

  const turnText = `${turnCopy(board, isYourBoard, view.yourColor)}${board.check && !board.frozen ? ' Check!' : ''}`;

  function handleSquareDrop(square: string, e: DragEvent): void {
    e.preventDefault();
    const wasTarget = dropTargets.has(square);
    setDragSource(null);
    setDropHover(null);
    if (wasTarget) onSquareClick(boardIdx, square);
  }

  const renderSide = (playerSeat: number, playerName: string, team: 'A' | 'B', color: 'w' | 'b') => (
    <div className="bh__side">
      <PlayerChip
        name={playerName}
        size={26}
        isYou={playerSeat === view.yourSeat}
        active={!view.result && board.turn === color}
        trailing={
          <Badge tone={teamTone(team)}>Team {team}</Badge>
        }
      />
      <PocketRow
        seat={playerSeat}
        pocket={pockets[playerSeat]!}
        color={seatColor(view, playerSeat)}
        selection={selection}
        clickable={interactive && playerSeat === view.yourSeat}
        draggingPiece={dragSource?.kind === 'pocket' ? dragSource.piece : null}
        onPick={onPocketPick}
        onDragStart={(seat, piece, count) => {
          const allowed = onPocketDragStart(seat, piece, count);
          if (allowed) setDragSource({ kind: 'pocket', piece });
          return allowed;
        }}
        onDragEnd={() => {
          setDragSource(null);
          setDropHover(null);
        }}
      />
    </div>
  );

  return (
    <section
      className={`bh__panel ${isPrimary ? 'bh__panel--primary' : 'bh__panel--secondary'}`}
      data-testid={boardTestId(boardIdx)}
      aria-label={`Board ${boardIdx + 1}`}
    >
      <div className="bh__panel-head">
        <span className="bh__panel-label">
          Board {boardIdx + 1}
          {isYourBoard ? ' · your board' : ''}
        </span>
        <span
          className={`bh__turn ${board.check && !board.frozen ? 'bh__turn--check' : ''}`}
          data-testid={turnTestId(boardIdx)}
        >
          {turnText}
        </span>
      </div>

      {renderSide(topPlayer.seat, topPlayer.name, topTeam, topColor)}

      <div className="bh__grid-wrap">
        <div className={`bh__grid ${interactive ? '' : 'bh__grid--idle'}`}>
          {squares.map((square) => {
            const occupant = placement.get(square);
            const dark = isDarkSquare(square);
            const needsPromo = legalTargets.get(square);
            const isLegal = legalTargets.has(square);
            const isSelected = selection?.kind === 'square' && selection.boardIdx === boardIdx && selection.square === square;
            const isLast = square === lastFrom || square === lastTo;
            const isCheck = square === kingSquare;
            const isPop = square === lastTo && lastWasCapture;
            const isLifted = dragSource?.kind === 'square' && dragSource.square === square;
            const isDropHover = !!dragSource && dropHover === square && dropTargets.has(square);
            const isDraggablePiece = interactive && !!occupant && occupant.color === view.yourColor;
            const label = occupant
              ? `${square}, ${occupant.color === 'w' ? 'white' : 'black'} ${pieceName(occupant.type)}`
              : `${square}, empty`;

            const cls = [
              'bh__square',
              dark ? 'bh__square--dark' : 'bh__square--light',
              isSelected && 'bh__square--selected',
              isCheck && 'bh__square--check',
              isDropHover && 'bh__square--drop',
            ]
              .filter(Boolean)
              .join(' ');

            const inner = (
              <>
                {occupant && (
                  <span
                    key={`${board.history.length}-${square}`}
                    className={`bh__piece ${isPop ? 'bh__piece--pop' : ''} ${isLifted ? 'bh__piece--lifted' : ''}`}
                    draggable={isDraggablePiece}
                    onDragStart={(e) => {
                      if (!onSquareDragStart(boardIdx, square)) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.setData('text/plain', square);
                      e.dataTransfer.effectAllowed = 'move';
                      setDragSource({ kind: 'square', square });
                    }}
                    onDragEnd={() => {
                      setDragSource(null);
                      setDropHover(null);
                    }}
                  >
                    <PieceGlyph piece={occupant.type} color={occupant.color} size="100%" />
                  </span>
                )}
                {isLegal && <span className={`bh__dot ${occupant ? 'bh__dot--capture' : ''}`} aria-hidden="true" />}
                {isLast && <span key={`flash-${board.history.length}`} className="bh__flash" aria-hidden="true" />}
              </>
            );

            return isYourBoard ? (
              <button
                key={square}
                type="button"
                className={cls}
                data-testid={squareTestId(boardIdx, square)}
                onClick={() => onSquareClick(boardIdx, square)}
                onDragOver={(e) => {
                  if (!dragSource || !dropTargets.has(square)) return;
                  e.preventDefault();
                  if (dropHover !== square) setDropHover(square);
                }}
                onDragLeave={(e) => {
                  // dragleave fires like mouseout — entering a CHILD (glyph,
                  // dot) exits the square element; only clear on a true exit.
                  const next = e.relatedTarget as Node | null;
                  if (next && e.currentTarget.contains(next)) return;
                  setDropHover((h) => (h === square ? null : h));
                }}
                onDrop={(e) => handleSquareDrop(square, e)}
                aria-label={label + (needsPromo ? ' — promotes' : '')}
              >
                {inner}
              </button>
            ) : (
              <div key={square} className={cls} data-testid={squareTestId(boardIdx, square)} aria-hidden="true">
                {inner}
              </div>
            );
          })}
        </div>

        {promoPending && promoPending.boardIdx === boardIdx && (
          <div className="bh__promo" role="dialog" aria-label="Choose a piece to promote to">
            <div className="bh__promo-card">
              <p className="bh__promo-title">Promote to</p>
              <div className="bh__promo-options">
                {PROMO_CHOICES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="bh__promo-btn"
                    onClick={() => onConfirmPromotion(p)}
                    aria-label={`Promote to ${pieceName(p)}`}
                  >
                    <PieceGlyph piece={p} color={view.yourColor ?? 'w'} size={34} />
                  </button>
                ))}
              </div>
              <button type="button" className="bh__promo-cancel" onClick={onCancelPromotion}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {renderSide(bottomPlayer.seat, bottomPlayer.name, bottomTeam, bottomColor)}
    </section>
  );
}

export default function Bughouse(props: GameUIProps) {
  const { players, onEvent } = props;
  const view = props.view as View;
  const send = (action: Action): void => props.send(action);
  const [selection, setSelection] = useState<Selection>(null);
  const [promoPending, setPromoPending] = useState<PromoPending | null>(null);
  const [resignArmed, setResignArmed] = useState(false);

  const viewRef = useRef(view);
  viewRef.current = view;
  const playersRef = useRef(players);
  playersRef.current = players;
  const lastMovedBoardRef = useRef<1 | 2 | null>(null);

  // Subscribe once to the transient event feed: sound cues, and the pocket
  // "piece slides across" flourish. A genuine external subscription, so a
  // real effect is the right tool (not state to synchronise).
  useEffect(() => {
    return onEvent((e) => {
      if (e.type === 'moved' && (e.board === 1 || e.board === 2)) {
        lastMovedBoardRef.current = e.board;
        playSound('tap');
        return;
      }
      if (e.type === 'pocket' && typeof e.piece === 'string' && typeof e.player === 'string') {
        const boardNum = lastMovedBoardRef.current;
        lastMovedBoardRef.current = null;
        playSound('chime');
        const v = viewRef.current;
        const receiver = playersRef.current.find((p) => p.id === e.player);
        if (boardNum == null || !receiver) return;
        const boardIdx = (boardNum - 1) as 0 | 1;
        const lm = v.boards[boardIdx].lastMove;
        const toSquare = lm && 'to' in lm ? lm.to : null;
        if (!toSquare) return;
        const originEl = document.querySelector(`[data-testid="${squareTestId(boardIdx, toSquare)}"]`);
        const destEl = document.querySelector(`[data-testid="${pocketTestId(receiver.seat, e.piece)}"]`);
        if (originEl && destEl) {
          flyPieceToPocket(originEl, destEl, e.piece as DropPiece, seatColor(v, receiver.seat));
        }
        return;
      }
      if (e.type === 'resigned') {
        playSound('womp');
      }
    });
  }, [onEvent]);

  // Auto-disarm the resign confirmation after a few seconds of no follow-up.
  useEffect(() => {
    if (!resignArmed) return;
    const t = setTimeout(() => setResignArmed(false), RESIGN_ARM_MS);
    return () => clearTimeout(t);
  }, [resignArmed]);

  const yourBoardIdx: 0 | 1 | null = view.yourBoard != null ? ((view.yourBoard - 1) as 0 | 1) : null;
  const seated = view.yourSeat != null;
  const ended = view.result != null;
  const result = resultCopy(view);

  const yourBoard = yourBoardIdx != null ? view.boards[yourBoardIdx] : null;
  const canActNow = !ended && yourBoard != null && !yourBoard.frozen && yourBoard.turn === view.yourColor;

  // Private warning shot: fires only for the player whose own king just
  // entered check on their own board, once per transition. `board.check`
  // is scoped to whoever's turn it is (chess.js semantics), so it's "you"
  // only when it's also your move. Gating on `!ended` doubles as the cheap
  // checkmate exclusion — the mating move also ends the whole match, so
  // this reads as false and the shell's end sound covers it instead.
  const youInCheck = !ended && yourBoard != null && yourBoard.check && yourBoard.turn === view.yourColor;
  const prevYouInCheck = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (enteredCheck(prevYouInCheck.current, youInCheck)) playSound('womp');
    prevYouInCheck.current = youInCheck;
  }, [youInCheck]);

  function handleSquareClick(boardIdx: 0 | 1, square: string): void {
    if (ended || yourBoardIdx == null || boardIdx !== yourBoardIdx || !canActNow || yourBoard == null) return;
    const placement = parseFenPlacement(yourBoard.fen);
    const occupant = placement.get(square);

    if (selection?.kind === 'pocket') {
      if (occupant) {
        setSelection(occupant.color === view.yourColor ? { kind: 'square', boardIdx, square } : null);
        return;
      }
      if (!canDropAt(yourBoard.fen, selection.piece, square)) {
        setSelection(null);
        return;
      }
      send({ type: 'drop', piece: selection.piece, square });
      setSelection(null);
      return;
    }

    if (selection?.kind === 'square' && selection.boardIdx === boardIdx) {
      if (square === selection.square) {
        setSelection(null);
        return;
      }
      const dest = legalDestinations(yourBoard.fen, selection.square).find((d) => d.to === square);
      if (dest) {
        if (dest.promotion) {
          setPromoPending({ boardIdx, from: selection.square, to: square });
        } else {
          send({ type: 'move', from: selection.square, to: square });
        }
        setSelection(null);
        return;
      }
      setSelection(occupant && occupant.color === view.yourColor ? { kind: 'square', boardIdx, square } : null);
      return;
    }

    if (occupant && occupant.color === view.yourColor) {
      setSelection({ kind: 'square', boardIdx, square });
    }
  }

  function handlePocketPick(seat: number, piece: DropPiece, count: number): void {
    if (!canActNow || count === 0 || seat !== view.yourSeat) return;
    setSelection((prev) => (prev?.kind === 'pocket' && prev.piece === piece ? null : { kind: 'pocket', seat, piece }));
  }

  // Drag pickup for a board piece: selects it exactly like a click would
  // (unless it's already selected), so the drop that follows is just a
  // click-pair with the mouse held down in between — same as handleSquareClick.
  function handleSquareDragStart(boardIdx: 0 | 1, square: string): boolean {
    if (ended || yourBoardIdx == null || boardIdx !== yourBoardIdx || !canActNow || yourBoard == null) return false;
    const occupant = parseFenPlacement(yourBoard.fen).get(square);
    if (!occupant || occupant.color !== view.yourColor) return false;
    if (!(selection?.kind === 'square' && selection.boardIdx === boardIdx && selection.square === square)) {
      setSelection({ kind: 'square', boardIdx, square });
    }
    playSound('tap');
    return true;
  }

  // Drag pickup for a pocket piece — mirrors handlePocketPick, but always
  // selects (never toggles off) since a drag is an unambiguous "pick this up".
  function handlePocketDragStart(seat: number, piece: DropPiece, count: number): boolean {
    if (!canActNow || count === 0 || seat !== view.yourSeat) return false;
    if (!(selection?.kind === 'pocket' && selection.seat === seat && selection.piece === piece)) {
      setSelection({ kind: 'pocket', seat, piece });
    }
    playSound('tap');
    return true;
  }

  function confirmPromotion(p: Promotion): void {
    if (!promoPending) return;
    send({ type: 'move', from: promoPending.from, to: promoPending.to, promotion: p });
    setPromoPending(null);
  }

  function handleResign(): void {
    if (!resignArmed) {
      setResignArmed(true);
      return;
    }
    send({ type: 'resign' });
    setResignArmed(false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'Escape') {
      setSelection(null);
      setPromoPending(null);
      setResignArmed(false);
    }
  }

  const primaryIdx: 0 | 1 = yourBoardIdx ?? 0;
  const secondaryIdx: 0 | 1 = primaryIdx === 0 ? 1 : 0;
  const orderedBoardIdxs: readonly [0 | 1, 0 | 1] = [primaryIdx, secondaryIdx];

  return (
    <div className="bh view-enter" onKeyDown={handleKeyDown}>
      <div className="bh__top">
        <p className="bh__matchup">{matchupLine(view)}</p>
        {seated && !ended && (
          <Button
            variant="danger"
            className="bh__resign"
            data-testid={RESIGN_TEST_ID}
            data-armed={resignArmed}
            onClick={handleResign}
          >
            {resignArmed ? 'Really resign?' : 'Resign'}
          </Button>
        )}
      </div>

      {result && (
        <div className="bh__result" data-testid={RESULT_TEST_ID} role="status">
          <p className="bh__result-headline">{result.headline}</p>
          <p className="bh__result-detail">{result.detail}</p>
        </div>
      )}

      <div className={`bh__boards ${seated ? '' : 'bh__boards--spectator'}`}>
        {orderedBoardIdxs.map((idx) => (
          <BoardPanel
            key={idx}
            boardIdx={idx}
            board={view.boards[idx]}
            view={view}
            isPrimary={idx === primaryIdx}
            isYourBoard={idx === yourBoardIdx}
            interactive={idx === yourBoardIdx && canActNow}
            selection={selection}
            pockets={view.pockets}
            promoPending={promoPending}
            onSquareClick={handleSquareClick}
            onPocketPick={handlePocketPick}
            onSquareDragStart={handleSquareDragStart}
            onPocketDragStart={handlePocketDragStart}
            onConfirmPromotion={confirmPromotion}
            onCancelPromotion={() => setPromoPending(null)}
          />
        ))}
      </div>
    </div>
  );
}
