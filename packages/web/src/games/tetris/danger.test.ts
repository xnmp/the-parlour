import { describe, expect, it } from 'vitest';
import { DANGER_ROWS, isInDanger } from './danger';
import { HIDDEN_ROWS, VISIBLE_ROWS } from './render';

const WIDTH = 10;
const HEIGHT = HIDDEN_ROWS + VISIBLE_ROWS;

function emptyBoard(): string[] {
  return Array.from({ length: HEIGHT }, () => '.'.repeat(WIDTH));
}

/** A board with a single block at the given absolute row (0 = very top). */
function boardWithBlockAtRow(row: number): string[] {
  const rows = emptyBoard();
  rows[row] = 'X' + '.'.repeat(WIDTH - 1);
  return rows;
}

describe('isInDanger', () => {
  it('is false for an empty board', () => {
    expect(isInDanger(emptyBoard())).toBe(false);
  });

  it('is false for a low stack near the floor', () => {
    // Blocks only in the bottom couple of visible rows.
    const rows = emptyBoard();
    rows[HEIGHT - 1] = 'X'.repeat(WIDTH);
    rows[HEIGHT - 2] = 'X'.repeat(WIDTH);
    expect(isInDanger(rows)).toBe(false);
  });

  it('is true exactly at the threshold row', () => {
    // The last visible row still inside the danger zone.
    const thresholdRow = HIDDEN_ROWS + DANGER_ROWS - 1;
    expect(isInDanger(boardWithBlockAtRow(thresholdRow))).toBe(true);
  });

  it('is false just below the threshold (one row safer)', () => {
    const justSafeRow = HIDDEN_ROWS + DANGER_ROWS;
    expect(isInDanger(boardWithBlockAtRow(justSafeRow))).toBe(false);
  });

  it('is true well above the threshold, near the top of the visible well', () => {
    expect(isInDanger(boardWithBlockAtRow(HIDDEN_ROWS))).toBe(true);
  });

  it('ignores blocks confined to the hidden spawn buffer', () => {
    // Only rows before HIDDEN_ROWS are occupied — a piece merely spawning.
    const rows = emptyBoard();
    for (let y = 0; y < HIDDEN_ROWS; y++) rows[y] = 'X'.repeat(WIDTH);
    expect(isInDanger(rows)).toBe(false);
  });

  it('is true for a garbage-filled board', () => {
    const rows = Array.from({ length: HEIGHT }, () => 'G'.repeat(WIDTH));
    expect(isInDanger(rows)).toBe(true);
  });

  it('treats malformed/empty grids as safe', () => {
    expect(isInDanger([])).toBe(false);
    expect(isInDanger(null)).toBe(false);
    expect(isInDanger(undefined)).toBe(false);
  });

  it('only reads the board it is given — an opponent board does not leak in', () => {
    // isInDanger takes a single board; the caller is responsible for passing
    // `self.board` and never an opponent's. Verify a dangerous board and a
    // safe board are judged independently of one another.
    const dangerous = boardWithBlockAtRow(HIDDEN_ROWS);
    const safe = emptyBoard();
    expect(isInDanger(dangerous)).toBe(true);
    expect(isInDanger(safe)).toBe(false);
  });
});
