import { isFill, type Stroke } from '../lib/strokes';

export const LOGICAL_W = 960;
export const LOGICAL_H = 540;
/** The canvas paper — also the eraser color and the flood-fill base. */
export const PAPER = '#efe6d2';

export interface Prepared {
  ctx: CanvasRenderingContext2D;
  dpr: number;
}

/** Size the backing store for crisp lines on HiDPI. Returns ctx + device ratio. */
export function prepareCanvas(canvas: HTMLCanvasElement): Prepared | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const dpr = Math.min(typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1, 2);
  const wantW = Math.round(LOGICAL_W * dpr);
  const wantH = Math.round(LOGICAL_H * dpr);
  if (canvas.width !== wantW || canvas.height !== wantH) {
    canvas.width = wantW;
    canvas.height = wantH;
  }
  return { ctx, dpr };
}

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0]! + h[0]! + h[1]! + h[1]! + h[2]! + h[2]!;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function paintStroke(ctx: CanvasRenderingContext2D, s: Stroke): void {
  if (s.points.length === 0) return;
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const first = s.points[0]!;
  if (s.points.length === 1) {
    ctx.beginPath();
    ctx.arc(first[0], first[1], Math.max(s.size / 2, 0.5), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < s.points.length; i++) {
    const p = s.points[i]!;
    ctx.lineTo(p[0], p[1]);
  }
  ctx.stroke();
}

/** Scanline flood fill at a logical point, tolerant of antialiasing. */
function floodFill(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  xLogical: number,
  yLogical: number,
  hex: string,
  dpr: number,
  tol = 24,
): void {
  const w = canvas.width;
  const h = canvas.height;
  if (w === 0 || h === 0) return;
  const sx = Math.min(Math.max(Math.round(xLogical * dpr), 0), w - 1);
  const sy = Math.min(Math.max(Math.round(yLogical * dpr), 0), h - 1);

  let img: ImageData;
  try {
    img = ctx.getImageData(0, 0, w, h);
  } catch {
    return; // tainted canvas — shouldn't happen (same-origin only)
  }
  const data = img.data;
  const start = (sy * w + sx) * 4;
  const tr = data[start]!;
  const tg = data[start + 1]!;
  const tb = data[start + 2]!;
  const ta = data[start + 3]!;
  const [fr, fg, fb] = hexToRgb(hex);
  // No work if the seed already matches the fill color.
  if (Math.abs(tr - fr) <= tol && Math.abs(tg - fg) <= tol && Math.abs(tb - fb) <= tol && ta === 255) {
    return;
  }

  const match = (i: number): boolean =>
    Math.abs(data[i]! - tr) <= tol &&
    Math.abs(data[i + 1]! - tg) <= tol &&
    Math.abs(data[i + 2]! - tb) <= tol &&
    Math.abs(data[i + 3]! - ta) <= tol;

  const stack: number[] = [sx, sy];
  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    if (!match((y * w + x) * 4)) continue;
    let xl = x;
    while (xl >= 0 && match((y * w + xl) * 4)) xl--;
    xl++;
    let xr = x;
    while (xr < w && match((y * w + xr) * 4)) xr++;
    xr--;
    for (let cx = xl; cx <= xr; cx++) {
      const j = (y * w + cx) * 4;
      data[j] = fr;
      data[j + 1] = fg;
      data[j + 2] = fb;
      data[j + 3] = 255;
      if (y > 0 && match(((y - 1) * w + cx) * 4)) stack.push(cx, y - 1);
      if (y < h - 1 && match(((y + 1) * w + cx) * 4)) stack.push(cx, y + 1);
    }
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Replay a resolved op sequence onto the canvas: paper base, then each stroke
 * or fill in order. `ops` must already have undo/clear folded out
 * (see resolveStrokes).
 */
export function renderOps(
  canvas: HTMLCanvasElement,
  { ctx, dpr }: Prepared,
  ops: readonly Stroke[],
): void {
  // Opaque paper base, painted in device space so flood fill has real pixels.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Strokes are authored in logical coords.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const op of ops) {
    if (isFill(op)) {
      const pt = op.points[0];
      if (pt) floodFill(canvas, ctx, pt[0], pt[1], op.color, dpr);
    } else {
      paintStroke(ctx, op);
    }
  }
}
