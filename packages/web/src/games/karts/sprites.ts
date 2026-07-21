/**
 * Billboard sprite atlas, drawn once at boot with canvas paths (no asset
 * files, same as the rest of the parlour). Karts are painted top-down per
 * livery, then pre-rotated through 16 view angles and vertically squashed —
 * the classic pseudo-3D billboard trick.
 */

export const KART_COLORS: readonly { body: string; trim: string; name: string }[] = [
  { body: '#ff4f6d', trim: '#ffd9e0', name: 'Coral' },
  { body: '#4b7bec', trim: '#d7e3ff', name: 'Cobalt' },
  { body: '#14b58f', trim: '#c9f2e6', name: 'Teal' },
  { body: '#ffcf33', trim: '#6e5a10', name: 'Lemon' },
  { body: '#9b5de5', trim: '#e8d9ff', name: 'Grape' },
  { body: '#ff922b', trim: '#ffe3c4', name: 'Tangerine' },
  { body: '#7bd88a', trim: '#1e5a2a', name: 'Clover' },
  { body: '#f4efe4', trim: '#33263f', name: 'Ivory' },
];

export const KART_ANGLES = 16;
const CELL = 64;
const COLS = 16;

export interface AtlasSprite {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  /** kart[seatColor][angleIndex] */
  kart: AtlasSprite[][];
  itemBox: AtlasSprite[]; // hue-cycled frames
  glow: AtlasSprite[]; // star aura frames
  shellGreen: AtlasSprite;
  shellRed: AtlasSprite;
  banana: AtlasSprite;
  spark: AtlasSprite[]; // blue / orange / white
  flame: AtlasSprite[];
  decor: Record<string, AtlasSprite>; // per-theme roadside prop
}

let cellCursor = 0;
function nextCell(ctx: CanvasRenderingContext2D, draw: (c: CanvasRenderingContext2D) => void): AtlasSprite {
  const x = (cellCursor % COLS) * CELL;
  const y = Math.floor(cellCursor / COLS) * CELL;
  cellCursor++;
  ctx.save();
  ctx.translate(x + CELL / 2, y + CELL / 2);
  draw(ctx);
  ctx.restore();
  return { x, y, w: CELL, h: CELL };
}

/** Top-down kart, nose up, in a ~44px box centred on origin. */
function paintKartTopDown(ctx: CanvasRenderingContext2D, body: string, trim: string): void {
  // Wheels.
  ctx.fillStyle = '#26222c';
  for (const [wx, wy] of [
    [-16, -12],
    [16, -12],
    [-17, 12],
    [17, 12],
  ] as const) {
    ctx.beginPath();
    ctx.roundRect(wx - 5, wy - 8, 10, 16, 4);
    ctx.fill();
  }
  // Chassis.
  ctx.fillStyle = body;
  ctx.strokeStyle = 'rgba(30, 24, 40, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.bezierCurveTo(11, -22, 13, -12, 13, -2);
  ctx.bezierCurveTo(13, 12, 10, 19, 0, 19);
  ctx.bezierCurveTo(-10, 19, -13, 12, -13, -2);
  ctx.bezierCurveTo(-13, -12, -11, -22, 0, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Nose stripe + rear bumper.
  ctx.fillStyle = trim;
  ctx.beginPath();
  ctx.roundRect(-3, -21, 6, 12, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(30, 24, 40, 0.6)';
  ctx.beginPath();
  ctx.roundRect(-10, 15, 20, 5, 2.5);
  ctx.fill();
  // Driver helmet (sits slightly rear of centre).
  ctx.fillStyle = '#fdf7ec';
  ctx.beginPath();
  ctx.arc(0, 4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,40,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 1.5, 4.2, 0, Math.PI * 2);
  ctx.fill();
}

export function buildAtlas(): Atlas {
  cellCursor = 0;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Scratch canvas for the top-down kart paintings.
  const scratch = document.createElement('canvas');
  scratch.width = CELL;
  scratch.height = CELL;
  const sctx = scratch.getContext('2d')!;

  const kart: AtlasSprite[][] = KART_COLORS.map((c) => {
    sctx.clearRect(0, 0, CELL, CELL);
    sctx.save();
    sctx.translate(CELL / 2, CELL / 2);
    paintKartTopDown(sctx, c.body, c.trim);
    sctx.restore();
    const frames: AtlasSprite[] = [];
    for (let a = 0; a < KART_ANGLES; a++) {
      frames.push(
        nextCell(ctx, (g) => {
          g.rotate(0); // cell origin at centre
          g.save();
          g.scale(1, 0.62); // billboard squash
          g.rotate((a / KART_ANGLES) * Math.PI * 2);
          g.drawImage(scratch, -CELL / 2, -CELL / 2);
          g.restore();
        }),
      );
    }
    return frames;
  });

  // Item box: iridescent spinning cube frames.
  const itemBox: AtlasSprite[] = [];
  for (let f = 0; f < 12; f++) {
    itemBox.push(
      nextCell(ctx, (g) => {
        const hue = (f / 12) * 360;
        const wobble = Math.sin((f / 12) * Math.PI * 2) * 0.35;
        g.rotate(Math.PI / 4 + wobble);
        const grad = g.createLinearGradient(-18, -18, 18, 18);
        grad.addColorStop(0, `hsla(${hue}, 85%, 68%, 0.95)`);
        grad.addColorStop(1, `hsla(${(hue + 90) % 360}, 85%, 55%, 0.95)`);
        g.fillStyle = grad;
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(-17, -17, 34, 34, 6);
        g.fill();
        g.stroke();
        g.rotate(-Math.PI / 4 - wobble);
        g.fillStyle = '#ffffff';
        g.font = 'bold 26px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('?', 0, 2);
      }),
    );
  }

  // Star aura frames (rainbow radial glow).
  const glow: AtlasSprite[] = [];
  for (let f = 0; f < 12; f++) {
    glow.push(
      nextCell(ctx, (g) => {
        const hue = (f / 12) * 360;
        const grad = g.createRadialGradient(0, 0, 4, 0, 0, 30);
        grad.addColorStop(0, `hsla(${hue}, 95%, 75%, 0.9)`);
        grad.addColorStop(0.6, `hsla(${(hue + 120) % 360}, 95%, 65%, 0.45)`);
        grad.addColorStop(1, 'hsla(0, 0%, 100%, 0)');
        g.fillStyle = grad;
        g.fillRect(-32, -32, 64, 64);
      }),
    );
  }

  const shell = (color: string, rim: string): AtlasSprite =>
    nextCell(ctx, (g) => {
      g.fillStyle = rim;
      g.beginPath();
      g.arc(0, 4, 15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = color;
      g.beginPath();
      g.arc(0, -2, 14, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = 2;
      for (const a of [-0.8, 0, 0.8]) {
        g.beginPath();
        g.moveTo(Math.sin(a) * 4, -14);
        g.lineTo(Math.sin(a) * 12, 8);
        g.stroke();
      }
      g.strokeStyle = 'rgba(30,24,40,0.8)';
      g.beginPath();
      g.arc(0, -2, 14, 0, Math.PI * 2);
      g.stroke();
    });
  const shellGreen = shell('#2fae4e', '#e8f2d8');
  const shellRed = shell('#e0483e', '#ffe0d8');

  const banana = nextCell(ctx, (g) => {
    g.strokeStyle = '#3c2e14';
    g.fillStyle = '#ffd23e';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-12, -8);
    g.quadraticCurveTo(2, 18, 14, 2);
    g.quadraticCurveTo(4, 10, -8, -12);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#6e5210';
    g.fillRect(-13, -11, 5, 5);
  });

  const spark = ['#7ad9ff', '#ffb23e', '#ffffff'].map((color) =>
    nextCell(ctx, (g) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, -9);
      g.lineTo(6, 0);
      g.lineTo(0, 9);
      g.lineTo(-6, 0);
      g.closePath();
      g.fill();
    }),
  );

  const flame = [0, 1, 2].map((f) =>
    nextCell(ctx, (g) => {
      const len = 18 + f * 7;
      const grad = g.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, '#fff6c8');
      grad.addColorStop(0.5, '#ffb23e');
      grad.addColorStop(1, 'rgba(255, 79, 60, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(-7, 0);
      g.quadraticCurveTo(0, len * 1.15, 7, 0);
      g.closePath();
      g.fill();
    }),
  );

  const decor: Record<string, AtlasSprite> = {
    tree: nextCell(ctx, (g) => {
      g.fillStyle = '#7a4e2a';
      g.fillRect(-3, 8, 6, 16);
      g.fillStyle = '#3f8a4a';
      for (const [r, y] of [
        [16, 2],
        [13, -8],
        [9, -16],
      ] as const) {
        g.beginPath();
        g.arc(0, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }),
    palm: nextCell(ctx, (g) => {
      g.strokeStyle = '#8a6a3a';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(2, 26);
      g.quadraticCurveTo(-2, 2, 4, -14);
      g.stroke();
      g.strokeStyle = '#3fae5a';
      g.lineWidth = 4;
      for (const a of [-2.6, -1.9, -1.1, -0.4, 0.3]) {
        g.beginPath();
        g.moveTo(4, -14);
        g.quadraticCurveTo(4 + Math.cos(a) * 16, -14 + Math.sin(a) * 10, 4 + Math.cos(a) * 22, -14 + Math.sin(a) * 20);
        g.stroke();
      }
    }),
    pine: nextCell(ctx, (g) => {
      g.fillStyle = '#7a4e2a';
      g.fillRect(-3, 12, 6, 12);
      g.fillStyle = '#4a7a68';
      for (const [w, y] of [
        [18, 12],
        [14, 0],
        [9, -12],
      ] as const) {
        g.beginPath();
        g.moveTo(-w, y);
        g.lineTo(0, y - 16);
        g.lineTo(w, y);
        g.closePath();
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      g.moveTo(-9, -12);
      g.lineTo(0, -22);
      g.lineTo(9, -12);
      g.closePath();
      g.fill();
    }),
    torch: nextCell(ctx, (g) => {
      g.fillStyle = '#3c3844';
      g.fillRect(-3, -6, 6, 30);
      const grad = g.createRadialGradient(0, -14, 2, 0, -14, 12);
      grad.addColorStop(0, '#fff2b8');
      grad.addColorStop(0.5, '#ff9a3e');
      grad.addColorStop(1, 'rgba(255,90,40,0)');
      g.fillStyle = grad;
      g.fillRect(-14, -28, 28, 28);
    }),
    lamp: nextCell(ctx, (g) => {
      g.strokeStyle = '#5a5470';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(0, 26);
      g.lineTo(0, -12);
      g.quadraticCurveTo(0, -20, 10, -20);
      g.stroke();
      const grad = g.createRadialGradient(12, -20, 1, 12, -20, 10);
      grad.addColorStop(0, '#d8f2b8');
      grad.addColorStop(1, 'rgba(160, 220, 140, 0)');
      g.fillStyle = grad;
      g.fillRect(0, -32, 24, 24);
    }),
    crystal: nextCell(ctx, (g) => {
      g.fillStyle = 'rgba(122, 217, 232, 0.9)';
      g.strokeStyle = '#e8f8ff';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -24);
      g.lineTo(9, 0);
      g.lineTo(0, 24);
      g.lineTo(-9, 0);
      g.closePath();
      g.fill();
      g.stroke();
    }),
    cocoa: nextCell(ctx, (g) => {
      g.fillStyle = '#5a3a22';
      g.strokeStyle = '#3c2614';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, 8, 16, 12, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#7a5232';
      g.beginPath();
      g.ellipse(-4, 2, 8, 6, -0.4, 0, Math.PI * 2);
      g.fill();
    }),
    buoy: nextCell(ctx, (g) => {
      g.fillStyle = '#e0483e';
      g.beginPath();
      g.arc(0, 8, 12, Math.PI, 0);
      g.fill();
      g.fillStyle = '#f6f2e8';
      g.fillRect(-12, 8, 24, 5);
      g.fillStyle = '#e0483e';
      g.fillRect(-3, -6, 6, 14);
    }),
  };

  return { canvas, kart, itemBox, glow, shellGreen, shellRed, banana, spark, flame, decor };
}

/** Roadside prop for a theme. */
export function decorFor(trackId: string): string {
  switch (trackId) {
    case 'circuit':
      return 'tree';
    case 'donut':
      return 'tree';
    case 'ghost':
      return 'lamp';
    case 'beach':
      return 'palm';
    case 'choco':
      return 'cocoa';
    case 'vanilla':
      return 'pine';
    case 'castle':
      return 'torch';
    case 'rainbow':
      return 'crystal';
    default:
      return 'tree';
  }
}
