import { describe, expect, it } from 'vitest';
import { BOARD_SIZE, FRAMES, SEATS, isPlayable } from '@parlour/games/chess4/board.js';
import { toGame, toScreen } from './orient';

describe('toScreen / toGame', () => {
  it('is the identity flip for seat 0 (Red, the spectator default)', () => {
    expect(toScreen({ x: 5, y: 2 }, 0)).toEqual({ x: 5, y: 11 });
    expect(toScreen({ x: 0, y: 0 }, 0)).toEqual({ x: 0, y: 13 });
    expect(toScreen({ x: 13, y: 13 }, 0)).toEqual({ x: 13, y: 0 });
  });

  it('is a true inverse of toGame for every playable square and every seat', () => {
    for (let seat = 0; seat < 4; seat++) {
      for (let y = 0; y < BOARD_SIZE; y++) {
        for (let x = 0; x < BOARD_SIZE; x++) {
          if (!isPlayable(x, y)) continue;
          const screen = toScreen({ x, y }, seat);
          expect(toGame(screen, seat)).toEqual({ x, y });
        }
      }
    }
  });

  it('anchors every seat’s own king at the same screen square (bottom-center, home)', () => {
    const homeScreen = toScreen(FRAMES.red.kingSq, 0);
    SEATS.forEach((color, seat) => {
      expect(toScreen(FRAMES[color].kingSq, seat)).toEqual(homeScreen);
    });
  });

  it('always renders the viewing seat’s back rank at the bottom row', () => {
    SEATS.forEach((color, seat) => {
      const screen = toScreen(FRAMES[color].backStart, seat);
      expect(screen.y).toBe(BOARD_SIZE - 1);
    });
  });

  it('wraps out-of-range seat numbers the same as their mod-4 equivalent', () => {
    const coord = { x: 4, y: 9 };
    expect(toScreen(coord, 5)).toEqual(toScreen(coord, 1));
    expect(toScreen(coord, -3)).toEqual(toScreen(coord, 1));
  });
});
