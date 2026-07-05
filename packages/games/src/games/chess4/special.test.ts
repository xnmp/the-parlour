import { describe, expect, it } from 'vitest';
import { createRng } from '@parlour/shared';

import type { Color, PieceKind } from './board.js';
import { idx } from './board.js';
import { engine, legalMovesFor } from './engine.js';
import type { EnPassantTarget } from './movegen.js';
import { PLAYER_IDS, c, destinations, findMove, makeState } from './testkit.js';

const ctx = { now: 0, rng: createRng(1) };

// --- En passant in all four capturing directions ----------------------------

interface EpCase {
  name: string;
  mover: Color;
  victim: Color;
  moverPawn: [number, number];
  victimPawn: [number, number];
  epTarget: [number, number];
  moverKing: [number, number];
  victimKing: [number, number];
}

const epCases: EpCase[] = [
  {
    name: 'blue captures red',
    mover: 'blue',
    victim: 'red',
    moverPawn: [6, 1],
    victimPawn: [7, 3],
    epTarget: [7, 2],
    moverKing: [0, 6],
    victimKing: [10, 0],
  },
  {
    name: 'yellow captures blue',
    mover: 'yellow',
    victim: 'blue',
    moverPawn: [3, 7],
    victimPawn: [3, 6],
    epTarget: [2, 6],
    moverKing: [6, 13],
    victimKing: [0, 10],
  },
  {
    name: 'green captures yellow',
    mover: 'green',
    victim: 'yellow',
    moverPawn: [7, 12],
    victimPawn: [6, 10],
    epTarget: [6, 11],
    moverKing: [13, 7],
    victimKing: [10, 13],
  },
  {
    name: 'red captures green',
    mover: 'red',
    victim: 'green',
    moverPawn: [10, 5],
    victimPawn: [10, 6],
    epTarget: [11, 6],
    moverKing: [7, 0],
    victimKing: [13, 10],
  },
];

describe('en passant per direction', () => {
  for (const t of epCases) {
    it(t.name, () => {
      const lastDoubleStep: EnPassantTarget = {
        skipped: { x: t.epTarget[0], y: t.epTarget[1] },
        pawn: { x: t.victimPawn[0], y: t.victimPawn[1] },
        color: t.victim,
      };
      const state = makeState(
        [
          { x: t.moverKing[0], y: t.moverKing[1], kind: 'k', color: t.mover },
          { x: t.moverPawn[0], y: t.moverPawn[1], kind: 'p', color: t.mover },
          { x: t.victimKing[0], y: t.victimKing[1], kind: 'k', color: t.victim },
          { x: t.victimPawn[0], y: t.victimPawn[1], kind: 'p', color: t.victim },
        ],
        { turn: t.mover, alive: [t.mover, t.victim].sort() as Color[], lastDoubleStep },
      );

      // The e.p. capture is offered.
      const ep = findMove(legalMovesFor(state, c(t.moverPawn[0], t.moverPawn[1])), c(t.moverPawn[0], t.moverPawn[1]), c(t.epTarget[0], t.epTarget[1]));
      expect(ep?.enPassant).toBe(true);
      expect(ep?.capture).toBe(true);

      // Playing it removes the victim pawn (which is NOT on the destination square).
      const { state: next, events = [] } = engine.applyAction(
        state,
        PLAYER_IDS[t.mover],
        { type: 'move', from: { x: t.moverPawn[0], y: t.moverPawn[1] }, to: { x: t.epTarget[0], y: t.epTarget[1] } },
        ctx,
      );
      expect(next.board[idx(t.victimPawn[0], t.victimPawn[1])]).toBeNull();
      expect(next.board[idx(t.epTarget[0], t.epTarget[1])]).toMatchObject({ kind: 'p', color: t.mover });
      expect(events.some((e) => e.type === 'moved')).toBe(true);
    });
  }

  it('the e.p. right lasts only for the immediate next mover', () => {
    // After a red double-step, blue (next) may e.p.; but the stored right is
    // cleared as soon as blue plays anything else.
    const lastDoubleStep: EnPassantTarget = {
      skipped: { x: 7, y: 2 },
      pawn: { x: 7, y: 3 },
      color: 'red',
    };
    const state = makeState(
      [
        { x: 0, y: 6, kind: 'k', color: 'blue' },
        { x: 6, y: 1, kind: 'p', color: 'blue' },
        { x: 10, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 3, kind: 'p', color: 'red' },
      ],
      { turn: 'blue', alive: ['red', 'blue'], lastDoubleStep },
    );
    // Blue plays its king instead of capturing e.p.
    const { state: next } = engine.applyAction(state, PLAYER_IDS.blue, { type: 'move', from: { x: 0, y: 6 }, to: { x: 1, y: 6 } }, ctx);
    expect(next.lastDoubleStep).toBeNull();
  });
});

describe('en passant legality', () => {
  const base = (withPin: boolean) =>
    makeState(
      [
        { x: 10, y: 0, kind: 'k', color: 'red' },
        { x: 10, y: 5, kind: 'p', color: 'red' },
        { x: 10, y: 6, kind: 'p', color: 'green' },
        ...(withPin ? [{ x: 10, y: 13, kind: 'r' as PieceKind, color: 'blue' as Color }] : []),
      ],
      {
        turn: 'red',
        alive: ['red', 'blue', 'green'],
        lastDoubleStep: { skipped: { x: 11, y: 6 }, pawn: { x: 10, y: 6 }, color: 'green' },
      },
    );

  it('is legal when it does not expose the king', () => {
    expect(destinations(legalMovesFor(base(false), c(10, 5))).has('11,6')).toBe(true);
  });

  it('is illegal when removing the captured pawn exposes the king', () => {
    // Blue rook on file 10 is unblocked once the green pawn on (10,6) is taken.
    expect(legalMovesFor(base(true), c(10, 5))).toHaveLength(0);
  });
});

// --- Promotion in all four directions ---------------------------------------

interface PromoCase {
  color: Color;
  king: [number, number];
  pawn: [number, number];
  dest: [number, number];
}

const promoCases: PromoCase[] = [
  { color: 'red', king: [3, 0], pawn: [7, 9], dest: [7, 10] },
  { color: 'blue', king: [0, 6], pawn: [9, 3], dest: [10, 3] },
  { color: 'yellow', king: [6, 13], pawn: [7, 4], dest: [7, 3] },
  { color: 'green', king: [13, 7], pawn: [4, 10], dest: [3, 10] },
];

describe('promotion per direction', () => {
  for (const t of promoCases) {
    it(`${t.color} pawn promotes on reaching its 11th rank`, () => {
      // Keep a second army alive on a safe square so the game does not end.
      const other: Color = t.color === 'blue' ? 'red' : 'blue';
      const otherKing: [number, number] = other === 'red' ? [7, 0] : [0, 6];
      const state = makeState(
        [
          { x: t.king[0], y: t.king[1], kind: 'k', color: t.color },
          { x: t.pawn[0], y: t.pawn[1], kind: 'p', color: t.color },
          { x: otherKing[0], y: otherKing[1], kind: 'k', color: other },
        ],
        { turn: t.color, alive: [t.color, other].sort() as Color[] },
      );
      const moves = legalMovesFor(state, c(t.pawn[0], t.pawn[1])).filter(
        (m) => m.to.x === t.dest[0] && m.to.y === t.dest[1],
      );
      // Exactly four promotion choices land on the destination square.
      expect(new Set(moves.map((m) => m.promotion))).toEqual(new Set(['q', 'r', 'b', 'n']));
    });
  }

  it('defaults to a queen when no promotion is specified', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 9, kind: 'p', color: 'red' },
        { x: 0, y: 6, kind: 'k', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'blue'] },
    );
    const { state: next } = engine.applyAction(state, PLAYER_IDS.red, { type: 'move', from: { x: 7, y: 9 }, to: { x: 7, y: 10 } }, ctx);
    expect(next.board[idx(7, 10)]).toMatchObject({ kind: 'q', color: 'red' });
  });

  it('promotes to the requested piece', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 9, kind: 'p', color: 'red' },
        { x: 0, y: 6, kind: 'k', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'blue'] },
    );
    const { state: next } = engine.applyAction(
      state,
      PLAYER_IDS.red,
      { type: 'move', from: { x: 7, y: 9 }, to: { x: 7, y: 10 }, promotion: 'n' },
      ctx,
    );
    expect(next.board[idx(7, 10)]).toMatchObject({ kind: 'n', color: 'red' });
  });

  it('rejects an illegal promotion piece', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 9, kind: 'p', color: 'red' },
        { x: 0, y: 6, kind: 'k', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'blue'] },
    );
    expect(() =>
      engine.applyAction(
        state,
        PLAYER_IDS.red,
        { type: 'move', from: { x: 7, y: 9 }, to: { x: 7, y: 10 }, promotion: 'k' as PieceKind },
        ctx,
      ),
    ).toThrow();
  });

  it('promotes via a diagonal capture', () => {
    const state = makeState(
      [
        { x: 3, y: 0, kind: 'k', color: 'red' },
        { x: 7, y: 9, kind: 'p', color: 'red' },
        { x: 8, y: 10, kind: 'r', color: 'blue' },
        { x: 0, y: 6, kind: 'k', color: 'blue' },
      ],
      { turn: 'red', alive: ['red', 'blue'] },
    );
    const moves = legalMovesFor(state, c(7, 9)).filter((m) => m.to.x === 8 && m.to.y === 10);
    expect(moves.every((m) => m.capture)).toBe(true);
    expect(new Set(moves.map((m) => m.promotion))).toEqual(new Set(['q', 'r', 'b', 'n']));
  });
});
