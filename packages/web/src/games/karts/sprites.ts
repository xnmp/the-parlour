import type { DriverClass } from '@parlour/games/karts/drivers.js';

/**
 * Billboard sprite atlas, drawn once at boot with canvas paths (no asset
 * files, same as the rest of the parlour). Karts are *assembled* per view
 * angle — wheels, chassis, driver, spoiler placed by rotation and layered by
 * depth — rather than flat-rotated, which is what sells the pseudo-3D. Three
 * chassis classes × eight liveries × sixteen angles.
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
const CLASSES: readonly DriverClass[] = ['light', 'medium', 'heavy'];

export interface AtlasSprite {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Atlas {
  canvas: HTMLCanvasElement;
  /** kart[class][liveryIndex][angleIndex] */
  kart: Record<DriverClass, AtlasSprite[][]>;
  itemBox: AtlasSprite[]; // hue-cycled frames
  fakeBox: AtlasSprite[]; // subtly-wrong frames of the same
  glow: AtlasSprite[]; // star aura frames
  shellGreen: AtlasSprite;
  shellRed: AtlasSprite;
  shellBlue: AtlasSprite; // wings and spite
  banana: AtlasSprite;
  boo: AtlasSprite;
  cloud: AtlasSprite; // the rescue cloud
  spark: AtlasSprite[]; // blue / orange / white
  flame: AtlasSprite[];
  decor: Record<string, AtlasSprite>; // per-theme roadside prop
}

let cellCursor = 0;
function nextCell(
  ctx: CanvasRenderingContext2D,
  draw: (c: CanvasRenderingContext2D) => void,
): AtlasSprite {
  const x = (cellCursor % COLS) * CELL;
  const y = Math.floor(cellCursor / COLS) * CELL;
  cellCursor++;
  ctx.save();
  ctx.translate(x + CELL / 2, y + CELL / 2);
  draw(ctx);
  ctx.restore();
  return { x, y, w: CELL, h: CELL };
}

// ── The kart painter ───────────────────────────────────────────────────────

interface Livery {
  body: string;
  trim: string;
}

const OUTLINE = 'rgba(26, 20, 34, 0.9)';

function shade(hex: string, amt: number): string {
  const h = hex.replace('#', '');
  const c = (o: number): number =>
    Math.max(0, Math.min(255, parseInt(h.slice(o, o + 2), 16) + amt));
  return `rgb(${c(0)}, ${c(2)}, ${c(4)})`;
}

/**
 * One assembled kart view. `a` is the yaw relative to the camera (0 = seen
 * from behind, nose away). Local space: nose −y, rear +y; foreshortening
 * squashes local y onto screen y and lifts raised parts by their height.
 */
function drawKartView(g: CanvasRenderingContext2D, a: number, livery: Livery, cls: DriverClass): void {
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const W = cls === 'heavy' ? 1.14 : cls === 'light' ? 0.88 : 1;
  const SQUASH = 0.55;
  /** Project local (lx, ly, height h) to screen; z sorts near/far. */
  const proj = (lx: number, ly: number, h = 0): { x: number; y: number; z: number } => {
    const rx = lx * cosA - ly * sinA;
    const rz = lx * sinA + ly * cosA;
    return { x: rx, y: rz * SQUASH - h, z: rz };
  };

  // Wheels (front pair slightly narrower track).
  const wheelDefs = [
    { lx: -13 * W, ly: -10, front: true },
    { lx: 13 * W, ly: -10, front: true },
    { lx: -14.5 * W, ly: 11, front: false },
    { lx: 14.5 * W, ly: 11, front: false },
  ].map((wd) => ({ ...wd, p: proj(wd.lx, wd.ly) }));

  const drawWheel = (w: (typeof wheelDefs)[number]): void => {
    const r = w.front ? 4.6 : 5.6;
    g.fillStyle = '#241f2b';
    g.beginPath();
    g.ellipse(w.p.x, w.p.y + 4, r, r * 1.12, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#4a4453';
    g.beginPath();
    g.ellipse(w.p.x, w.p.y + 3, r * 0.45, r * 0.5, 0, 0, Math.PI * 2);
    g.fill();
  };

  // Far wheels first.
  for (const w of wheelDefs.filter((w) => w.p.z < 0).sort((p, q) => p.p.z - q.p.z)) drawWheel(w);

  // Chassis: capsule in rotated local space, squashed; painted with a
  // lateral gradient so one flank always reads lit.
  g.save();
  g.scale(1, SQUASH);
  g.rotate(a);
  const grad = g.createLinearGradient(-14 * W, 0, 14 * W, 0);
  grad.addColorStop(0, shade(livery.body, 26));
  grad.addColorStop(0.55, livery.body);
  grad.addColorStop(1, shade(livery.body, -34));
  g.fillStyle = grad;
  g.strokeStyle = OUTLINE;
  g.lineWidth = 2.4;
  g.beginPath();
  const bw = 11.5 * W;
  g.moveTo(0, -20);
  g.bezierCurveTo(bw, -20, bw + 2, -9, bw + 2, 0);
  g.bezierCurveTo(bw + 2, 11, bw - 1.5, 17, 0, 17);
  g.bezierCurveTo(-(bw - 1.5), 17, -(bw + 2), 11, -(bw + 2), 0);
  g.bezierCurveTo(-(bw + 2), -9, -bw, -20, 0, -20);
  g.closePath();
  g.fill();
  g.stroke();
  // Nose stripe + cowl.
  g.fillStyle = livery.trim;
  g.beginPath();
  g.roundRect(-3, -19, 6, 10, 3);
  g.fill();
  g.fillStyle = 'rgba(26, 20, 34, 0.55)';
  g.beginPath();
  g.ellipse(0, 4, 6.4 * W, 7.5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // Rear bumper / exhausts (heavies get pipes).
  const rear = proj(0, 16, 2);
  g.fillStyle = shade(livery.body, -50);
  g.beginPath();
  g.roundRect(rear.x - 9 * W, rear.y - 2.4, 18 * W, 4.8, 2.4);
  g.fill();
  if (cls === 'heavy') {
    for (const side of [-1, 1]) {
      const pipe = proj(6 * side, 17, 4);
      g.fillStyle = '#8a8694';
      g.beginPath();
      g.ellipse(pipe.x, pipe.y, 2.6, 2.2, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#241f2b';
      g.beginPath();
      g.ellipse(pipe.x, pipe.y, 1.3, 1.1, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Driver: helmet + visor toward the nose.
  const head = proj(0, 4.5, 11);
  const nose = proj(0, -14, 0);
  const toNose = Math.atan2(nose.y - head.y, nose.x - head.x);
  g.fillStyle = '#fdf7ec';
  g.strokeStyle = OUTLINE;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(head.x, head.y, 6.6, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = livery.body;
  g.beginPath();
  g.arc(head.x, head.y - 3.4, 4.6, Math.PI, 0);
  g.fill();
  // Visor only reads when the face is toward the camera.
  if (Math.cos(toNose - Math.PI / 2) < 0.99) {
    g.fillStyle = '#33263f';
    g.beginPath();
    g.ellipse(head.x + Math.cos(toNose) * 3, head.y + Math.sin(toNose) * 3, 3.4, 2.2, toNose, 0, Math.PI * 2);
    g.fill();
  }

  // Spoiler for lights (they're the racy ones).
  if (cls === 'light') {
    const sp = proj(0, 14, 8);
    g.strokeStyle = OUTLINE;
    g.lineWidth = 2;
    g.fillStyle = livery.trim;
    g.beginPath();
    g.roundRect(sp.x - 8, sp.y - 1.8, 16, 3.6, 1.8);
    g.fill();
    g.stroke();
  }

  // Near wheels over the chassis.
  for (const w of wheelDefs.filter((w) => w.p.z >= 0).sort((p, q) => p.p.z - q.p.z)) drawWheel(w);
}

// ── Boxes, shells, props ───────────────────────────────────────────────────

function drawBoxFrame(g: CanvasRenderingContext2D, f: number, fake: boolean): void {
  const hue = (f / 12) * 360;
  const wobble = Math.sin((f / 12) * Math.PI * 2) * 0.35;
  g.rotate(Math.PI / 4 + wobble);
  const grad = g.createLinearGradient(-18, -18, 18, 18);
  if (fake) {
    // A con: warmer, meaner, and the sheen runs the wrong way.
    grad.addColorStop(0, `hsla(${(hue * 0.2 + 340) % 360}, 70%, 52%, 0.95)`);
    grad.addColorStop(1, `hsla(${(hue * 0.2 + 20) % 360}, 80%, 40%, 0.95)`);
  } else {
    grad.addColorStop(0, `hsla(${hue}, 85%, 68%, 0.95)`);
    grad.addColorStop(1, `hsla(${(hue + 90) % 360}, 85%, 55%, 0.95)`);
  }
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
  if (fake) {
    g.save();
    g.scale(1, -1); // the upside-down '?' — the classic tell
    g.fillText('?', 0, 2);
    g.restore();
  } else {
    g.fillText('?', 0, 2);
  }
}

export function buildAtlas(): Atlas {
  cellCursor = 0;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  const kart = {} as Record<DriverClass, AtlasSprite[][]>;
  for (const cls of CLASSES) {
    kart[cls] = KART_COLORS.map((livery) => {
      const frames: AtlasSprite[] = [];
      for (let a = 0; a < KART_ANGLES; a++) {
        frames.push(
          nextCell(ctx, (g) => drawKartView(g, (a / KART_ANGLES) * Math.PI * 2, livery, cls)),
        );
      }
      return frames;
    });
  }

  const itemBox: AtlasSprite[] = [];
  for (let f = 0; f < 12; f++) itemBox.push(nextCell(ctx, (g) => drawBoxFrame(g, f, false)));
  const fakeBox: AtlasSprite[] = [];
  for (let f = 0; f < 12; f++) fakeBox.push(nextCell(ctx, (g) => drawBoxFrame(g, f, true)));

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

  const shell = (color: string, rim: string, wings: boolean): AtlasSprite =>
    nextCell(ctx, (g) => {
      if (wings) {
        g.fillStyle = 'rgba(255, 252, 240, 0.95)';
        g.strokeStyle = OUTLINE;
        g.lineWidth = 1.8;
        for (const side of [-1, 1]) {
          g.beginPath();
          g.moveTo(side * 12, -4);
          g.quadraticCurveTo(side * 26, -16, side * 24, -2);
          g.quadraticCurveTo(side * 20, 4, side * 12, 2);
          g.closePath();
          g.fill();
          g.stroke();
        }
      }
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
      if (wings) {
        // Spines.
        g.fillStyle = '#fdf7ec';
        for (const a of [-0.7, 0, 0.7]) {
          g.beginPath();
          g.moveTo(Math.sin(a) * 8 - 3, -8 + Math.cos(a) * -3);
          g.lineTo(Math.sin(a) * 10, -16 - Math.cos(a) * 2);
          g.lineTo(Math.sin(a) * 8 + 3, -8 + Math.cos(a) * -3);
          g.closePath();
          g.fill();
        }
      }
      g.strokeStyle = OUTLINE;
      g.beginPath();
      g.arc(0, -2, 14, 0, Math.PI * 2);
      g.stroke();
    });
  const shellGreen = shell('#2fae4e', '#e8f2d8', false);
  const shellRed = shell('#e0483e', '#ffe0d8', false);
  const shellBlue = shell('#3f7ae0', '#d8e6ff', true);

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

  const boo = nextCell(ctx, (g) => {
    g.fillStyle = 'rgba(250, 248, 255, 0.92)';
    g.strokeStyle = OUTLINE;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, -4, 14, Math.PI, 0);
    g.quadraticCurveTo(16, 10, 10, 12);
    g.quadraticCurveTo(6, 8, 2, 12);
    g.quadraticCurveTo(-2, 8, -6, 12);
    g.quadraticCurveTo(-12, 14, -14, 6);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#33263f';
    g.beginPath();
    g.arc(-5, -6, 2, 0, Math.PI * 2);
    g.arc(5, -6, 2, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(0, 0, 3.4, 0.2, Math.PI - 0.2);
    g.stroke();
  });

  const cloud = nextCell(ctx, (g) => {
    g.fillStyle = 'rgba(252, 250, 246, 0.96)';
    g.strokeStyle = 'rgba(120, 116, 140, 0.6)';
    g.lineWidth = 2;
    g.beginPath();
    for (const [cx, cy, r] of [
      [-12, 4, 9],
      [0, -2, 12],
      [13, 4, 9],
      [0, 7, 10],
    ] as const) {
      g.moveTo(cx + r, cy);
      g.arc(cx, cy, r, 0, Math.PI * 2);
    }
    g.fill();
    // Fishing pole.
    g.strokeStyle = '#8a6a3a';
    g.beginPath();
    g.moveTo(8, -6);
    g.quadraticCurveTo(22, -18, 26, -2);
    g.stroke();
    g.strokeStyle = 'rgba(200, 196, 220, 0.9)';
    g.beginPath();
    g.moveTo(26, -2);
    g.lineTo(26, 14);
    g.stroke();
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
        g.quadraticCurveTo(
          4 + Math.cos(a) * 16,
          -14 + Math.sin(a) * 10,
          4 + Math.cos(a) * 22,
          -14 + Math.sin(a) * 20,
        );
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

  return {
    canvas,
    kart,
    itemBox,
    fakeBox,
    glow,
    shellGreen,
    shellRed,
    shellBlue,
    banana,
    boo,
    cloud,
    spark,
    flame,
    decor,
  };
}

/** Roadside prop for a theme. */
export function decorFor(trackId: string): string {
  switch (trackId) {
    case 'circuit':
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
