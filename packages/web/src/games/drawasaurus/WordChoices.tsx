import type { Action } from '@parlour/games/drawasaurus/engine.js';

interface WordChoicesProps {
  choices: readonly string[];
  /** Whole seconds remaining of the 10s pick window. */
  seconds: number;
  send: (action: Action) => void;
}

/** Word-pick deadline — docs/games/drawasaurus.md "Flow". */
const CHOOSE_SECONDS = 10;
const RADIUS = 18;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** The drawer's word-pick screen: 3 big cards and a 10s pie timer. */
export function WordChoices({ choices, seconds, send }: WordChoicesProps) {
  const remaining = Math.max(0, Math.min(CHOOSE_SECONDS, seconds));
  const dashoffset = CIRCUMFERENCE * (1 - remaining / CHOOSE_SECONDS);

  return (
    <div className="dz-choices view-enter">
      <div className="dz-choices__timer" data-testid="draw-timer" aria-label={`${remaining} seconds to choose`}>
        <svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true">
          <circle cx="20" cy="20" r={RADIUS} className="dz-choices__timer-track" />
          <circle
            cx="20"
            cy="20"
            r={RADIUS}
            className="dz-choices__timer-arc"
            transform="rotate(-90 20 20)"
            style={{ strokeDasharray: CIRCUMFERENCE, strokeDashoffset: dashoffset }}
          />
        </svg>
        <span className="dz-choices__timer-num mono oldstyle">{remaining}</span>
      </div>

      <p className="dz-choices__tagline">Pick your weapon.</p>

      <div className="dz-choices__cards">
        {choices.map((word, i) => (
          <button
            key={word}
            type="button"
            className="dz-choices__card"
            data-testid={`draw-word-choice-${i}`}
            onClick={() => send({ type: 'chooseWord', word })}
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  );
}
