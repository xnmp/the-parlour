import { describe, expect, it } from 'vitest';
import { createRng, IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GamePlayer } from '@parlour/shared';
import { engine, initFromFen } from './engine.js';
import type { State } from './engine.js';

const ctx: EngineCtx = { now: 0, rng: createRng(1) };

const players: GamePlayer[] = [
  { id: 'white', name: 'Alice', seat: 0 },
  { id: 'black', name: 'Bob', seat: 1 },
];

function doMove(
  state: State,
  player: string,
  from: string,
  to: string,
  promotion?: 'q' | 'r' | 'b' | 'n',
) {
  return engine.applyAction(state, player, { type: 'move', from, to, promotion }, ctx);
}

describe('chess engine', () => {
  it('plays fool’s mate through to checkmate', () => {
    let state = engine.init(players, ctx);
    state = doMove(state, 'white', 'f2', 'f3').state;
    state = doMove(state, 'black', 'e7', 'e5').state;
    state = doMove(state, 'white', 'g2', 'g4').state;
    const result = doMove(state, 'black', 'd8', 'h4');
    state = result.state;

    expect(result.events).toEqual([{ type: 'moved', san: 'Qh4#', by: 'black' }]);
    expect(engine.view(state, null).history).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    expect(engine.status(state)).toEqual({
      phase: 'ended',
      winners: ['black'],
      summary: 'Checkmate — Bob wins',
    });
    expect(engine.view(state, null).inCheck).toBe(true);
    expect(engine.view(state, null).result).toEqual({
      winners: ['black'],
      summary: 'Checkmate — Bob wins',
    });
  });

  it('rejects illegal moves: wrong turn, bad square, non-players, and after game end', () => {
    const state = engine.init(players, ctx);

    // Black tries to move first; it is White's turn.
    expect(() => doMove(state, 'black', 'e7', 'e5')).toThrow(IllegalActionError);

    // Not a legal destination for this piece.
    expect(() => doMove(state, 'white', 'e2', 'e5')).toThrow(IllegalActionError);

    // Nonsense square.
    expect(() => doMove(state, 'white', 'e2', 'z9')).toThrow(IllegalActionError);

    // Spectators / unknown ids cannot act.
    expect(() => doMove(state, 'ghost', 'e2', 'e4')).toThrow(IllegalActionError);

    // Once the game has ended, no further actions are accepted.
    const mated = (() => {
      let s = engine.init(players, ctx);
      s = doMove(s, 'white', 'f2', 'f3').state;
      s = doMove(s, 'black', 'e7', 'e5').state;
      s = doMove(s, 'white', 'g2', 'g4').state;
      s = doMove(s, 'black', 'd8', 'h4').state;
      return s;
    })();
    expect(() => doMove(mated, 'white', 'e2', 'e4')).toThrow(IllegalActionError);
    expect(() => engine.applyAction(mated, 'white', { type: 'resign' }, ctx)).toThrow(
      IllegalActionError,
    );
  });

  it('promotes a pawn', () => {
    const state = initFromFen(players, '8/P6k/8/8/8/8/7K/8 w - - 0 1');
    const result = doMove(state, 'white', 'a7', 'a8', 'q');

    expect(result.state.history).toEqual(['a8=Q']);
    expect(result.events).toEqual([{ type: 'moved', san: 'a8=Q', by: 'white' }]);
    expect(engine.view(result.state, null).fen.startsWith('Q7/')).toBe(true);
  });

  it('rejects a pawn reaching the last rank without a promotion piece', () => {
    const state = initFromFen(players, '8/P6k/8/8/8/8/7K/8 w - - 0 1');
    expect(() => doMove(state, 'white', 'a7', 'a8')).toThrow(IllegalActionError);
  });

  it('ends the game on resignation, in favor of the other player', () => {
    const state = engine.init(players, ctx);
    const result = engine.applyAction(state, 'white', { type: 'resign' }, ctx);

    expect(engine.status(result.state)).toEqual({
      phase: 'ended',
      winners: ['black'],
      summary: 'Resignation — Bob wins',
    });
  });

  it('handles the draw-offer lifecycle: decline, and the self-accept/decline guard', () => {
    let state = engine.init(players, ctx);

    // White offers, Black declines.
    state = engine.applyAction(state, 'white', { type: 'offerDraw' }, ctx).state;
    expect(engine.view(state, null).drawOffer).toBe('white');
    state = engine.applyAction(state, 'black', { type: 'declineDraw' }, ctx).state;
    expect(engine.view(state, null).drawOffer).toBeNull();
    expect(engine.status(state)).toEqual({ phase: 'active' });

    // White cannot accept or decline their own offer, and there is none pending now anyway.
    state = engine.applyAction(state, 'white', { type: 'offerDraw' }, ctx).state;
    expect(() => engine.applyAction(state, 'white', { type: 'acceptDraw' }, ctx)).toThrow(
      IllegalActionError,
    );
    expect(() => engine.applyAction(state, 'white', { type: 'declineDraw' }, ctx)).toThrow(
      IllegalActionError,
    );
  });

  it('voids a draw offer once the offerer moves without a response', () => {
    let state = engine.init(players, ctx);
    state = engine.applyAction(state, 'white', { type: 'offerDraw' }, ctx).state;
    expect(engine.view(state, null).drawOffer).toBe('white');

    // White moves instead of waiting for a response - the offer is voided.
    state = doMove(state, 'white', 'e2', 'e4').state;
    expect(engine.view(state, null).drawOffer).toBeNull();
    expect(engine.status(state)).toEqual({ phase: 'active' });
  });

  it('agrees a draw when the offer is accepted', () => {
    let state = engine.init(players, ctx);
    state = engine.applyAction(state, 'white', { type: 'offerDraw' }, ctx).state;
    state = engine.applyAction(state, 'black', { type: 'acceptDraw' }, ctx).state;

    expect(engine.status(state)).toEqual({ phase: 'ended', winners: [], summary: 'Draw agreed' });
  });

  it('detects stalemate reached by a move', () => {
    let state = initFromFen(players, '7k/8/4Q1K1/8/8/8/8/8 w - - 0 1');
    expect(engine.status(state)).toEqual({ phase: 'active' });

    const result = doMove(state, 'white', 'e6', 'f7');
    state = result.state;

    expect(engine.status(state)).toEqual({
      phase: 'ended',
      winners: [],
      summary: 'Stalemate — a draw',
    });
  });

  it('detects threefold repetition', () => {
    let state = engine.init(players, ctx);
    const oscillation: Array<[string, string, string]> = [
      ['white', 'b1', 'c3'],
      ['black', 'b8', 'c6'],
      ['white', 'c3', 'b1'],
      ['black', 'c6', 'b8'],
      ['white', 'b1', 'c3'],
      ['black', 'b8', 'c6'],
      ['white', 'c3', 'b1'],
      ['black', 'c6', 'b8'],
    ];

    for (const [player, from, to] of oscillation) {
      state = doMove(state, player, from, to).state;
    }

    expect(engine.status(state)).toEqual({
      phase: 'ended',
      winners: [],
      summary: 'Threefold repetition — a draw',
    });
  });

  it('reports correct view fields for both players and spectators', () => {
    let state = engine.init(players, ctx);
    state = doMove(state, 'white', 'e2', 'e4').state;
    state = doMove(state, 'black', 'd7', 'd5').state;
    state = doMove(state, 'white', 'e4', 'd5').state; // capture

    const whiteView = engine.view(state, 'white');
    const blackView = engine.view(state, 'black');
    const spectatorView = engine.view(state, null);

    expect(whiteView.yourColor).toBe('w');
    expect(blackView.yourColor).toBe('b');
    expect(spectatorView.yourColor).toBeNull();

    expect(whiteView.fen).toBe(blackView.fen);
    expect(whiteView.fen).toBe(spectatorView.fen);
    expect(whiteView.history).toEqual(['e4', 'd5', 'exd5']);
    expect(whiteView.turn).toBe('b');
    expect(whiteView.inCheck).toBe(false);
    expect(whiteView.lastMove).toEqual({ from: 'e4', to: 'd5' });
    expect(whiteView.capturedPieces).toEqual({ w: ['p'], b: [] });
    expect(whiteView.drawOffer).toBeNull();
    expect(whiteView.result).toBeNull();

    // Must be JSON-serializable with no loss.
    expect(JSON.parse(JSON.stringify(whiteView))).toEqual(whiteView);
  });
});
