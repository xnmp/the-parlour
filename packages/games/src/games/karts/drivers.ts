/**
 * The driver roster — MK64-style weight classes. Lights launch hard and turn
 * on a dime but get shoved around; heavies are slow out of the grid, fastest
 * flat-out, and bully everyone in a shunt. Stats are multipliers over the
 * physics base constants.
 */

export type DriverClass = 'light' | 'medium' | 'heavy';

export interface DriverDef {
  readonly name: string;
  readonly cls: DriverClass;
  /** Multiplier on acceleration rate. */
  readonly accel: number;
  /** Multiplier on top speed. */
  readonly top: number;
  /** Multiplier on steering rate. */
  readonly turn: number;
  /** Shunt mass — heavier karts push lighter ones. */
  readonly weight: number;
  /** One-line card blurb. */
  readonly blurb: string;
}

export const DRIVERS: readonly DriverDef[] = [
  { name: 'Pip', cls: 'light', accel: 1.16, top: 0.965, turn: 1.1, weight: 0.75, blurb: 'darts out of corners' },
  { name: 'Clementine', cls: 'light', accel: 1.12, top: 0.975, turn: 1.08, weight: 0.8, blurb: 'all elbows and apex' },
  { name: 'Juno', cls: 'medium', accel: 1.03, top: 1.0, turn: 1.02, weight: 1.0, blurb: 'balanced, dependable' },
  { name: 'Basil', cls: 'medium', accel: 1.0, top: 1.005, turn: 1.0, weight: 1.05, blurb: 'smooth as house red' },
  { name: 'Marou', cls: 'medium', accel: 0.98, top: 1.01, turn: 0.99, weight: 1.1, blurb: 'late on the brakes' },
  { name: 'Greta', cls: 'heavy', accel: 0.9, top: 1.045, turn: 0.94, weight: 1.3, blurb: 'unstoppable downhill' },
  { name: 'Duke', cls: 'heavy', accel: 0.87, top: 1.055, turn: 0.92, weight: 1.4, blurb: 'a wardrobe with wheels' },
  { name: 'Ozymandias', cls: 'heavy', accel: 0.85, top: 1.06, turn: 0.9, weight: 1.5, blurb: 'look on his laps, ye mighty' },
];

/** Names the house lends to CPU karts filling out the grid. */
export const BOT_NAMES: readonly string[] = [
  'Old Tom',
  'The Prof',
  'Mabel',
  'Sixpence',
  'Fen',
  'Cass',
  'Wren',
  'Barnaby',
];
