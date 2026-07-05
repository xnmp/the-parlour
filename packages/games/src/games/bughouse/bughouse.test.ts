import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { createRng } from '@parlour/shared';
import type { EngineCtx, GamePlayer } from '@parlour/shared';
import { engine } from './engine.js';
import type { Action, BoardState, State } from './engine.js';
import { applyDrop, applyMove } from './rules.js';

// --- Fixtures ----------------------------------------------------------------

const CTX: EngineCtx = { now: 0, rng: createRng(1) };

// seat 0 Alice (Team A, Board 1 White), seat 1 Bob (Team A, Board 2 Black),
// seat 2 Carol (Team B, Board 1 Black), seat 3 Dave (Team B, Board 2 White).
const PLAYERS: GamePlayer[] = [
  { id: 'p0', name: 'Alice', seat: 0 },
  { id: 'p1', name: 'Bob', seat: 1 },
  { id: 'p2', name: 'Carol', seat: 2 },
  { id: 'p3', name: 'Dave', seat: 3 },
];

const init = (): State => engine.init(PLAYERS, CTX);

/** Thread a sequence of [playerId, action] through the engine. */
function play(state: State, steps: Array<[string, Action]>): State {
  return steps.reduce((s, [id, action]) => engine.applyAction(s, id, action, CTX).state, state);
}

/** Build a state with crafted board FENs and/or pockets. */
function craft(over: {
  fen0?: string;
  fen1?: string;
  pockets?: [string[], string[], string[], string[]];
}): State {
  const base = init();
  const b0: BoardState = { ...base.boards[0], fen: over.fen0 ?? base.boards[0].fen };
  const b1: BoardState = { ...base.boards[1], fen: over.fen1 ?? base.boards[1].fen };
  return {
    ...base,
    boards: [b0, b1],
    pockets: (over.pockets ?? [[], [], [], []]) as State['pockets'],
  };
}

const mv = (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n'): Action =>
  promotion ? { type: 'move', from, to, promotion } : { type: 'move', from, to };

// --- init / seating / view ---------------------------------------------------

describe('init and seating', () => {
  it('starts both boards from the standard position with empty pockets', () => {
    const s = init();
    const start = new Chess().fen();
    expect(s.boards[0].fen).toBe(start);
    expect(s.boards[1].fen).toBe(start);
    expect(s.pockets).toEqual([[], [], [], []]);
    expect(s.result).toBeNull();
    expect(engine.status(s)).toEqual({ phase: 'active' });
  });

  it('maps seats to the right board, colour and partner in the view', () => {
    const s = init();
    const you = (id: string | null) => engine.view(s, id);

    expect(you('p0')).toMatchObject({ yourSeat: 0, yourBoard: 1, yourColor: 'w', partnerName: 'Bob' });
    expect(you('p1')).toMatchObject({ yourSeat: 1, yourBoard: 2, yourColor: 'b', partnerName: 'Alice' });
    expect(you('p2')).toMatchObject({ yourSeat: 2, yourBoard: 1, yourColor: 'b', partnerName: 'Dave' });
    expect(you('p3')).toMatchObject({ yourSeat: 3, yourBoard: 2, yourColor: 'w', partnerName: 'Carol' });

    // Spectator sees the boards but no "you" pointers.
    const spec = you(null);
    expect(spec).toMatchObject({ yourSeat: null, yourBoard: null, yourColor: null, partnerName: null });
    expect(spec.boards[0]).toMatchObject({ id: 1, white: { seat: 0, name: 'Alice' }, black: { seat: 2, name: 'Carol' } });
    expect(spec.boards[1]).toMatchObject({ id: 2, white: { seat: 3, name: 'Dave' }, black: { seat: 1, name: 'Bob' } });
    // No hidden information: every pocket is visible.
    expect(spec.pockets.map((p) => p.seat)).toEqual([0, 1, 2, 3]);
  });
});

// --- Simultaneous play -------------------------------------------------------

describe('simultaneous play', () => {
  it('lets each board move independently with no shared turn', () => {
    const s = play(init(), [
      ['p0', mv('e2', 'e4')], // White on Board 1
      ['p3', mv('e2', 'e4')], // White on Board 2 — no need to wait on Board 1
    ]);
    expect(s.boards[0].history).toEqual(['e4']);
    expect(s.boards[1].history).toEqual(['e4']);
    expect(s.boards[0].lastMove).toEqual({ from: 'e2', to: 'e4' });
  });

  it('rejects a move made out of turn', () => {
    // On Board 1 it is White's (seat 0) move first; Black (seat 2) may not go.
    expect(() => engine.applyAction(init(), 'p2', mv('e7', 'e5'), CTX)).toThrow(/not your turn/);
  });
});

// --- Capture routing ---------------------------------------------------------

describe('capture routing to the partner pocket', () => {
  it('routes each capture to the capturing player’s partner, not anyone else', () => {
    // 1.e4 d5 2.exd5 (seat 0 captures) Qxd5 (seat 2 captures), all on Board 1.
    let result = engine.applyAction(init(), 'p0', mv('e2', 'e4'), CTX);
    result = engine.applyAction(result.state, 'p2', mv('d7', 'd5'), CTX);

    const capA = engine.applyAction(result.state, 'p0', mv('e4', 'd5'), CTX);
    // seat 0's partner is seat 1 — the pawn lands there, nowhere else.
    expect(capA.state.pockets).toEqual([[], ['p'], [], []]);
    expect(capA.events).toEqual([
      { type: 'moved', board: 1, san: 'exd5', by: 'p0' },
      { type: 'pocket', player: 'p1', piece: 'p' },
    ]);

    const capB = engine.applyAction(capA.state, 'p2', mv('d8', 'd5'), CTX);
    // seat 2's partner is seat 3; seat 1's earlier pawn is untouched.
    expect(capB.state.pockets).toEqual([[], ['p'], [], ['p']]);
    expect(capB.events).toContainEqual({ type: 'pocket', player: 'p3', piece: 'p' });
  });
});

// --- Promoted pieces demote to pawns -----------------------------------------

describe('promoted pieces demote when captured', () => {
  const prePromo = '8/P7/8/7k/4K3/8/8/r7 w - - 0 1';

  it('tracks and demotes at the rules layer', () => {
    const promo = applyMove(prePromo, 'w', 'a7', 'a8', 'q', []);
    expect(promo.san).toBe('a8=Q');
    expect(promo.promoted).toEqual(['a8']);

    const capture = applyMove(promo.fen, 'b', 'a1', 'a8', undefined, promo.promoted);
    // The captured queen was a promoted pawn, so it pockets as a pawn.
    expect(capture.captured).toBe('p');
    expect(capture.promoted).toEqual([]);
  });

  it('demotes through the engine and routes to the right partner', () => {
    const s0 = craft({ fen0: prePromo });
    const promoted = engine.applyAction(s0, 'p0', mv('a7', 'a8', 'q'), CTX).state;
    expect(promoted.boards[0].promoted).toEqual(['a8']);

    const captured = engine.applyAction(promoted, 'p2', mv('a1', 'a8'), CTX).state;
    // seat 2's partner is seat 3, and the promoted queen arrives demoted.
    expect(captured.pockets[3]).toEqual(['p']);
    expect(captured.boards[0].promoted).toEqual([]);
  });
});

// --- Drop legality -----------------------------------------------------------

describe('drop legality', () => {
  it('only allows drops onto empty squares', () => {
    const s = craft({ fen0: new Chess().fen(), pockets: [['n'], [], [], []] });
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'n', square: 'e2' }, CTX)).toThrow(/occupied/);
    const ok = engine.applyAction(s, 'p0', { type: 'drop', piece: 'n', square: 'e4' }, CTX).state;
    expect(new Chess(ok.boards[0].fen).get('e4')).toEqual({ type: 'n', color: 'w' });
  });

  it('forbids pawns on the first or last rank', () => {
    const s = craft({ fen0: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', pockets: [['p'], [], [], []] });
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'p', square: 'a8' }, CTX)).toThrow(/first or last rank/);
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'p', square: 'h1' }, CTX)).toThrow(/first or last rank/);
    // A pawn on a middle rank is fine.
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'p', square: 'a4' }, CTX)).not.toThrow();
  });

  it('forbids a drop that leaves your own king in check', () => {
    // White king e1 is checked by the rook on e8; only a block is legal.
    const s = craft({ fen0: '4r1k1/8/8/8/8/8/8/4K3 w - - 0 1', pockets: [['n'], [], [], []] });
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'n', square: 'a4' }, CTX)).toThrow(/king in check/);
    // Interposing on e4 resolves the check.
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'n', square: 'e4' }, CTX)).not.toThrow();
  });

  it('only allows dropping a piece you actually hold, and removes it once dropped', () => {
    const s = craft({ fen0: new Chess().fen(), pockets: [['n', 'n'], [], [], []] });
    expect(() => engine.applyAction(s, 'p0', { type: 'drop', piece: 'q', square: 'e4' }, CTX)).toThrow(/not in your pocket/);
    const after = engine.applyAction(s, 'p0', { type: 'drop', piece: 'n', square: 'e4' }, CTX).state;
    expect(after.pockets[0]).toEqual(['n']); // one of the two knights was consumed
  });
});

// --- Drop FEN fix-up (the load-bearing test) ---------------------------------

describe('drop FEN fix-up', () => {
  it('matches a hand-built FEN: toggles turn, clears e.p., resets halfmove, bumps fullmove for Black', () => {
    // Black to move; White just pushed e2-e4 (e.p. square e3 is real because the
    // Black d4 pawn could capture it), halfmove clock deliberately non-zero.
    const source = 'rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 3 1';
    const out = applyDrop(source, 'b', 'b', 'c6'); // drop a bishop on c6

    const hand = 'rnbqkbnr/ppp1pppp/2b5/8/3pP3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(out.fen).toBe(hand);

    // Move generation after the drop matches the equivalent hand-built position.
    const gen = (fen: string) => new Chess(fen).moves().sort();
    expect(gen(out.fen)).toEqual(gen(hand));
  });

  it('leaves the fullmove number alone for a White drop', () => {
    const out = applyDrop(new Chess().fen(), 'w', 'n', 'e5');
    expect(out.fen).toBe('rnbqkbnr/pppppppp/8/4N3/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1');
    expect(out.notation).toBe('N@e5');
  });
});

// --- Drops can give check and mate -------------------------------------------

describe('drops that deliver mate', () => {
  it('are legal and end the match for the dropping team', () => {
    // White to move, lone kings; Q@h7 is supported by the White king on g6.
    const s = craft({ fen0: '7k/8/6K1/8/8/8/8/8 w - - 0 1', pockets: [['q'], [], [], []] });
    const res = engine.applyAction(s, 'p0', { type: 'drop', piece: 'q', square: 'h7' }, CTX);

    expect(res.state.result).toEqual({ kind: 'checkmate', board: 1, winningTeam: 'A', losingSeat: 2 });
    expect(engine.status(res.state)).toEqual({
      phase: 'ended',
      winners: ['p0', 'p1'],
      summary: 'Team A wins by checkmate on board 1.',
    });
    // The mated board reports check in the view.
    expect(engine.view(res.state, null).boards[0].check).toBe(true);
  });
});

// --- Whole-match end on either board -----------------------------------------

describe('checkmate ends the whole match with the right team', () => {
  const foolsMate = (whiteId: string, blackId: string): Array<[string, Action]> => [
    [whiteId, mv('f2', 'f3')],
    [blackId, mv('e7', 'e5')],
    [whiteId, mv('g2', 'g4')],
    [blackId, mv('d8', 'h4')], // Qh4#
  ];

  it('mate on Board 2 ends the match; the mating team wins', () => {
    // Board 2: White = seat 3 (Dave, Team B), Black = seat 1 (Bob, Team A).
    // Bob mates Dave, so Team A wins on Board 2.
    const s = play(init(), foolsMate('p3', 'p1'));
    expect(s.result).toEqual({ kind: 'checkmate', board: 2, winningTeam: 'A', losingSeat: 3 });
    expect(engine.status(s)).toMatchObject({ phase: 'ended', winners: ['p0', 'p1'] });
    // Board 1 is untouched — the whole match still stops.
    expect(s.boards[0].history).toEqual([]);
  });

  it('mate on Board 1 ends the match with the other team winning', () => {
    // Board 1: White = seat 0 (Alice, Team A), Black = seat 2 (Carol, Team B).
    // Carol mates Alice, so Team B wins on Board 1.
    const s = play(init(), foolsMate('p0', 'p2'));
    expect(s.result).toEqual({ kind: 'checkmate', board: 1, winningTeam: 'B', losingSeat: 0 });
    expect(engine.status(s)).toMatchObject({ phase: 'ended', winners: ['p2', 'p3'] });
  });
});

// --- Resignation -------------------------------------------------------------

describe('resignation', () => {
  it('makes the resigning player’s team lose', () => {
    const a = engine.applyAction(init(), 'p0', { type: 'resign' }, CTX).state; // Team A resigns
    expect(a.result).toMatchObject({ kind: 'resign', winningTeam: 'B', bySeat: 0 });
    expect(engine.status(a)).toMatchObject({ phase: 'ended', winners: ['p2', 'p3'] });

    const b = engine.applyAction(init(), 'p3', { type: 'resign' }, CTX).state; // Team B resigns
    expect(b.result).toMatchObject({ kind: 'resign', winningTeam: 'A' });
    expect(engine.status(b)).toMatchObject({ winners: ['p0', 'p1'] });
  });
});

// --- Stalemate freeze --------------------------------------------------------

describe('stalemate freezes a board', () => {
  const staleIn1 = '7k/8/6K1/5Q2/8/8/8/8 w - - 0 1'; // White plays Qf7 -> stalemate

  it('freezes just the one board and keeps the match running', () => {
    const s = engine.applyAction(craft({ fen0: staleIn1 }), 'p0', mv('f5', 'f7'), CTX).state;
    expect(s.boards[0].frozen).toBe(true);
    expect(s.result).toBeNull(); // Board 2 still live
    // A frozen board rejects further actions.
    expect(() => engine.applyAction(s, 'p2', mv('h8', 'h7'), CTX)).toThrow(/frozen/);
  });

  it('draws the match once both boards are frozen', () => {
    const s0 = craft({ fen0: staleIn1, fen1: staleIn1 });
    const s1 = engine.applyAction(s0, 'p0', mv('f5', 'f7'), CTX).state; // freeze Board 1
    const s2 = engine.applyAction(s1, 'p3', mv('f5', 'f7'), CTX).state; // freeze Board 2
    expect(s2.result).toEqual({ kind: 'draw', reason: 'both-boards-frozen' });
    expect(engine.status(s2)).toEqual({
      phase: 'ended',
      winners: [],
      summary: 'Draw — both boards stalemated.',
    });
  });
});

// --- Guard rails -------------------------------------------------------------

describe('rejections', () => {
  it('rejects a non-player and rejects any action after the match ends', () => {
    expect(() => engine.applyAction(init(), 'ghost', mv('e2', 'e4'), CTX)).toThrow(/not seated/);
    const ended = engine.applyAction(init(), 'p0', { type: 'resign' }, CTX).state;
    expect(() => engine.applyAction(ended, 'p1', mv('e2', 'e4'), CTX)).toThrow(/match is over/);
  });

  it('rejects malformed moves and illegal moves', () => {
    expect(() => engine.applyAction(init(), 'p0', { type: 'move', from: 'e2' } as unknown as Action, CTX)).toThrow();
    expect(() => engine.applyAction(init(), 'p0', mv('e2', 'e5'), CTX)).toThrow(/illegal move/);
  });
});

// --- Purity ------------------------------------------------------------------

describe('purity and immutability', () => {
  it('does not mutate the input state', () => {
    const s = init();
    const snapshot = JSON.parse(JSON.stringify(s));
    engine.applyAction(s, 'p0', mv('e2', 'e4'), CTX);
    expect(s).toEqual(snapshot);
  });

  it('produces identical results from the same inputs (no hidden nondeterminism)', () => {
    const a = engine.applyAction(init(), 'p0', mv('e2', 'e4'), CTX).state;
    const b = engine.applyAction(init(), 'p0', mv('e2', 'e4'), CTX).state;
    expect(a).toEqual(b);
  });
});
