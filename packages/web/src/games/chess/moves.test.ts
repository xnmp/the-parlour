import { describe, expect, it } from 'vitest';
import {
  isCaptureMove,
  isLightSquare,
  isPromotionMove,
  kingSquare,
  legalTargets,
  readPosition,
  sanIsCapture,
  sanIsCheck,
  squareCoords,
} from './moves';

describe('chess UI move helpers', () => {
  it('lists legal targets for a piece, empty for an empty square or the wrong turn', () => {
    const position = readPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

    expect(legalTargets(position, 'e2').sort()).toEqual(['e3', 'e4']);
    expect(legalTargets(position, 'e4')).toEqual([]); // no piece there
    expect(legalTargets(position, 'e7')).toEqual([]); // black's piece, white to move
  });

  it('flags promotion-required moves and leaves ordinary moves alone', () => {
    const promoting = readPosition('8/P6k/8/8/8/8/7K/8 w - - 0 1');
    expect(isPromotionMove(promoting, 'a7', 'a8')).toBe(true);

    const ordinary = readPosition('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    expect(isPromotionMove(ordinary, 'e2', 'e4')).toBe(false);
  });

  it('detects captures, including en passant', () => {
    const capturing = readPosition('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    expect(isCaptureMove(capturing, 'e5', 'd6')).toBe(true);
    expect(isCaptureMove(capturing, 'e5', 'e6')).toBe(false);
  });

  it('reads capture/check markers straight off SAN', () => {
    expect(sanIsCapture('exd5')).toBe(true);
    expect(sanIsCapture('e4')).toBe(false);
    expect(sanIsCheck('Qh4#')).toBe(true);
    expect(sanIsCheck('Nf3+')).toBe(true);
    expect(sanIsCheck('Nf3')).toBe(false);
  });

  it('finds the king of a given color', () => {
    const position = readPosition('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    expect(kingSquare(position, 'w')).toBe('e1');
    expect(kingSquare(position, 'b')).toBe('e8');
  });

  it('maps squares to screen coordinates, flipping orientation for black', () => {
    expect(squareCoords('a8', false)).toEqual({ row: 0, col: 0 });
    expect(squareCoords('h1', false)).toEqual({ row: 7, col: 7 });
    expect(squareCoords('a8', true)).toEqual({ row: 7, col: 7 });
    expect(squareCoords('h1', true)).toEqual({ row: 0, col: 0 });
  });

  it('colors squares with the classic a1-is-dark parity, invariant under flip', () => {
    expect(isLightSquare(0, 0)).toBe(true); // a8, screen coords unflipped
    expect(isLightSquare(7, 0)).toBe(false); // a1
  });
});
