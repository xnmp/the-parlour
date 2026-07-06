/**
 * Pure playfield geometry + canvas drawing primitives. Geometry helpers are
 * DOM-free (unit-tested); the draw* helpers take a 2D context and paint into a
 * pre-scaled space where one board cell is `cell` CSS pixels.
 */

import type { ActivePieceView } from '@parlour/games/tetris/engine.js';
import type { Bevel, CellChar } from './colors';
import { GHOST, PIECE_COLORS, toCellChar } from './colors';

export const COLS = 10;
/** Rows 0–1 of the 22-row board are the hidden spawn buffer. */
export const HIDDEN_ROWS = 2;
export const VISIBLE_ROWS = 20;

export interface Cellxy {
  readonly x: number;
  readonly y: number;
}

/** Where the active piece would come to rest — its ghost-preview cells. */
export function ghostCells(
  cells: readonly (readonly [number, number])[],
  activeY: number,
  ghostY: number,
): Cellxy[] {
  const dy = ghostY - activeY;
  return cells.map(([x, y]) => ({ x, y: y + dy }));
}

/** Safe cell lookup from a compressed board; out-of-range/unknown → `null`. */
export function cellAt(board: readonly string[], x: number, y: number): CellChar | null {
  const row = board[y];
  if (row === undefined || x < 0 || x >= row.length) return null;
  return toCellChar(row.charAt(x));
}

/** Distinct columns a set of cells occupies (used for the hard-drop trail). */
export function columnsOf(cells: readonly (readonly [number, number])[]): number[] {
  return [...new Set(cells.map(([x]) => x))];
}

// ── Canvas drawing ─────────────────────────────────────────────────────────

/** One beveled block, inset by 1px so the well's grid shows between cells. */
function drawBlock(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  cell: number,
  bevel: Bevel,
  alpha = 1,
): void {
  const g = 1; // grid gap
  const s = cell - g;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = bevel.base;
  ctx.fillRect(px + g, py + g, s - g, s - g);
  // Top-left highlight.
  ctx.fillStyle = bevel.hi;
  ctx.fillRect(px + g, py + g, s - g, Math.max(1, cell * 0.14));
  ctx.fillRect(px + g, py + g, Math.max(1, cell * 0.14), s - g);
  // Bottom-right shadow.
  ctx.fillStyle = bevel.lo;
  ctx.fillRect(px + g, py + s - Math.max(1, cell * 0.14), s - g, Math.max(1, cell * 0.14));
  ctx.fillRect(px + s - Math.max(1, cell * 0.14), py + g, Math.max(1, cell * 0.14), s - g);
  ctx.globalAlpha = 1;
}

/** Paint the well background + a faint column/row grid. */
export function drawWell(ctx: CanvasRenderingContext2D, cell: number): void {
  const w = COLS * cell;
  const h = VISIBLE_ROWS * cell;
  ctx.clearRect(0, 0, w, h);
  // Deliberately dark: a deep, saturated grape well is the one surface that
  // stays night-toned on the light "confetti party" shell — it's what makes
  // the candy piece colors pop, not a leftover dark patch. Must match the
  // `.tetris__canvas` background in Tetris.css exactly (same comment there).
  ctx.fillStyle = '#2a1454';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(247, 238, 221, 0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let c = 1; c < COLS; c++) {
    ctx.moveTo(c * cell + 0.5, 0);
    ctx.lineTo(c * cell + 0.5, h);
  }
  for (let r = 1; r < VISIBLE_ROWS; r++) {
    ctx.moveTo(0, r * cell + 0.5);
    ctx.lineTo(w, r * cell + 0.5);
  }
  ctx.stroke();
}

/**
 * Draw the settled stack. When `frozen`, every filled cell renders in garbage
 * gray — the "you're out" board.
 */
export function drawStack(
  ctx: CanvasRenderingContext2D,
  board: readonly string[],
  cell: number,
  frozen = false,
): void {
  for (let vy = 0; vy < VISIBLE_ROWS; vy++) {
    const y = vy + HIDDEN_ROWS;
    for (let x = 0; x < COLS; x++) {
      const ch = cellAt(board, x, y);
      if (!ch) continue;
      const bevel = frozen ? PIECE_COLORS.G : PIECE_COLORS[ch];
      drawBlock(ctx, x * cell, vy * cell, cell, bevel, frozen ? 0.6 : 1);
    }
  }
}

/** Translucent outline for the hard-drop landing preview. */
export function drawGhost(ctx: CanvasRenderingContext2D, active: ActivePieceView, cell: number): void {
  const g = 1;
  for (const { x, y } of ghostCells(active.cells, active.y, active.ghostY)) {
    const vy = y - HIDDEN_ROWS;
    if (vy < 0) continue;
    ctx.fillStyle = GHOST.fill;
    ctx.fillRect(x * cell + g, vy * cell + g, cell - 2 * g, cell - 2 * g);
    ctx.strokeStyle = GHOST.stroke;
    ctx.lineWidth = 1;
    ctx.strokeRect(x * cell + g + 0.5, vy * cell + g + 0.5, cell - 2 * g - 1, cell - 2 * g - 1);
  }
}

/** The live falling piece. */
export function drawActive(ctx: CanvasRenderingContext2D, active: ActivePieceView, cell: number): void {
  const bevel = PIECE_COLORS[active.kind];
  for (const [x, y] of active.cells) {
    const vy = y - HIDDEN_ROWS;
    if (vy < 0) continue; // still in the hidden buffer
    drawBlock(ctx, x * cell, vy * cell, cell, bevel);
  }
}
