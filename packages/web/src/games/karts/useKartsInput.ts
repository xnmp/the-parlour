import { useEffect, useRef } from 'react';
import type { Action } from '@parlour/games/karts/engine.js';
import type { KartInput } from '@parlour/games/karts/physics.js';
import { IDLE_INPUT } from '@parlour/games/karts/physics.js';

/**
 * Held-key driving: WASD/arrows steer, Space/Shift drifts, X/Enter fires the
 * item. The server stores held input, so we only send on *change*; the same
 * live input object feeds local prediction via `inputRef`.
 */

export interface KartsInputApi {
  /** Live input, read every animation frame by the prediction loop. */
  inputRef: { readonly current: KartInput };
  /** Touch-control hook: set one control on/off. */
  setControl: (control: 'throttle' | 'brake' | 'left' | 'right' | 'drift', on: boolean) => void;
  fireItem: () => void;
}

export function useKartsInput(
  enabled: boolean,
  send: (a: Action) => void,
  onUseItem?: () => void,
): KartsInputApi {
  const keys = useRef({ up: false, down: false, left: false, right: false, drift: false });
  const inputRef = useRef<KartInput>(IDLE_INPUT);
  const sendRef = useRef(send);
  sendRef.current = send;
  const useItemRef = useRef(onUseItem);
  useItemRef.current = onUseItem;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const api = useRef<KartsInputApi | null>(null);
  if (!api.current) {
    const push = (): void => {
      const k = keys.current;
      const next: KartInput = {
        throttle: k.up,
        brake: k.down,
        steer: (k.left ? -1 : 0) + (k.right ? 1 : 0),
        drift: k.drift,
      };
      const cur = inputRef.current;
      if (
        next.throttle === cur.throttle &&
        next.brake === cur.brake &&
        next.steer === cur.steer &&
        next.drift === cur.drift
      ) {
        return;
      }
      inputRef.current = next;
      if (enabledRef.current) sendRef.current({ type: 'input', ...next });
    };
    api.current = {
      inputRef,
      setControl: (control, on) => {
        if (control === 'throttle') keys.current.up = on;
        else if (control === 'brake') keys.current.down = on;
        else if (control === 'left') keys.current.left = on;
        else if (control === 'right') keys.current.right = on;
        else keys.current.drift = on;
        push();
      },
      fireItem: () => {
        if (enabledRef.current) {
          sendRef.current({ type: 'useItem' });
          useItemRef.current?.();
        }
      },
    };
  }

  useEffect(() => {
    if (!enabled) return;
    const setControl = api.current!.setControl;

    const map = (code: string): 'throttle' | 'brake' | 'left' | 'right' | 'drift' | 'item' | null => {
      switch (code) {
        case 'ArrowUp':
        case 'KeyW':
          return 'throttle';
        case 'ArrowDown':
        case 'KeyS':
          return 'brake';
        case 'ArrowLeft':
        case 'KeyA':
          return 'left';
        case 'ArrowRight':
        case 'KeyD':
          return 'right';
        case 'Space':
        case 'ShiftLeft':
        case 'ShiftRight':
          return 'drift';
        case 'KeyX':
        case 'Enter':
          return 'item';
        default:
          return null;
      }
    };

    const down = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const control = map(e.code);
      if (!control) return;
      e.preventDefault();
      if (control === 'item') {
        if (!e.repeat) api.current!.fireItem();
        return;
      }
      setControl(control, true);
    };
    const up = (e: KeyboardEvent): void => {
      const control = map(e.code);
      if (!control || control === 'item') return;
      setControl(control, false);
    };
    const blur = (): void => {
      setControl('throttle', false);
      setControl('brake', false);
      setControl('left', false);
      setControl('right', false);
      setControl('drift', false);
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      blur(); // release everything (also tells the server) on teardown
    };
  }, [enabled]);

  return api.current;
}
