import { useState } from 'react';
import type { Action, View } from '@parlour/games/gartic/engine.js';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { StrokePlayer } from '../../components/StrokePlayer';
import { useCountdown } from '../../hooks/useCountdown';
import { playSound } from '../../lib/sound';
import { blankDrawingCaption, CAPTION_LABEL, PHASE_TAGLINE, SPECTATOR_NOTE_DESCRIBE, submittedWaitingCopy } from './copy';
import { Countdown } from './Countdown';
import { toWebStrokes } from './strokeAdapter';
import { TimeFlash } from './TimeFlash';
import { WaitingStrip } from './WaitingStrip';

type DescribeView = Extract<View, { phase: 'describe' }>;

interface DescribePhaseProps {
  view: DescribeView;
  send: (action: Action) => void;
  you: string | null;
  players: readonly { id: string; name: string; seat: number }[];
}

const MAX_LEN = 100;

export function DescribePhase({ view, send, you, players }: DescribePhaseProps) {
  const [caption, setCaption] = useState('');
  const [submittedLocally, setSubmittedLocally] = useState(false);
  const locked = submittedLocally || view.yourSubmitted;
  const seconds = useCountdown(view.deadline);
  const timesUp = seconds <= 0 && view.assignment !== null && !locked;

  const submit = (): void => {
    const trimmed = caption.trim();
    if (locked || view.assignment === null || trimmed.length === 0) return;
    playSound('tap');
    send({ type: 'submitText', text: trimmed });
    setSubmittedLocally(true);
  };

  return (
    <div className="gartic-phase-panel view-enter">
      <Panel heading="Describe">
        <p className="gartic-tagline">{PHASE_TAGLINE.describe}</p>

        {view.assignment === null ? (
          <p className="gartic-spectator-note">{SPECTATOR_NOTE_DESCRIBE}</p>
        ) : (
          <>
            <div className="gartic-shown-drawing">
              {view.assignment.strokes.length === 0 ? (
                <p className="gartic-drawing__blank-caption">{blankDrawingCaption}</p>
              ) : (
                <StrokePlayer strokes={toWebStrokes(view.assignment.strokes)} />
              )}
            </div>

            {locked ? (
              <div className="gartic-submitted-card">
                <p className="gartic-submitted-card__body">
                  {submittedWaitingCopy(caption.trim() ? `You wrote: "${caption.trim()}".` : 'Caption sent.')}
                </p>
              </div>
            ) : (
              <form
                className="gartic-write-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                <label className="sr-only" htmlFor="gartic-caption-input">
                  {CAPTION_LABEL}
                </label>
                <input
                  id="gartic-caption-input"
                  data-testid="gartic-caption-input"
                  className="gartic-prompt-input"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={MAX_LEN}
                  placeholder="what… is that"
                  autoComplete="off"
                  autoFocus
                />
                <div className="gartic-write-form__row">
                  <span className="gartic-char-count mono">
                    {caption.trim().length}/{MAX_LEN}
                  </span>
                  <Countdown seconds={seconds} />
                  <Button
                    type="submit"
                    variant="brass"
                    data-testid="gartic-submit-text"
                    disabled={caption.trim().length === 0}
                  >
                    Send it in
                  </Button>
                </div>
              </form>
            )}
          </>
        )}

        <TimeFlash show={timesUp} />
      </Panel>

      <WaitingStrip players={players} submittedNames={view.submitted} you={you} />
    </div>
  );
}
