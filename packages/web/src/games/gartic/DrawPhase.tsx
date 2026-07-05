import { useState } from 'react';
import type { Action, View } from '@parlour/games/gartic/engine.js';
import { Button } from '../../components/Button';
import { DrawingCanvas } from '../../components/DrawingCanvas';
import { Panel } from '../../components/Panel';
import { StrokePlayer } from '../../components/StrokePlayer';
import { useCountdown } from '../../hooks/useCountdown';
import type { Stroke } from '../../lib/strokes';
import { playSound } from '../../lib/sound';
import { Countdown } from './Countdown';
import { PHASE_TAGLINE, SPECTATOR_NOTE_DRAW, submittedWaitingCopy } from './copy';
import { toStrokeInputs } from './strokeAdapter';
import { TimeFlash } from './TimeFlash';
import { WaitingStrip } from './WaitingStrip';

type DrawView = Extract<View, { phase: 'draw' }>;

interface DrawPhaseProps {
  view: DrawView;
  send: (action: Action) => void;
  you: string | null;
  players: readonly { id: string; name: string; seat: number }[];
}

export function DrawPhase({ view, send, you, players }: DrawPhaseProps) {
  const [ops, setOps] = useState<Stroke[]>([]);
  const [submittedLocally, setSubmittedLocally] = useState(false);
  const locked = submittedLocally || view.yourSubmitted;
  const seconds = useCountdown(view.deadline);
  const timesUp = seconds <= 0 && view.assignment !== null && !locked;

  const submit = (): void => {
    if (locked || view.assignment === null) return;
    playSound('tap');
    send({ type: 'submitDrawing', strokes: toStrokeInputs(ops) });
    setSubmittedLocally(true);
  };

  return (
    <div className="gartic-phase-panel view-enter">
      <Panel heading="Draw">
        <p className="gartic-tagline">{PHASE_TAGLINE.draw}</p>

        {view.assignment === null ? (
          <p className="gartic-spectator-note">{SPECTATOR_NOTE_DRAW}</p>
        ) : (
          <>
            <blockquote className="gartic-assignment">“{view.assignment.text}”</blockquote>

            {locked ? (
              <div className="gartic-submitted-card">
                <p className="gartic-submitted-card__body">{submittedWaitingCopy('Drawing sent in.')}</p>
                <div data-testid="gartic-canvas" className="gartic-canvas-wrap gartic-canvas-wrap--done">
                  <StrokePlayer strokes={ops} />
                </div>
              </div>
            ) : (
              <>
                <div data-testid="gartic-canvas" className="gartic-canvas-wrap">
                  <DrawingCanvas strokes={ops} onStroke={(s) => setOps((prev) => [...prev, s])} />
                </div>
                <div className="gartic-draw-form__row">
                  <Countdown seconds={seconds} />
                  <Button type="button" variant="brass" data-testid="gartic-submit-drawing" onClick={submit}>
                    Send it down the line
                  </Button>
                </div>
              </>
            )}
          </>
        )}

        <TimeFlash show={timesUp} />
      </Panel>

      <WaitingStrip players={players} submittedNames={view.submitted} you={you} />
    </div>
  );
}
