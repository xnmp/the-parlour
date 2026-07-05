import { useState } from 'react';
import type { Action, View } from '@parlour/games/gartic/engine.js';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { useCountdown } from '../../hooks/useCountdown';
import { playSound } from '../../lib/sound';
import { Countdown } from './Countdown';
import { DEFAULT_PROMPT_LABEL, PHASE_TAGLINE, SPECTATOR_NOTE_WRITE, submittedWaitingCopy } from './copy';
import { TimeFlash } from './TimeFlash';
import { WaitingStrip } from './WaitingStrip';

type WriteView = Extract<View, { phase: 'write' }>;

interface WritePhaseProps {
  view: WriteView;
  send: (action: Action) => void;
  you: string | null;
  players: readonly { id: string; name: string; seat: number }[];
}

const MAX_LEN = 100;

export function WritePhase({ view, send, you, players }: WritePhaseProps) {
  const [text, setText] = useState('');
  const [submittedLocally, setSubmittedLocally] = useState(false);
  const isPlaying = you !== null && players.some((p) => p.id === you);
  const locked = submittedLocally || view.yourSubmitted;
  const seconds = useCountdown(view.deadline);
  const timesUp = seconds <= 0 && isPlaying && !locked;

  const submit = (): void => {
    const trimmed = text.trim();
    if (!isPlaying || locked || trimmed.length === 0) return;
    playSound('tap');
    send({ type: 'submitText', text: trimmed });
    setSubmittedLocally(true);
  };

  return (
    <div className="gartic-phase-panel view-enter">
      <Panel heading="Write">
        <p className="gartic-tagline">{PHASE_TAGLINE.write}</p>

        {!isPlaying ? (
          <p className="gartic-spectator-note">{SPECTATOR_NOTE_WRITE}</p>
        ) : locked ? (
          <div className="gartic-submitted-card">
            <p className="gartic-submitted-card__body">
              {submittedWaitingCopy(text.trim() ? `You wrote: "${text.trim()}".` : 'Line sent.')}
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
            <label className="sr-only" htmlFor="gartic-prompt-input">
              {DEFAULT_PROMPT_LABEL}
            </label>
            <input
              id="gartic-prompt-input"
              data-testid="gartic-prompt-input"
              className="gartic-prompt-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_LEN}
              placeholder="a duel at dawn…"
              autoComplete="off"
              autoFocus
            />
            <div className="gartic-write-form__row">
              <span className="gartic-char-count mono">
                {text.trim().length}/{MAX_LEN}
              </span>
              <Countdown seconds={seconds} />
              <Button
                type="submit"
                variant="brass"
                data-testid="gartic-submit-text"
                disabled={text.trim().length === 0}
              >
                Send it in
              </Button>
            </div>
          </form>
        )}

        <TimeFlash show={timesUp} />
      </Panel>

      <WaitingStrip players={players} submittedNames={view.submitted} you={you} />
    </div>
  );
}
