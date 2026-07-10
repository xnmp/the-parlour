import { useEffect, useRef } from 'react';
import type { Action, View } from '@parlour/games/chess/engine.js';
import { Panel } from '../../components/Panel';
import { PlayerChip } from '../../components/PlayerChip';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { Board } from './Board';
import { CapturedTray, materialValue } from './CapturedTray';
import { enteredCheck } from './checkAlarm';
import { GameControls } from './GameControls';
import { HistoryPanel } from './HistoryPanel';
import { isPieceType, sanIsCapture, sanIsCheck, type PieceColor, type PieceType } from './moves';
import './Chess.css';

/** The engine's view/action types are the only "opaque" boundary; everything
 *  downstream of this module is strongly typed against them. */
export default function Chess(raw: GameUIProps) {
  const view = raw.view as View;
  const { you, players, onEvent } = raw;
  const send = (action: Action): void => raw.send(action);

  // The engine only emits `moved` events; capture/check land a heavier sound,
  // a plain move a quieter tap. Game-start/end sounds are the shell's job.
  useEffect(
    () =>
      onEvent((e) => {
        if (e.type !== 'moved') return;
        const san = typeof e.san === 'string' ? e.san : '';
        if (sanIsCheck(san)) playSound('chime');
        else if (sanIsCapture(san)) playSound('womp');
        else playSound('tap');
      }),
    [onEvent],
  );

  const ended = view.result !== null;

  // Private warning shot: fires only for the player whose own king just
  // entered check, once per transition. `inCheck` is scoped to whoever's
  // turn it is (chess.js semantics), so it's "you" only when it's your
  // move too. Gating on `!ended` doubles as the cheap checkmate exclusion —
  // the same move that mates you also ends the game, so `inCheck` here
  // reads as false and the shell's end sound covers it instead.
  const youInCheck = view.inCheck && !ended && view.turn === view.yourColor;
  const prevYouInCheck = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (enteredCheck(prevYouInCheck.current, youInCheck)) playSound('womp');
    prevYouInCheck.current = youInCheck;
  }, [youInCheck]);

  const flipped = view.yourColor === 'b';
  const interactive = !ended && view.yourColor !== null && view.turn === view.yourColor;

  const whitePlayer = players.find((p) => p.seat === 0);
  const blackPlayer = players.find((p) => p.seat === 1);
  const moverName = (color: PieceColor): string =>
    (color === 'w' ? whitePlayer : blackPlayer)?.name ?? (color === 'w' ? 'White' : 'Black');

  const lastSan = view.history[view.history.length - 1];
  const lastMoveWasCapture = lastSan !== undefined && sanIsCapture(lastSan);

  // The engine's view carries capture lists as plain strings; narrow once here.
  const capturedByWhite: PieceType[] = view.capturedPieces.w.filter(isPieceType);
  const capturedByBlack: PieceType[] = view.capturedPieces.b.filter(isPieceType);
  const capturedBy = (color: PieceColor): PieceType[] =>
    color === 'w' ? capturedByWhite : capturedByBlack;

  const materialDiff = materialValue(capturedByWhite) - materialValue(capturedByBlack);
  const trayFor = (
    color: PieceColor,
  ): { captured: readonly PieceType[]; opponentColor: PieceColor; materialLead: number } => ({
    captured: capturedBy(color),
    opponentColor: color === 'w' ? 'b' : 'w',
    materialLead: Math.max(color === 'w' ? materialDiff : -materialDiff, 0),
  });

  const topColor: PieceColor = flipped ? 'w' : 'b';
  const bottomColor: PieceColor = flipped ? 'b' : 'w';
  const topPlayer = topColor === 'w' ? whitePlayer : blackPlayer;
  const bottomPlayer = bottomColor === 'w' ? whitePlayer : blackPlayer;

  const opponent = players.find((p) => p.id !== you);
  const opponentName = opponent?.name ?? 'your opponent';

  const isYourTurn = interactive; // interactive already means "it's you, and it's your turn"
  const turnLabel = ended
    ? view.result!.summary
    : `${isYourTurn ? 'Your move' : `${moverName(view.turn)}'s move`}${view.inCheck ? ' — check' : ''}`;

  const resultTone = !view.result
    ? ''
    : view.result.winners.length === 0
      ? 'draw'
      : you !== null && view.result.winners.includes(you)
        ? 'win'
        : you !== null
          ? 'loss'
          : 'watched';

  const headline = !view.result
    ? ''
    : view.result.winners.length === 0
      ? 'A draw.'
      : you === null
        ? 'Game over.'
        : view.result.winners.includes(you)
          ? 'You win!'
          : 'You lose.';

  return (
    <div className="chess view-enter">
      <div className="chess__status">
        <span className={`chess__turn ${view.inCheck && !ended ? 'chess__turn--check' : ''}`} data-testid="chess-turn">
          {turnLabel}
        </span>
      </div>

      {view.result && (
        <div className={`chess-result chess-result--${resultTone}`} data-testid="chess-result">
          <div className="chess-result__headline">{headline}</div>
          <div className="chess-result__summary">{view.result.summary}</div>
        </div>
      )}

      <div className="chess__layout">
        <div className="chess__table">
          <PlayerChip
            name={topPlayer?.name ?? moverName(topColor)}
            isYou={topPlayer?.id === you}
            active={!ended && view.turn === topColor}
            trailing={<CapturedTray {...trayFor(topColor)} />}
          />

          <Board
            fen={view.fen}
            flipped={flipped}
            lastMove={view.lastMove}
            lastMoveWasCapture={lastMoveWasCapture}
            inCheck={view.inCheck}
            turn={view.turn}
            interactive={interactive}
            onMove={(from, to, promotion) => send({ type: 'move', from, to, promotion })}
          />

          <PlayerChip
            name={bottomPlayer?.name ?? moverName(bottomColor)}
            isYou={bottomPlayer?.id === you}
            active={!ended && view.turn === bottomColor}
            trailing={<CapturedTray {...trayFor(bottomColor)} />}
          />
        </div>

        <aside className="chess__rail">
          <Panel heading="Moves">
            <HistoryPanel history={view.history} />
          </Panel>
          <Panel heading="Table">
            <GameControls
              you={you}
              drawOffer={view.drawOffer}
              ended={ended}
              opponentName={opponentName}
              send={send}
            />
          </Panel>
        </aside>
      </div>
    </div>
  );
}
