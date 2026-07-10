/**
 * Nudges the tab title while the game starts in a backgrounded tab, so a
 * player who's tabbed away notices the table is ready. Restores the
 * original title the moment the tab is foregrounded again.
 */

const PREFIX = '▲ The table\'s ready — ';

/** Pure: prefixes `base` with the nudge marker, unless already nudged. */
export function nudgeTitle(base: string): string {
  return base.startsWith(PREFIX) ? base : `${PREFIX}${base}`;
}

/** Pure: only nudge when the document is actually hidden. */
export function shouldNudge(hidden: boolean): boolean {
  return hidden;
}

/**
 * True only while a nudge is currently applied and its restore listener is
 * still armed. Guards against a second call (e.g. two `gameStarted` events
 * while still backgrounded) capturing the ALREADY-nudged title as its
 * "original" and restoring the tab to the prefixed string permanently.
 */
let pending = false;

/**
 * Effectful: if the tab is currently hidden, swap the title for the nudged
 * form and restore it the next time the tab becomes visible. No-op outside a
 * DOM environment, when the tab is already visible, or when a nudge is
 * already in flight. Safe to call repeatedly.
 */
export function installTitleNudge(): void {
  if (typeof document === 'undefined') return;
  if (pending) return; // a nudge is already applied; don't re-capture the title
  if (!shouldNudge(document.hidden)) return;

  const original = document.title;
  document.title = nudgeTitle(original);
  pending = true;

  const onVisible = (): void => {
    if (document.hidden) return;
    document.title = original;
    pending = false;
    document.removeEventListener('visibilitychange', onVisible);
  };
  document.addEventListener('visibilitychange', onVisible);
}
