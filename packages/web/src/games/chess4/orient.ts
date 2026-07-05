/**
 * 4-Player Chess — board orientation.
 *
 * The engine works entirely in fixed board coordinates (`{x,y}`, red's back
 * rank at y=0). The UI always seats the *viewer* at the bottom, facing up —
 * so every player sees their own army the same way, and spectators default
 * to Red's perspective. This module is the single place that translates
 * between the two; nothing else in the UI should reason about rotation.
 *
 * The board has an exact 90°-rotational symmetry (see board.ts): rotating
 * the whole 14×14 grid one quarter-turn maps Red's initial layout onto
 * Blue's, Blue's onto Yellow's, and so on. `toScreen`/`toGame` exploit that
 * directly — "seat s's view" is just "undo s quarter-turns, then flip
 * top-to-bottom for screen space".
 */
import { BOARD_SIZE } from '@parlour/games/chess4/board.js';
import type { Coord } from '@parlour/games/chess4/board.js';

const MAX = BOARD_SIZE - 1;

/** Rotate a board coordinate a quarter-turn clockwise about the board center. */
const rot90 = ({ x, y }: Coord): Coord => ({ x: y, y: MAX - x });

/** The inverse of {@link rot90}: a quarter-turn counter-clockwise. */
const rot90Inv = ({ x, y }: Coord): Coord => ({ x: MAX - y, y: x });

const normalizeSeat = (seat: number): number => ((seat % 4) + 4) % 4;

const applyTimes = (fn: (c: Coord) => Coord, c: Coord, times: number): Coord => {
  let cur = c;
  for (let i = 0; i < times; i++) cur = fn(cur);
  return cur;
};

/**
 * Screen column/row (`x`: 0=left…13=right, `y`: 0=top…13=bottom) for a board
 * coordinate, as seen by the player seated at `seat` (0 red, 1 blue, 2
 * yellow, 3 green — any other integer is wrapped into that range). Seat 0
 * is the identity: Red's back rank renders at the bottom.
 */
export const toScreen = (coord: Coord, seat: number): Coord => {
  const home = applyTimes(rot90Inv, coord, normalizeSeat(seat));
  return { x: home.x, y: MAX - home.y };
};

/** Inverse of {@link toScreen}: the board coordinate under a screen cell. */
export const toGame = (screen: Coord, seat: number): Coord => {
  const home: Coord = { x: screen.x, y: MAX - screen.y };
  return applyTimes(rot90, home, normalizeSeat(seat));
};
