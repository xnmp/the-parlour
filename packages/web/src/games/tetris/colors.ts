/**
 * Tetromino palette — a muted, warm set derived from the parlour's speakeasy
 * tones rather than arcade neon, so seven distinct pieces still read as one
 * cohesive board. Each entry carries the flat `base` plus a `hi`/`lo` pair used
 * to bevel a block (1px top-left highlight, bottom-right shadow) for depth.
 *
 * This is the single source of truth for piece colour: the canvas boards and the
 * CSS-grid hold/next previews both read it, so nothing drifts.
 */

import type { PieceKind } from '@parlour/games/tetris/pieces.js';

/** A rendered cell: a locked/active tetromino, or `'G'` garbage. */
export type CellChar = PieceKind | 'G';

export interface Bevel {
  readonly base: string;
  readonly hi: string;
  readonly lo: string;
}

export const PIECE_COLORS: Readonly<Record<CellChar, Bevel>> = {
  I: { base: '#3e8f83', hi: '#5fb3a6', lo: '#2c675e' },
  J: { base: '#4a6d9c', hi: '#6d90c0', lo: '#334d70' },
  L: { base: '#cf7d3a', hi: '#e69f5f', lo: '#9d5a24' },
  O: { base: '#d9a441', hi: '#efc069', lo: '#a9781f' },
  S: { base: '#6f9e5a', hi: '#8fbd79', lo: '#4f7340' },
  T: { base: '#9a6ca0', hi: '#b98cbb', lo: '#6f4d74' },
  Z: { base: '#e2634f', hi: '#ef8b78', lo: '#b0442f' },
  G: { base: '#5c554a', hi: '#6f675a', lo: '#413c34' },
};

/** Translucent ghost-piece look — paper-tinted, never a full block. */
export const GHOST = {
  stroke: 'rgba(242, 232, 213, 0.5)',
  fill: 'rgba(242, 232, 213, 0.07)',
} as const;

/** Map a compressed-board character to a cell kind; `.`/unknown → empty. */
export function toCellChar(ch: string): CellChar | null {
  return Object.prototype.hasOwnProperty.call(PIECE_COLORS, ch) ? (ch as CellChar) : null;
}
