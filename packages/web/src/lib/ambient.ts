import { useEffect } from 'react';
import { useSyncExternalStore } from 'react';

/**
 * Ambient backdrop store — lets a game UI set the room's atmosphere for ITS
 * OWN viewer (the value is never sent anywhere, so it's naturally per-player).
 * The Room renders a fixed backdrop layer from the current key; game panels
 * stay on their light surfaces so text is always readable — the mood lives in
 * the margins around them.
 *
 * Creative uses: only the Secret Hitler player sees the ominous room; the
 * whole werewolf table shifts to moonlit night during the night phase.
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
 * Set the ambient while `key` is truthy; clear it when `key` changes to null
 * or the component unmounts. Call this from a game UI with a derived value,
 * e.g. `useAmbient(view.yourRole === 'hitler' ? 'hitler' : null)`.
 */
export function useAmbient(key: AmbientKey | null): void {
  useEffect(() => {
    setAmbient(key);
    return () => setAmbient(null);
  }, [key]);
}
