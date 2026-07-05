import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { View } from '@parlour/games/bughouse/engine.js';
import {
  boardTestId,
  findKingSquare,
  isDarkSquare,
  parseFenPlacement,
  pocketTestId,
  RESIGN_TEST_ID,
  RESULT_TEST_ID,
  squareTestId,
  squaresForOrientation,
  turnTestId,
} from './boardGeometry';
import { canDropAt } from './dropRules';
import { legalDestinations } from './legalMoves';
import {
  boardOrientation,
  matchupLine,
  resultCopy,
  seatColor,
  teamLabel,
  teamOf,
  turnCopy,
} from './viewHelpers';

// --- fixtures ----------------------------------------------------------------

const START = new Chess().fen();

/** A view matching the engine's seating: seat0/2 on Board 1, seat3/1 on Board 2. */
function makeView(over: Partial<View> = {}): View {
  const base: View = {
    boards: [
      {
        id: 1,
        fen: START,
        turn: 'w',
        check: false,
        frozen: false,
        lastMove: null,
        history: [],
        white: { seat: 0, name: 'Alice' },
        black: { seat: 2, name: 'Carol' },
      },
      {
        id: 2,
        fen: START,
        turn: 'w',
        check: false,
        frozen: false,
        lastMove: null,
        history: [],
        white: { seat: 3, name: 'Dave' },
        black: { seat: 1, name: 'Bob' },
      },
    ],
    pockets: [
      { seat: 0, name: 'Alice', pieces: [] },
      { seat: 1, name: 'Bob', pieces: [] },
      { seat: 2, name: 'Carol', pieces: [] },
      { seat: 3, name: 'Dave', pieces: [] },
    ],
    players: [
      { seat: 0, name: 'Alice', team: 'A' },
      { seat: 1, name: 'Bob', team: 'A' },
      { seat: 2, name: 'Carol', team: 'B' },
      { seat: 3, name: 'Dave', team: 'B' },
    ],
    yourSeat: null,
    yourBoard: null,
    yourColor: null,
    partnerName: null,
    result: null,
  };
  return { ...base, ...over };
}

// --- boardGeometry -------------------------------------------------------------

describe('isDarkSquare', () => {
  it('matches standard chess coloring (a1 dark, h1 light, e4 light, d4 dark)', () => {
    expect(isDarkSquare('a1')).toBe(true);
    expect(isDarkSquare('h1')).toBe(false);
    expect(isDarkSquare('e4')).toBe(false);
    expect(isDarkSquare('d4')).toBe(true);
  });
});

describe('squaresForOrientation', () => {
  it('lists rank 8 -> 1, files a -> h for White at the bottom', () => {
    const squares = squaresForOrientation('w');
    expect(squares).toHaveLength(64);
    expect(squares.slice(0, 8)).toEqual(['a8', 'b8', 'c8', 'd8', 'e8', 'f8', 'g8', 'h8']);
    expect(squares.slice(-8)).toEqual(['a1', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1']);
  });

  it('flips to rank 1 -> 8, files h -> a for Black at the bottom', () => {
    const squares = squaresForOrientation('b');
    expect(squares.slice(0, 8)).toEqual(['h1', 'g1', 'f1', 'e1', 'd1', 'c1', 'b1', 'a1']);
    expect(squares.slice(-8)).toEqual(['h8', 'g8', 'f8', 'e8', 'd8', 'c8', 'b8', 'a8']);
  });
});

describe('parseFenPlacement', () => {
  it('places every piece from the starting position', () => {
    const board = parseFenPlacement(START);
    expect(board.size).toBe(32);
    expect(board.get('e1')).toEqual({ type: 'k', color: 'w' });
    expect(board.get('e8')).toEqual({ type: 'k', color: 'b' });
    expect(board.get('a1')).toEqual({ type: 'r', color: 'w' });
    expect(board.get('e4')).toBeUndefined();
  });

  it('reads a sparse mid-game FEN correctly', () => {
    const board = parseFenPlacement('4k3/8/8/8/4Q3/8/8/4K3 w - - 0 1');
    expect(board.size).toBe(3);
    expect(board.get('e4')).toEqual({ type: 'q', color: 'w' });
    expect(board.get('e8')).toEqual({ type: 'k', color: 'b' });
  });
});

describe('findKingSquare', () => {
  it('finds each color king', () => {
    expect(findKingSquare(START, 'w')).toBe('e1');
    expect(findKingSquare(START, 'b')).toBe('e8');
  });

  it('finds a king that has moved (castled)', () => {
    const fen = 'r4rk1/8/8/8/8/8/8/R4RK1 w - - 0 1';
    expect(findKingSquare(fen, 'w')).toBe('g1');
    expect(findKingSquare(fen, 'b')).toBe('g8');
  });
});

describe('data-testid builders', () => {
  it('produce the exact ids the design spec calls for', () => {
    expect(boardTestId(0)).toBe('bughouse-board-0');
    expect(boardTestId(1)).toBe('bughouse-board-1');
    expect(squareTestId(0, 'e4')).toBe('bughouse-0-square-e4');
    expect(squareTestId(1, 'a1')).toBe('bughouse-1-square-a1');
    expect(pocketTestId(0, 'p')).toBe('bughouse-pocket-0-p');
    expect(pocketTestId(3, 'q')).toBe('bughouse-pocket-3-q');
    expect(turnTestId(0)).toBe('bughouse-turn-0');
    expect(turnTestId(1)).toBe('bughouse-turn-1');
    expect(RESIGN_TEST_ID).toBe('bughouse-resign');
    expect(RESULT_TEST_ID).toBe('bughouse-result');
  });
});

// --- dropRules -----------------------------------------------------------------

describe('canDropAt', () => {
  it('rejects an occupied square', () => {
    expect(canDropAt(START, 'n', 'e2')).toBe(false);
  });

  it('allows an empty square', () => {
    expect(canDropAt(START, 'n', 'e4')).toBe(true);
  });

  it('rejects a pawn on the first or last rank', () => {
    expect(canDropAt(START, 'p', 'e1')).toBe(false); // occupied too, but rank check should also fail
    expect(canDropAt('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'p', 'a8')).toBe(false);
    expect(canDropAt('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'p', 'h1')).toBe(false);
  });

  it('allows a pawn on a middle rank', () => {
    expect(canDropAt('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'p', 'a4')).toBe(true);
  });

  it('allows a non-pawn on the back rank as long as the square is empty', () => {
    expect(canDropAt('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'n', 'a1')).toBe(true);
  });
});

// --- legalMoves ------------------------------------------------------------------

describe('legalDestinations', () => {
  it('lists a knight’s opening moves', () => {
    const dests = legalDestinations(START, 'b1').map((d) => d.to).sort();
    expect(dests).toEqual(['a3', 'c3']);
  });

  it('flags promotion destinations', () => {
    const fen = '8/P7/8/8/8/8/8/k1K5 w - - 0 1';
    const dests = legalDestinations(fen, 'a7');
    expect(dests).toEqual([{ to: 'a8', promotion: true }]);
  });

  it('does not flag ordinary destinations as promotions', () => {
    const dests = legalDestinations(START, 'e2');
    expect(dests.sort((a, b) => a.to.localeCompare(b.to))).toEqual([
      { to: 'e3', promotion: false },
      { to: 'e4', promotion: false },
    ]);
  });

  it('returns no destinations for an empty square', () => {
    expect(legalDestinations(START, 'e4')).toEqual([]);
  });

  it('returns no destinations for a garbled FEN instead of throwing', () => {
    expect(legalDestinations('not a fen', 'e4')).toEqual([]);
  });
});

// --- viewHelpers -----------------------------------------------------------------

describe('seatColor', () => {
  it('resolves each seat to the colour they play, per the bughouse seating chart', () => {
    const v = makeView();
    expect(seatColor(v, 0)).toBe('w'); // Board 1 white
    expect(seatColor(v, 2)).toBe('b'); // Board 1 black
    expect(seatColor(v, 3)).toBe('w'); // Board 2 white
    expect(seatColor(v, 1)).toBe('b'); // Board 2 black
  });
});

describe('boardOrientation', () => {
  it('puts you at the bottom of your own board', () => {
    const v = makeView({ yourSeat: 1, yourBoard: 2, yourColor: 'b', partnerName: 'Alice' });
    expect(boardOrientation(1, v)).toBe('b'); // your board (index 1 = Board 2), your colour
  });

  it('puts your partner at the bottom of their board (their own colour, opposite yours)', () => {
    const v = makeView({ yourSeat: 1, yourBoard: 2, yourColor: 'b', partnerName: 'Alice' });
    expect(boardOrientation(0, v)).toBe('w'); // partner's board (Board 1), partner plays white
  });

  it('defaults to White-at-bottom on both boards for a spectator', () => {
    const v = makeView();
    expect(boardOrientation(0, v)).toBe('w');
    expect(boardOrientation(1, v)).toBe('w');
  });
});

describe('teamOf / teamLabel', () => {
  it('finds a seat’s team and lists teammates by name', () => {
    const v = makeView();
    expect(teamOf(v, 0)).toBe('A');
    expect(teamOf(v, 2)).toBe('B');
    expect(teamLabel(v, 'A')).toBe('Alice & Bob');
    expect(teamLabel(v, 'B')).toBe('Carol & Dave');
  });
});

describe('matchupLine', () => {
  it('reads "You & partner vs opponents" for a seated player', () => {
    const v = makeView({ yourSeat: 0, yourBoard: 1, yourColor: 'w', partnerName: 'Bob' });
    expect(matchupLine(v)).toBe('You & Bob vs Carol & Dave');
  });

  it('reads as a plain team matchup for spectators', () => {
    expect(matchupLine(makeView())).toBe('Alice & Bob vs Carol & Dave');
  });
});

describe('turnCopy', () => {
  const board = makeView().boards[0];

  it('says "Your move." on your own board when it is your turn', () => {
    expect(turnCopy(board, true, 'w')).toBe('Your move.');
  });

  it('names who it is waiting on, on your own board', () => {
    expect(turnCopy(board, true, 'b')).toBe('Waiting on Alice…');
  });

  it('names whoever is to move on the partner board', () => {
    expect(turnCopy(board, false, 'b')).toBe('Alice to move.');
  });

  it('reports a frozen board regardless of whose turn it is', () => {
    expect(turnCopy({ ...board, frozen: true }, true, 'w')).toBe('Frozen — no moves left on this board.');
  });
});

describe('resultCopy', () => {
  it('is null while the match is running', () => {
    expect(resultCopy(makeView())).toBeNull();
  });

  it('names the winning team on checkmate', () => {
    const v = makeView({ result: { kind: 'checkmate', board: 1, winningTeam: 'A', losingSeat: 2 } });
    const copy = resultCopy(v);
    expect(copy?.headline).toBe('Alice & Bob win!');
    expect(copy?.detail).toContain('Board 1');
    expect(copy?.detail).toContain('Carol & Dave');
  });

  it('names the winning team on resignation', () => {
    const v = makeView({ result: { kind: 'resign', winningTeam: 'B', bySeat: 0 } });
    const copy = resultCopy(v);
    expect(copy?.headline).toBe('Carol & Dave win!');
    expect(copy?.detail).toBe('Alice & Bob resigned.');
  });

  it('reports a draw without naming a winner', () => {
    const v = makeView({ result: { kind: 'draw', reason: 'both-boards-frozen' } });
    expect(resultCopy(v)).toEqual({
      headline: 'A draw, oddly enough.',
      detail: 'Both boards ground to a stalemate.',
    });
  });
});
