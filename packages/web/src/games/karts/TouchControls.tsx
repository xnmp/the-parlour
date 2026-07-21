import type { KartsInputApi } from './useKartsInput.js';

/**
 * On-screen driving controls. Shown on coarse pointers; always in the DOM as
 * labelled buttons, which doubles as the game's accessible/e2e control strip
 * (see tetris ControlStrip for the pattern).
 */
export function TouchControls({ api, enabled }: { api: KartsInputApi; enabled: boolean }) {
  const hold = (control: 'throttle' | 'brake' | 'left' | 'right' | 'drift') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      api.setControl(control, true);
    },
    onPointerUp: () => api.setControl(control, false),
    onPointerCancel: () => api.setControl(control, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });
  return (
    <div className="karts__touch" aria-label="Driving controls">
      <div className="karts__touch-cluster">
        <button type="button" data-testid="karts-btn-left" aria-label="Steer left" disabled={!enabled} {...hold('left')}>
          ‹
        </button>
        <button type="button" data-testid="karts-btn-right" aria-label="Steer right" disabled={!enabled} {...hold('right')}>
          ›
        </button>
      </div>
      <div className="karts__touch-cluster">
        <button type="button" data-testid="karts-btn-item" aria-label="Use item" disabled={!enabled} onClick={() => api.fireItem()}>
          ✦
        </button>
        <button type="button" data-testid="karts-btn-drift" aria-label="Drift" disabled={!enabled} {...hold('drift')}>
          ⤾
        </button>
        <button type="button" data-testid="karts-btn-brake" aria-label="Brake" disabled={!enabled} {...hold('brake')}>
          ▾
        </button>
        <button type="button" data-testid="karts-btn-gas" aria-label="Accelerate" disabled={!enabled} {...hold('throttle')}>
          ▴
        </button>
      </div>
    </div>
  );
}
