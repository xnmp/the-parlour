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
 *
 * Keys ending in art files are PNG-backed ('hitler', 'night', 'room'); 'danger',
 * 'assassin', 'nightsky', 'agora' and 'sketch' are pure CSS washes (see
 * Room.css) — cheap to add, no asset required.
 *
 * TWO LAYERS. A `base` (set by the Room shell — a quiet default 'room' backdrop
 * while any game is in play) sits under an `override` (set by a game for a
 * dramatic per-viewer mood). The effective backdrop is `override ?? base`, so a
 * game raising then clearing its override reveals the base again instead of
 * snapping to nothing — the two never clobber each other.
 */
export type AmbientKey = 'hitler' | 'night' | 'danger' | 'assassin' | 'nightsky' | 'room' | 'agora' | 'sketch';

let override: AmbientKey | null = null;
let base: AmbientKey | null = null;
const listeners = new Set<() => void>();

const effective = (): AmbientKey | null => override ?? base;

/** The currently-shown backdrop (override over base). Exported for tests and
 * any non-React reader; components should use `useAmbientValue`. */
export const currentAmbient = (): AmbientKey | null => effective();

function notify(): void {
  for (const l of listeners) l();
}

/** Set the per-viewer override layer (games). */
export function setAmbient(key: AmbientKey | null): void {
  if (key === override) return;
  override = key;
  notify();
}

/** Set the base layer (the Room shell's quiet default). */
export function setAmbientBase(key: AmbientKey | null): void {
  if (key === base) return;
  base = key;
  notify();
}

export function useAmbientValue(): AmbientKey | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    effective,
    () => null,
  );
}

/**
 * Set the override ambient while `key` is truthy; clear it when `key` changes to
 * null or the component unmounts. Call from a game UI with a derived value, e.g.
 * `useAmbient(view.yourRole === 'hitler' ? 'hitler' : null)`.
 */
export function useAmbient(key: AmbientKey | null): void {
  useEffect(() => {
    setAmbient(key);
    return () => setAmbient(null);
  }, [key]);
}

/**
 * Set the base ambient while mounted; clear on unmount. Call from the Room
 * shell so every game gets a quiet default backdrop unless it raises its own.
 */
export function useAmbientBase(key: AmbientKey | null): void {
  useEffect(() => {
    setAmbientBase(key);
    return () => setAmbientBase(null);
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
