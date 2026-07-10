/**
 * Danger detection — is the viewer's own stack close enough to the top that
 * the room should heat up? Pure over the compressed board rows from
 * `SelfField.board` (see @parlour/games/tetris/engine.js): only ever look at
 * the caller's own board (never opponents') so the ambient stays a private,
 * per-player signal, matching `useAmbient`'s single-viewer contract.
 */

import { HIDDEN_ROWS, VISIBLE_ROWS } from './render';

/**
 * Rows of clearance (from the top of the VISIBLE well) before danger kicks
 * in. 6 of 20 visible rows (30%) — enough stack to be genuinely worrying but
 * still a couple of pieces from topping out (which happens around row 0-1,
 * the hidden spawn buffer). Chosen to read as an early warning, not a panic
 * only at the last possible moment.
 */
export const DANGER_ROWS = 6;

function isRowEmpty(row: string | undefined): boolean {
  if (!row) return true;
  for (let x = 0; x < row.length; x++) {
    if (row.charAt(x) !== '.') return false;
  }
  return true;
}

/**
 * True when the highest occupied cell in the VISIBLE playfield is within
 * {@link DANGER_ROWS} of the top. The hidden spawn buffer (the board's first
 * `HIDDEN_ROWS` rows) never counts — a piece merely spawning shouldn't flip
 * the room red. Malformed, missing, or empty boards read as safe.
 */
export function isInDanger(board: readonly string[] | null | undefined): boolean {
  if (!board || board.length === 0) return false;
  for (let vy = 0; vy < DANGER_ROWS && vy < VISIBLE_ROWS; vy++) {
    if (!isRowEmpty(board[vy + HIDDEN_ROWS])) return true;
  }
  return false;
}
