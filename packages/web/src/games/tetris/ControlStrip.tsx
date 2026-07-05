import type { Action } from '@parlour/games/tetris/engine.js';

interface Props {
  readonly send: (a: Action) => void;
  readonly enabled: boolean;
  readonly onHardDrop?: () => void;
}

interface Ctl {
  readonly testid: string;
  readonly label: string;
  readonly action: Action;
}

const CONTROLS: readonly Ctl[] = [
  { testid: 'tetris-btn-left', label: 'Move left', action: { type: 'left' } },
  { testid: 'tetris-btn-right', label: 'Move right', action: { type: 'right' } },
  { testid: 'tetris-btn-rotate-cw', label: 'Rotate clockwise', action: { type: 'rotateCw' } },
  { testid: 'tetris-btn-rotate-ccw', label: 'Rotate counter-clockwise', action: { type: 'rotateCcw' } },
  { testid: 'tetris-btn-soft', label: 'Soft drop', action: { type: 'softDrop' } },
  { testid: 'tetris-btn-hard', label: 'Hard drop', action: { type: 'hardDrop' } },
  { testid: 'tetris-btn-hold', label: 'Hold piece', action: { type: 'hold' } },
];

/**
 * A visually-hidden but keyboard-focusable control surface. Real play is on the
 * keyboard; this lets assistive tech — and e2e — drive one deterministic action
 * per activation without synthesizing key events.
 */
export function ControlStrip({ send, enabled, onHardDrop }: Props) {
  return (
    <div className="sr-only" role="group" aria-label="Piece controls">
      {CONTROLS.map((c) => (
        <button
          key={c.testid}
          type="button"
          data-testid={c.testid}
          aria-label={c.label}
          disabled={!enabled}
          onClick={() => {
            if (!enabled) return;
            if (c.action.type === 'hardDrop') onHardDrop?.();
            send(c.action);
          }}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
