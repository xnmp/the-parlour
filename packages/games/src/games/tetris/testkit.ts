/**
 * Test-only helpers for driving the Tetris engine deterministically and for
 * constructing controlled board scenarios. Not used by production code.
 */

import type { EngineCtx, GameEvent, GamePlayer, PlayerId, Rng } from '@parlour/shared';
import { createRng } from '@parlour/shared';

import type { Board, Cell } from './field.js';
import { HEIGHT, WIDTH } from './field.js';
import type { Piece } from './pieces.js';
import type { PlayerState, State, View } from './engine.js';
import { engine } from './engine.js';

/** N players `p0..p{n-1}` with matching names and seats. */
export function mkPlayers(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, seat: i }));
}

function parseCell(ch: string): Cell {
  if (ch === '.' || ch === ' ') return null;
  if (ch === 'X' || ch === '#') return 'G';
  return ch as Cell;
}

/** Build a board from bottom-anchored rows (last string = row 21). */
export function withBottomRows(rows: readonly string[]): Board {
  const parsed: Cell[][] = rows.map((r) => {
    const cells = r.split('').map(parseCell);
    if (cells.length !== WIDTH) throw new Error(`row must be ${WIDTH} wide: "${r}"`);
    return cells;
  });
  const pad = HEIGHT - parsed.length;
  const empties: Cell[][] = Array.from({ length: pad }, () => new Array<Cell>(WIDTH).fill(null));
  return [...empties, ...parsed];
}

/** An empty board with the given absolute cells filled with garbage. */
export function boardWith(filled: readonly (readonly [number, number])[]): Board {
  const rows: Cell[][] = Array.from({ length: HEIGHT }, () => new Array<Cell>(WIDTH).fill(null));
  for (const [x, y] of filled) rows[y]![x] = 'G';
  return rows;
}

/** Replace a player (by seat) with a patched copy. */
export function setPlayer(state: State, seat: number, patch: Partial<PlayerState>): State {
  const idx = state.players.findIndex((p) => p.seat === seat);
  const players = state.players.slice();
  players[idx] = { ...players[idx]!, ...patch };
  return { ...state, players };
}

/** A thin harness that threads one rng and a mutable clock through the engine. */
export class Harness {
  now: number;
  state: State;
  readonly rng: Rng;

  constructor(players: GamePlayer[], seed: number, now0 = 0) {
    this.rng = createRng(seed);
    this.now = now0;
    this.state = engine.init(players, this.ctx());
  }

  private ctx(): EngineCtx {
    return { now: this.now, rng: this.rng };
  }

  /** Set the clock and return `this` for chaining. */
  at(ms: number): this {
    this.now = ms;
    return this;
  }

  act(id: PlayerId, type: string): readonly GameEvent[] {
    const r = engine.applyAction(this.state, id, { type } as never, this.ctx());
    this.state = r.state;
    return r.events ?? [];
  }

  /** Run a tick at the current clock. Returns events, or null if unchanged. */
  tick(): readonly GameEvent[] | null {
    const r = engine.tick!(this.state, this.ctx());
    if (r === null) return null;
    this.state = r.state;
    return r.events ?? [];
  }

  view(viewer: PlayerId | null): View {
    return engine.view(this.state, viewer);
  }

  player(seat: number): PlayerState {
    return this.state.players.find((p) => p.seat === seat)!;
  }
}
