/**
 * Pure transition rule for the private "you've been checked" audio cue.
 *
 * Fires exactly once per NEW check: false→true (or the first render landing
 * directly in check, e.g. a reconnect mid-check) plays; true→true while
 * still in check stays silent; true→false and false→false are silent.
 * `prevChecked === undefined` means "no prior observation" (initial mount) —
 * deliberately treated like `false` so mounting straight into check still
 * warns the player once, since a reconnect mid-check deserves the alarm.
 */
export function enteredCheck(prevChecked: boolean | undefined, nextChecked: boolean): boolean {
  return nextChecked && prevChecked !== true;
}
