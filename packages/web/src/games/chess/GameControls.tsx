import { useEffect, useState } from 'react';
import type { Action } from '@parlour/games/chess/engine.js';
import { Button } from '../../components/Button';

const ARM_TIMEOUT_MS = 3000;

interface ArmedButtonProps {
  testId: string;
  label: string;
  armedLabel: string;
  onConfirm: () => void;
}

/** A destructive action button that needs a second click, within a few seconds,
 *  to actually fire — no native `confirm()` dialog, stays in the room's voice. */
function ArmedButton({ testId, label, armedLabel, onConfirm }: ArmedButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), ARM_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <Button
      variant="danger"
      data-testid={testId}
      aria-label={armed ? `${armedLabel} — click again to confirm` : label}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
    >
      {armed ? armedLabel : label}
    </Button>
  );
}

interface GameControlsProps {
  you: string | null;
  drawOffer: string | null;
  ended: boolean;
  opponentName: string;
  send: (action: Action) => void;
}

/** Resign / offer-draw / accept-draw / decline-draw — the whole "table talk". */
export function GameControls({ you, drawOffer, ended, opponentName, send }: GameControlsProps) {
  if (ended) {
    return <p className="controls__note">The game's over — thanks for the match.</p>;
  }
  if (you === null) {
    return <p className="controls__note">You're on the bench — enjoy the view.</p>;
  }

  const offeredByYou = drawOffer === you;
  const offeredByThem = drawOffer !== null && !offeredByYou;

  return (
    <div className="controls">
      {offeredByThem && (
        <div className="controls__offer">
          <p className="controls__offer-text">{opponentName} offers a draw.</p>
          <div className="controls__row">
            <ArmedButton
              testId="chess-accept-draw"
              label="Accept"
              armedLabel="Really accept?"
              onConfirm={() => send({ type: 'acceptDraw' })}
            />
            <Button
              variant="quiet"
              data-testid="chess-decline-draw"
              onClick={() => send({ type: 'declineDraw' })}
            >
              Decline
            </Button>
          </div>
        </div>
      )}
      {offeredByYou && <p className="controls__note">Draw offered — waiting on {opponentName}.</p>}
      <div className="controls__row">
        {!offeredByYou && !offeredByThem && (
          <Button variant="quiet" data-testid="chess-offer-draw" onClick={() => send({ type: 'offerDraw' })}>
            Offer draw
          </Button>
        )}
        <ArmedButton
          testId="chess-resign"
          label="Resign"
          armedLabel="Really resign?"
          onConfirm={() => send({ type: 'resign' })}
        />
      </div>
    </div>
  );
}
