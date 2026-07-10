import { useEffect, useRef, useState } from 'react';
import type { Color, Coord, PieceKind } from '@parlour/games/chess4/board.js';
import { idx, isPromotionSquare, key } from '@parlour/games/chess4/board.js';
import type { Action, View } from '@parlour/games/chess4/engine.js';
import { Button } from '../../components/Button';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { Board } from './Board';
import { enteredCheck } from './checkAlarm';
import type { EliminationFlash } from './PlayersRail';
import { PlayersRail } from './PlayersRail';
import { PromotionPicker } from './PromotionPicker';
import { ARMY_NAME } from './pieces';
import './Chess4.css';

interface PendingPromotion {
  from: Coord;
  to: Coord;
}

interface PopMark {
  x: number;
  y: number;
  tok: number;
}

const resultLine = (view: View, isSpectator: boolean): string => {
  if (!view.winner) return 'No survivors — the board falls silent.';
  if (view.yourColor === view.winner) return "You're the last army standing. Victory.";
  if (isSpectator) return `${ARMY_NAME[view.winner]} claims the board.`;
  return `${ARMY_NAME[view.winner]} outlasts the table.`;
};

const sameSquare = (a: Coord | null, b: Coord): boolean => !!a && a.x === b.x && a.y === b.y;

/**
 * The component is typed against the registry's opaque `GameUIProps` (not
 * `GameUIProps<View, Action>`) so it stays assignable to
 * `ComponentType<GameUIProps>` in the registry — the specific View/Action
 * types are recovered just below instead, for everything the component body
 * actually does.
 */
export default function Chess4(props: GameUIProps) {
  const view = props.view as View;
  const send: (action: Action) => void = props.send;
  const { players, onEvent } = props;

  const [selected, setSelected] = useState<Coord | null>(null);
  const [pending, setPending] = useState<PendingPromotion | null>(null);
  const [resignConfirm, setResignConfirm] = useState(false);
  const [pop, setPop] = useState<PopMark | null>(null);
  const [flash, setFlash] = useState<EliminationFlash | null>(null);

  const popTok = useRef(0);
  const flashTok = useRef(0);
  const fanfarePlayed = useRef(false);

  // Sound + transient-flourish cues come from the event stream, not from
  // diffing view snapshots — `onEvent` is exactly what it's there for.
  useEffect(
    () =>
      onEvent((e) => {
        if (e.type === 'moved') {
          playSound(e.capture ? 'womp' : 'tap');
          const dest = e.dest as Coord | undefined;
          if (dest) {
            popTok.current += 1;
            setPop({ x: dest.x, y: dest.y, tok: popTok.current });
          }
        } else if (e.type === 'eliminated') {
          playSound('womp');
          const color = e.color as Color | undefined;
          if (color) {
            flashTok.current += 1;
            setFlash({ color, tok: flashTok.current });
          }
        }
      }),
    [onEvent],
  );

  // One fanfare per active→ended transition (not on every render that
  // happens to already be ended, e.g. a reconnect).
  useEffect(() => {
    if (view.status === 'ended') {
      if (!fanfarePlayed.current) {
        fanfarePlayed.current = true;
        playSound('fanfare');
      }
    } else {
      fanfarePlayed.current = false;
    }
  }, [view.status]);

  // Private warning shot: fires only for the player whose own king just
  // entered check, once per transition. `inCheck` is per-army already (this
  // engine tracks all four kings), so no turn check is needed — being
  // eliminated clears your `inCheck` entry too (see engine.ts), so a
  // checkmate that eliminates you naturally reads as check-resolved here;
  // the `eliminated` event's own `womp` covers that moment instead, and the
  // shared sound debounce collapses the two if they land in the same tick.
  const youInCheck = view.yourColor !== null && view.inCheck[view.yourColor];
  const prevYouInCheck = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (enteredCheck(prevYouInCheck.current, youInCheck)) playSound('womp');
    prevYouInCheck.current = youInCheck;
  }, [youInCheck]);

  const isSpectator = view.yourColor === null;
  const youAreOut = view.yourColor !== null && !view.alive.includes(view.yourColor);
  const canAct = view.status === 'active' && view.yourColor !== null && view.yourColor === view.turn;
  const seat = view.yourSeat ?? 0;

  const handleSelect = (g: Coord): void => {
    if (!canAct) return;
    if (selected) {
      const targets = view.legalMoves[key(selected.x, selected.y)] ?? [];
      if (targets.some((t) => t.x === g.x && t.y === g.y)) {
        const from = selected;
        setSelected(null);
        const piece = view.board[idx(from.x, from.y)];
        if (piece && piece.kind === 'p' && isPromotionSquare(piece.color, g.x, g.y)) {
          setPending({ from, to: g });
        } else {
          send({ type: 'move', from, to: g });
        }
        return;
      }
    }
    setSelected(view.legalMoves[key(g.x, g.y)] ? (sameSquare(selected, g) ? null : g) : null);
  };

  const choosePromotion = (kind: PieceKind): void => {
    if (!pending) return;
    send({ type: 'move', from: pending.from, to: pending.to, promotion: kind });
    setPending(null);
  };

  const turnName = ARMY_NAME[view.turn];
  const statusText =
    view.status === 'ended'
      ? resultLine(view, isSpectator)
      : canAct
        ? 'Your move.'
        : `${turnName} to move.`;

  const checkedNames = (Object.keys(view.inCheck) as Color[])
    .filter((c) => view.alive.includes(c) && view.inCheck[c])
    .map((c) => ARMY_NAME[c]);
  const announce = `${statusText}${checkedNames.length ? ` ${checkedNames.join(', ')} in check.` : ''}`;

  const canResign = !isSpectator && !youAreOut && view.status === 'active';

  return (
    <div className="chess4 view-enter">
      <PlayersRail view={view} players={players} flash={flash} />

      <p className="chess4-status" data-testid="chess4-turn">
        {statusText}
      </p>

      {view.status === 'ended' && (
        <div className="chess4-result" data-testid="chess4-result" role="status">
          <p className="chess4-result__title">
            {view.winner ? `${ARMY_NAME[view.winner]} wins` : 'No survivors'}
          </p>
          <p className="chess4-result__sub">{resultLine(view, isSpectator)}</p>
        </div>
      )}

      <div className="chess4-board-wrap">
        <Board view={view} seat={seat} canAct={canAct} selected={selected} onSelect={handleSelect} pop={pop} />
      </div>

      <div className="chess4-actions">
        {youAreOut && (
          <p className="chess4-note">
            You've been eliminated — the room's still yours to watch the rest of the hand play out.
          </p>
        )}
        {canResign &&
          (resignConfirm ? (
            <div className="chess4-resign-confirm">
              <span>Resign as {ARMY_NAME[view.yourColor!]}?</span>
              <Button
                variant="danger"
                onClick={() => {
                  send({ type: 'resign' });
                  setResignConfirm(false);
                }}
              >
                Yes, resign
              </Button>
              <Button variant="quiet" onClick={() => setResignConfirm(false)}>
                Stay in it
              </Button>
            </div>
          ) : (
            <Button variant="danger" data-testid="chess4-resign" onClick={() => setResignConfirm(true)}>
              Resign
            </Button>
          ))}
      </div>

      {pending && (
        <PromotionPicker
          color={view.yourColor!}
          onChoose={choosePromotion}
          onCancel={() => setPending(null)}
        />
      )}

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  );
}
