import { describe, expect, it } from 'vitest';
import { createRng } from '@parlour/shared';
import type { GamePlayer } from '@parlour/shared';

import type { Color } from './board.js';
import { idx } from './board.js';
import { engine } from './engine.js';
import { PLAYER_IDS, makeState } from './testkit.js';

const ctx = { now: 0, rng: createRng(1) };

const PLAYERS: GamePlayer[] = [
  { id: 'p-red', name: 'Red', seat: 0 },
  { id: 'p-blue', name: 'Blue', seat: 1 },
  { id: 'p-yellow', name: 'Yellow', seat: 2 },
  { id: 'p-green', name: 'Green', seat: 3 },
];

const countPieces = (board: (unknown | null)[]): number => board.filter((s) => s !== null).length;

// --- init -------------------------------------------------------------------

describe('init', () => {
  it('produces the opening position with red to move', () => {
    const state = engine.init(PLAYERS, ctx);
    expect(state.turn).toBe('red');
    expect(state.alive).toEqual(['red', 'blue', 'yellow', 'green']);
    expect(countPieces(state.board)).toBe(64);
    expect(state.board).toHaveLength(196);
    expect(engine.status(state).phase).toBe('active');
  });
});

// --- turn order & validation ------------------------------------------------

describe('applyAction validation', () => {
  it('advances the turn to the next army after a legal move', () => {
    const state = engine.init(PLAYERS, ctx);
    const { state: next, events = [] } = engine.applyAction(
      state,
      'p-red',
      { type: 'move', from: { x: 7, y: 1 }, to: { x: 7, y: 3 } },
      ctx,
    );
    expect(next.turn).toBe('blue');
    expect(next.history).toHaveLength(1);
    expect(events.some((e) => e.type === 'moved')).toBe(true);
    expect(next.board[idx(7, 3)]).toMatchObject({ kind: 'p', color: 'red' });
    expect(next.board[idx(7, 1)]).toBeNull();
  });

  it('rejects a move made out of turn', () => {
    const state = engine.init(PLAYERS, ctx);
    expect(() =>
      engine.applyAction(state, 'p-blue', { type: 'move', from: { x: 1, y: 7 }, to: { x: 3, y: 7 } }, ctx),
    ).toThrow();
  });

  it('rejects an action from a non-player', () => {
    const state = engine.init(PLAYERS, ctx);
    expect(() =>
      engine.applyAction(state, 'stranger', { type: 'move', from: { x: 7, y: 1 }, to: { x: 7, y: 3 } }, ctx),
    ).toThrow();
  });

  it('rejects an illegal move', () => {
    const state = engine.init(PLAYERS, ctx);
    expect(() =>
      engine.applyAction(state, 'p-red', { type: 'move', from: { x: 7, y: 1 }, to: { x: 7, y: 5 } }, ctx),
    ).toThrow();
  });

  it('rejects moves once the game has ended', () => {
    const ended = makeState([{ x: 7, y: 0, kind: 'k', color: 'red' }], { turn: 'red', alive: ['red'] });
    expect(() =>
      engine.applyAction(ended, 'p-red', { type: 'move', from: { x: 7, y: 0 }, to: { x: 7, y: 1 } }, ctx),
    ).toThrow();
  });

  it('offers the standard 20 opening moves from 10 squares for red', () => {
    const state = engine.init(PLAYERS, ctx);
    const view = engine.view(state, 'p-red');
    expect(Object.keys(view.legalMoves)).toHaveLength(10);
    const total = Object.values(view.legalMoves).reduce((n, dests) => n + dests.length, 0);
    expect(total).toBe(20);
  });
});

// --- elimination ------------------------------------------------------------

describe('elimination on no legal move', () => {
  // Blue king boxed into the (0,3) pocket; red rooks cover every escape.
  const boxedBlue = (): ReturnType<typeof makeState> =>
    makeState(
      [
        { x: 7, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 1, kind: 'p', color: 'red', hasMoved: false },
        { x: 1, y: 10, kind: 'r', color: 'red' }, // covers (1,3) and (1,4)
        { x: 5, y: 4, kind: 'r', color: 'red' }, // covers (0,4)
        { x: 0, y: 3, kind: 'k', color: 'blue' },
        { x: 6, y: 13, kind: 'k', color: 'yellow' },
        { x: 13, y: 7, kind: 'k', color: 'green' },
      ],
      { turn: 'red' },
    );

  it('stalemates blue and skips its turn (FFA convention)', () => {
    const state = boxedBlue();
    const { state: next, events } = engine.applyAction(
      state,
      'p-red',
      { type: 'move', from: { x: 7, y: 1 }, to: { x: 7, y: 3 } },
      ctx,
    );
    expect(events).toContainEqual({ type: 'eliminated', color: 'blue' });
    expect(next.alive).toEqual(['red', 'yellow', 'green']);
    expect(next.eliminationOrder).toEqual(['blue']);
    expect(next.turn).toBe('yellow'); // blue's turn is skipped
  });

  it('checkmates blue when the pocket is also attacked', () => {
    const state = boxedBlue();
    // Add a rook giving check along rank 3 → checkmate rather than stalemate.
    state.board[idx(13, 3)] = { kind: 'r', color: 'red', hasMoved: true };
    const { state: next, events } = engine.applyAction(
      state,
      'p-red',
      { type: 'move', from: { x: 7, y: 1 }, to: { x: 7, y: 3 } },
      ctx,
    );
    expect(events).toContainEqual({ type: 'eliminated', color: 'blue' });
    expect(next.alive).not.toContain('blue');
  });

  it('turns eliminated pieces gray in the view', () => {
    const state = boxedBlue();
    const { state: next } = engine.applyAction(
      state,
      'p-red',
      { type: 'move', from: { x: 7, y: 1 }, to: { x: 7, y: 3 } },
      ctx,
    );
    const view = engine.view(next, 'p-yellow');
    expect(view.board[idx(0, 3)]).toMatchObject({ color: 'blue', gray: true });
    expect(view.board[idx(7, 0)]).toMatchObject({ color: 'red', gray: false });
  });
});

// --- capture events ---------------------------------------------------------

describe('captures', () => {
  it('reports the captured piece and records it in history', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 7, kind: 'r', color: 'red' },
        { x: 0, y: 6, kind: 'k', color: 'blue' },
        { x: 7, y: 10, kind: 'p', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'blue'] },
    );
    const { state: next, events = [] } = engine.applyAction(
      state,
      'p-red',
      { type: 'move', from: { x: 7, y: 7 }, to: { x: 7, y: 10 } },
      ctx,
    );
    const moved = events.find((e) => e.type === 'moved');
    expect(moved?.capture).toEqual({ color: 'blue', kind: 'p' });
    expect(next.board[idx(7, 10)]).toMatchObject({ kind: 'r', color: 'red' });
    expect(next.history[0]).toContain('x');
  });
});

// --- resign & win -----------------------------------------------------------

describe('resignation', () => {
  it('eliminates the current player and passes the turn', () => {
    const state = engine.init(PLAYERS, ctx);
    const { state: next, events } = engine.applyAction(state, 'p-red', { type: 'resign' }, ctx);
    expect(events).toContainEqual({ type: 'eliminated', color: 'red' });
    expect(next.alive).toEqual(['blue', 'yellow', 'green']);
    expect(next.turn).toBe('blue');
  });

  it('allows an off-turn player to resign without changing the turn', () => {
    const state = engine.init(PLAYERS, ctx);
    const { state: next } = engine.applyAction(state, 'p-blue', { type: 'resign' }, ctx);
    expect(next.alive).toEqual(['red', 'yellow', 'green']);
    expect(next.turn).toBe('red');
  });

  it('rejects a resignation from an already-eliminated player', () => {
    const state = engine.init(PLAYERS, ctx);
    const { state: afterRed } = engine.applyAction(state, 'p-red', { type: 'resign' }, ctx);
    expect(() => engine.applyAction(afterRed, 'p-red', { type: 'resign' }, ctx)).toThrow();
  });

  it('ends the game with the last army standing as winner', () => {
    let state = engine.init(PLAYERS, ctx);
    ({ state } = engine.applyAction(state, 'p-red', { type: 'resign' }, ctx)); // turn -> blue
    ({ state } = engine.applyAction(state, 'p-blue', { type: 'resign' }, ctx)); // turn -> yellow
    ({ state } = engine.applyAction(state, 'p-yellow', { type: 'resign' }, ctx)); // turn -> green
    const status = engine.status(state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.winners).toEqual(['p-green']);
      expect(status.summary).toContain('Green');
    }
    expect(engine.view(state, null).winner).toBe('green');
  });
});

// --- view -------------------------------------------------------------------

describe('view', () => {
  it('maps the viewer to their own colour and seat, spectator to null', () => {
    const state = engine.init(PLAYERS, ctx);
    expect(engine.view(state, 'p-yellow').yourColor).toBe('yellow');
    expect(engine.view(state, 'p-yellow').yourSeat).toBe(2);
    expect(engine.view(state, null).yourColor).toBeNull();
  });

  it('reports per-army check flags', () => {
    const state = makeState(
      [
        { x: 7, y: 7, kind: 'k', color: 'red' },
        { x: 7, y: 0, kind: 'r', color: 'blue' },
        { x: 0, y: 6, kind: 'k', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'blue'] },
    );
    const view = engine.view(state, 'p-red');
    expect(view.inCheck.red).toBe(true);
    expect(view.inCheck.blue).toBe(false);
  });

  it('is JSON-serializable', () => {
    const state = engine.init(PLAYERS, ctx);
    expect(() => JSON.stringify(engine.view(state, 'p-red'))).not.toThrow();
  });
});

// --- scripted game ----------------------------------------------------------

describe('scripted 24-ply game', () => {
  // A concrete, legal move-by-move sequence in strict R-B-Y-G turn order:
  // red develops a knight then shuffles a rook, blue shuffles a rook after a
  // pawn push, yellow marches its file-3 pawn down, green marches its rank-3
  // pawn across. No captures, no checks, nobody eliminated.
  const script: Array<[Color, number, number, number, number]> = [
    ['red', 4, 0, 3, 2],
    ['blue', 1, 3, 2, 3],
    ['yellow', 3, 12, 3, 10],
    ['green', 12, 3, 10, 3],
    ['red', 3, 0, 4, 0],
    ['blue', 0, 3, 1, 3],
    ['yellow', 3, 10, 3, 9],
    ['green', 10, 3, 9, 3],
    ['red', 4, 0, 3, 0],
    ['blue', 1, 3, 0, 3],
    ['yellow', 3, 9, 3, 8],
    ['green', 9, 3, 8, 3],
    ['red', 3, 0, 4, 0],
    ['blue', 0, 3, 1, 3],
    ['yellow', 3, 8, 3, 7],
    ['green', 8, 3, 7, 3],
    ['red', 4, 0, 3, 0],
    ['blue', 1, 3, 0, 3],
    ['yellow', 3, 7, 3, 6],
    ['green', 7, 3, 6, 3],
    ['red', 3, 0, 4, 0],
    ['blue', 0, 3, 1, 3],
    ['yellow', 3, 6, 3, 5],
    ['green', 6, 3, 5, 3],
  ];

  it('applies every scripted move and lands on the expected position', () => {
    let state = engine.init(PLAYERS, ctx);
    for (const [color, fx, fy, tx, ty] of script) {
      expect(state.turn).toBe(color); // strict turn order maintained
      state = engine.applyAction(
        state,
        PLAYER_IDS[color],
        { type: 'move', from: { x: fx, y: fy }, to: { x: tx, y: ty } },
        ctx,
      ).state;
    }

    expect(state.history).toHaveLength(24);
    expect(state.alive).toEqual(['red', 'blue', 'yellow', 'green']);
    expect(state.turn).toBe('red'); // 24 plies = 6 full rounds
    expect(countPieces(state.board)).toBe(64); // no captures

    // Final resting squares of every moved piece.
    expect(state.board[idx(4, 0)]).toMatchObject({ kind: 'r', color: 'red' });
    expect(state.board[idx(3, 2)]).toMatchObject({ kind: 'n', color: 'red' });
    expect(state.board[idx(1, 3)]).toMatchObject({ kind: 'r', color: 'blue' });
    expect(state.board[idx(2, 3)]).toMatchObject({ kind: 'p', color: 'blue' });
    expect(state.board[idx(3, 5)]).toMatchObject({ kind: 'p', color: 'yellow' });
    expect(state.board[idx(5, 3)]).toMatchObject({ kind: 'p', color: 'green' });
    expect(engine.status(state).phase).toBe('active');
  });
});
