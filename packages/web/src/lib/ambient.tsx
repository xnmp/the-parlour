import { useEffect, type ReactPortal } from 'react';
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

/**
 * Ambient backdrop store — lets a game UI set the room's atmosphere for ITS
 * OWN viewer (the value is never sent anywhere, so it's naturally per-player).
 * A fixed backdrop fills the margins around the (still-light, still-readable)
 * game panels; the mood is private to whoever it's for.
 *
 * Creative uses: only the Secret Hitler player sees the ominous room; the whole
 * werewolf table slips into moonlit night during the night phase.
 */
export type AmbientKey = 'hitler' | 'night';

let current: AmbientKey | null = null;
const listeners = new Set<() => void>();

export function setAmbient(key: AmbientKey | null): void {
  if (key === current) return;
  current = key;
  for (const l of listeners) l();
}

export function useAmbientValue(): AmbientKey | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
}

/**
 * Set the ambient while `key` is truthy; clear it when `key` changes to null or
 * the component unmounts. Call from a game UI with a derived value, e.g.
 * `useAmbient(view.yourRole === 'hitler' ? 'hitler' : null)`.
 */
export function useAmbient(key: AmbientKey | null): void {
  useEffect(() => {
    setAmbient(key);
    return () => setAmbient(null);
  }, [key]);
}

/**
 * The fixed backdrop layer. Portaled to <body> so it is ALWAYS viewport-sized —
 * rendering it inside a screen would let a transformed ancestor (a view-enter
 * animation) capture the `position: fixed` and clip it. Mount once at the app root.
 */
export function AmbientBackdrop(): ReactPortal | null {
  const ambient = useAmbientValue();
  if (!ambient) return null;
  return createPortal(
    <div className="ambient-backdrop" data-ambient={ambient} aria-hidden="true" />,
    document.body,
  );
}
