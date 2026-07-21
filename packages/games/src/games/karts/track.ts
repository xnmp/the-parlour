/**
 * Track geometry for Parlour Karts. A track is a closed Catmull-Rom loop
 * resampled to equal arc-length spacing; everything downstream (physics,
 * checkpoints, ranking, rendering) works off those samples. Pure data +
 * pure functions — the engine and the web renderer share this module.
 *
 * The roster is an homage cup: eight circuits patterned on the classic
 * kart-racer standards (circuit, plains, ghost pier, beach, choco, ice
 * lake, castle, rainbow) with original names and art.
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** One equally-spaced point along the centerline. */
export interface TrackSample {
  readonly x: number;
  readonly y: number;
  /** Unit tangent (direction of travel). */
  readonly dx: number;
  readonly dy: number;
  readonly halfWidth: number;
}

export interface ItemBoxDef {
  readonly x: number;
  readonly y: number;
}

export interface BoostPadDef {
  readonly x: number;
  readonly y: number;
  /** Unit direction the chevrons point (boost only helps forward). */
  readonly dx: number;
  readonly dy: number;
  readonly radius: number;
}

/** How the renderer paints the tarmac. */
export type RoadStyle = 'asphalt' | 'dirt' | 'wood' | 'sand' | 'choco' | 'ice' | 'stone' | 'rainbow';

/** Renderer palette + mood — lives with the track so a theme is one definition. */
export interface TrackTheme {
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly hills: string;
  readonly hillsFar: string;
  readonly grass: string;
  readonly grassSpeckle: string;
  readonly road: string;
  readonly roadEdge: string;
  readonly curbA: string;
  readonly curbB: string;
  readonly fog: string;
  readonly night: boolean;
  readonly roadStyle: RoadStyle;
  /** True for tracks floating in space/void — no terrain beyond the shoulder. */
  readonly void: boolean;
}

export type TrackId =
  | 'circuit'
  | 'donut'
  | 'ghost'
  | 'beach'
  | 'choco'
  | 'vanilla'
  | 'castle'
  | 'rainbow';

export interface Track {
  readonly id: TrackId;
  readonly name: string;
  readonly laps: number;
  readonly samples: readonly TrackSample[];
  /** Arc distance between consecutive samples (constant by construction). */
  readonly spacing: number;
  readonly totalLength: number;
  /** Sample indices of the ordered checkpoints; index 0 is the start line. */
  readonly checkpoints: readonly number[];
  readonly itemBoxes: readonly ItemBoxDef[];
  readonly boostPads: readonly BoostPadDef[];
  /** Width of drivable-but-slow shoulder outside the road, before the wall. */
  readonly offroadWidth: number;
  /** Top-speed multiplier while on the shoulder (sand vs mud vs gravel). */
  readonly offroadFactor: number;
  /** Steering multiplier (ice < 1). */
  readonly steerGrip: number;
  /** Axis-aligned bounds of the wall boundary (renderer texture extent). */
  readonly bounds: { minX: number; minY: number; maxX: number; maxY: number };
  readonly theme: TrackTheme;
}

const TAU = Math.PI * 2;
export const CHECKPOINT_COUNT = 12;
/** How close (arc distance, world units) a kart must pass a checkpoint. */
export const CHECKPOINT_MARGIN = 48;
const SAMPLE_SPACING = 7;

// ── Spline sampling ────────────────────────────────────────────────────────

interface ControlPoint {
  readonly x: number;
  readonly y: number;
  readonly w: number; // half-width of the road here
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Densely evaluate the closed loop, then resample to equal arc spacing. */
function buildSamples(controls: readonly ControlPoint[]): {
  samples: TrackSample[];
  spacing: number;
  totalLength: number;
} {
  const n = controls.length;
  const FINE = 220; // per segment
  const fine: { x: number; y: number; w: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = controls[(i - 1 + n) % n]!;
    const p1 = controls[i]!;
    const p2 = controls[(i + 1) % n]!;
    const p3 = controls[(i + 2) % n]!;
    for (let j = 0; j < FINE; j++) {
      const t = j / FINE;
      fine.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        w: catmullRom(p0.w, p1.w, p2.w, p3.w, t),
      });
    }
  }

  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i <= fine.length; i++) {
    const a = fine[i - 1]!;
    const b = fine[i % fine.length]!;
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cum.push(total);
  }

  const count = Math.max(64, Math.round(total / SAMPLE_SPACING));
  const spacing = total / count;
  const pts: { x: number; y: number; w: number }[] = [];
  let fi = 0;
  for (let i = 0; i < count; i++) {
    const target = i * spacing;
    while (cum[fi + 1]! < target && fi < fine.length - 1) fi++;
    const segLen = cum[fi + 1]! - cum[fi]!;
    const t = segLen > 0 ? (target - cum[fi]!) / segLen : 0;
    const a = fine[fi]!;
    const b = fine[(fi + 1) % fine.length]!;
    pts.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      w: a.w + (b.w - a.w) * t,
    });
  }

  const samples: TrackSample[] = pts.map((p, i) => {
    const next = pts[(i + 1) % pts.length]!;
    const prev = pts[(i - 1 + pts.length) % pts.length]!;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x, y: p.y, dx: dx / len, dy: dy / len, halfWidth: p.w };
  });

  return { samples, spacing, totalLength: total };
}

/** Point at lateral offset from a sample (+1 = left of travel direction). */
function lateral(s: TrackSample, offset: number): Vec2 {
  return { x: s.x - s.dy * offset, y: s.y + s.dx * offset };
}

interface TrackSpec {
  id: TrackId;
  name: string;
  laps: number;
  controls: readonly ControlPoint[];
  /** Fractions of the lap (0..1 from the start line) with a row of boxes. */
  itemRowsAt: readonly number[];
  /** Fractions of the lap with a centered boost pad. */
  boostPadsAt: readonly number[];
  offroadWidth: number;
  offroadFactor?: number;
  steerGrip?: number;
  theme: TrackTheme;
}

function buildTrack(spec: TrackSpec): Track {
  const { samples, spacing, totalLength } = buildSamples(spec.controls);
  const count = samples.length;
  const at = (frac: number): number => Math.floor((((frac % 1) + 1) % 1) * count) % count;

  const checkpoints: number[] = [];
  for (let j = 0; j < CHECKPOINT_COUNT; j++) checkpoints.push(at(j / CHECKPOINT_COUNT));

  const itemBoxes: ItemBoxDef[] = [];
  for (const frac of spec.itemRowsAt) {
    const s = samples[at(frac)]!;
    for (const off of [-0.55, 0, 0.55]) {
      const p = lateral(s, off * s.halfWidth);
      itemBoxes.push({ x: p.x, y: p.y });
    }
  }

  const boostPads: BoostPadDef[] = spec.boostPadsAt.map((frac) => {
    const s = samples[at(frac)]!;
    return { x: s.x, y: s.y, dx: s.dx, dy: s.dy, radius: Math.min(46, s.halfWidth * 0.7) };
  });

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    const reach = s.halfWidth + spec.offroadWidth;
    minX = Math.min(minX, s.x - reach);
    minY = Math.min(minY, s.y - reach);
    maxX = Math.max(maxX, s.x + reach);
    maxY = Math.max(maxY, s.y + reach);
  }

  return {
    id: spec.id,
    name: spec.name,
    laps: spec.laps,
    samples,
    spacing,
    totalLength,
    checkpoints,
    itemBoxes,
    boostPads,
    offroadWidth: spec.offroadWidth,
    offroadFactor: spec.offroadFactor ?? 0.42,
    steerGrip: spec.steerGrip ?? 1,
    bounds: { minX, minY, maxX, maxY },
    theme: spec.theme,
  };
}

// ── The homage cup ─────────────────────────────────────────────────────────
// Coordinates are world units; each circuit fits in roughly 2700×2100.
// Widths stay generous on the learner tracks and tighten on the late cup.

const SPECS: readonly TrackSpec[] = [
  {
    id: 'circuit',
    name: 'Parlour Circuit',
    laps: 3,
    controls: [
      { x: 400, y: 1500, w: 88 },
      { x: 1300, y: 1560, w: 88 },
      { x: 2200, y: 1500, w: 84 },
      { x: 2360, y: 1100, w: 78 },
      { x: 2200, y: 700, w: 78 },
      { x: 1520, y: 620, w: 82 },
      { x: 1150, y: 780, w: 78 }, // the café chicane
      { x: 800, y: 600, w: 78 },
      { x: 350, y: 700, w: 76 },
      { x: 240, y: 1100, w: 82 },
    ],
    itemRowsAt: [0.14, 0.48, 0.8],
    boostPadsAt: [0.3, 0.62],
    offroadWidth: 100,
    theme: {
      skyTop: '#7ec8f2',
      skyBottom: '#dff2e4',
      hills: '#8fc98a',
      hillsFar: '#b6dcb0',
      grass: '#63b45c',
      grassSpeckle: '#8fd06a',
      road: '#6b6a72',
      roadEdge: '#f4efe4',
      curbA: '#e35d5d',
      curbB: '#f4efe4',
      fog: '#dff2e4',
      night: false,
      roadStyle: 'asphalt',
      void: false,
    },
  },
  {
    id: 'donut',
    name: 'Doughnut Downs',
    laps: 3,
    controls: [
      { x: 500, y: 1600, w: 84 },
      { x: 1200, y: 1700, w: 84 },
      { x: 1900, y: 1600, w: 80 },
      { x: 2320, y: 1250, w: 76 },
      { x: 2260, y: 800, w: 74 },
      { x: 1800, y: 600, w: 78 },
      { x: 1400, y: 850, w: 74 }, // the dip between the two downs
      { x: 1000, y: 650, w: 74 },
      { x: 550, y: 500, w: 74 },
      { x: 260, y: 850, w: 74 },
      { x: 300, y: 1300, w: 80 },
    ],
    itemRowsAt: [0.12, 0.45, 0.78],
    boostPadsAt: [0.28, 0.66],
    offroadWidth: 110,
    theme: {
      skyTop: '#8fd0ef',
      skyBottom: '#f2ecd4',
      hills: '#a5b86a',
      hillsFar: '#c4d190',
      grass: '#7fae4f',
      grassSpeckle: '#a5cc70',
      road: '#a5865f',
      roadEdge: '#f2e6c8',
      curbA: '#d9873e',
      curbB: '#f2e6c8',
      fog: '#f2ecd4',
      night: false,
      roadStyle: 'dirt',
      void: false,
    },
  },
  {
    id: 'ghost',
    name: 'Ghostlight Pier',
    laps: 3,
    controls: [
      { x: 400, y: 1400, w: 64 },
      { x: 1000, y: 1550, w: 62 },
      { x: 1600, y: 1450, w: 60 },
      { x: 2100, y: 1550, w: 60 },
      { x: 2420, y: 1200, w: 58 },
      { x: 2260, y: 800, w: 58 },
      { x: 1800, y: 650, w: 60 },
      { x: 1400, y: 800, w: 58 },
      { x: 1100, y: 550, w: 58 },
      { x: 600, y: 450, w: 60 },
      { x: 250, y: 800, w: 58 },
      { x: 200, y: 1150, w: 62 },
    ],
    itemRowsAt: [0.15, 0.5, 0.82],
    boostPadsAt: [0.34, 0.7],
    offroadWidth: 16, // planks over the void — the rail is right there
    offroadFactor: 0.3,
    theme: {
      skyTop: '#101226',
      skyBottom: '#2c2a4e',
      hills: '#1c1a38',
      hillsFar: '#242046',
      grass: '#161430', // the void below the pier
      grassSpeckle: '#232052',
      road: '#6e5a48',
      roadEdge: '#3a3050',
      curbA: '#8f7ad9',
      curbB: '#c9c4e4',
      fog: '#2c2a4e',
      night: true,
      roadStyle: 'wood',
      void: true,
    },
  },
  {
    id: 'beach',
    name: 'Turtle Shores',
    laps: 3,
    controls: [
      { x: 450, y: 1500, w: 92 },
      { x: 1250, y: 1650, w: 92 },
      { x: 2050, y: 1550, w: 88 },
      { x: 2400, y: 1150, w: 84 },
      { x: 2250, y: 700, w: 82 },
      { x: 1750, y: 500, w: 86 },
      { x: 1200, y: 680, w: 82 },
      { x: 700, y: 480, w: 82 },
      { x: 300, y: 750, w: 80 },
      { x: 250, y: 1200, w: 88 },
    ],
    itemRowsAt: [0.13, 0.46, 0.79],
    boostPadsAt: [0.32, 0.68],
    offroadWidth: 130,
    offroadFactor: 0.5, // wet sand is almost drivable
    theme: {
      skyTop: '#6cc6ef',
      skyBottom: '#c8ecf2',
      hills: '#3fa8c9',
      hillsFar: '#7cc8de',
      grass: '#e8d8a8',
      grassSpeckle: '#f2e6c0',
      road: '#d9c290',
      roadEdge: '#f7efd8',
      curbA: '#3fa8c9',
      curbB: '#f7efd8',
      fog: '#c8ecf2',
      night: false,
      roadStyle: 'sand',
      void: false,
    },
  },
  {
    id: 'choco',
    name: 'Choc-Chip Ridge',
    laps: 3,
    controls: [
      { x: 400, y: 1550, w: 78 },
      { x: 1100, y: 1500, w: 76 },
      { x: 1700, y: 1650, w: 76 },
      { x: 2250, y: 1450, w: 72 },
      { x: 2360, y: 950, w: 70 },
      { x: 1950, y: 600, w: 72 },
      { x: 1500, y: 780, w: 70 },
      { x: 1050, y: 580, w: 70 },
      { x: 600, y: 700, w: 70 },
      { x: 300, y: 1050, w: 74 },
    ],
    itemRowsAt: [0.14, 0.5, 0.82],
    boostPadsAt: [0.3, 0.72],
    offroadWidth: 95,
    offroadFactor: 0.32, // molten mud
    theme: {
      skyTop: '#e8b06a',
      skyBottom: '#f2d8ae',
      hills: '#8a5a38',
      hillsFar: '#b07c50',
      grass: '#6e4426',
      grassSpeckle: '#8a5a34',
      road: '#4a2e1c',
      roadEdge: '#e8cba0',
      curbA: '#d99a4e',
      curbB: '#e8cba0',
      fog: '#f2d8ae',
      night: false,
      roadStyle: 'choco',
      void: false,
    },
  },
  {
    id: 'vanilla',
    name: 'Frostbite Lake',
    laps: 3,
    controls: [
      { x: 500, y: 1450, w: 86 },
      { x: 1200, y: 1600, w: 84 },
      { x: 1950, y: 1500, w: 82 },
      { x: 2320, y: 1100, w: 78 },
      { x: 2150, y: 650, w: 76 },
      { x: 1600, y: 500, w: 80 },
      { x: 1100, y: 700, w: 76 },
      { x: 650, y: 500, w: 76 },
      { x: 300, y: 800, w: 76 },
      { x: 280, y: 1200, w: 82 },
    ],
    itemRowsAt: [0.15, 0.49, 0.81],
    boostPadsAt: [0.33, 0.67],
    offroadWidth: 105,
    steerGrip: 0.7, // packed ice — plan your corners
    theme: {
      skyTop: '#a8d4ee',
      skyBottom: '#e8f2f7',
      hills: '#c2d8e8',
      hillsFar: '#daeaf4',
      grass: '#dceaf2',
      grassSpeckle: '#f2f9fd',
      road: '#b8d2e2',
      roadEdge: '#ffffff',
      curbA: '#5a9ac9',
      curbB: '#ffffff',
      fog: '#e8f2f7',
      night: false,
      roadStyle: 'ice',
      void: false,
    },
  },
  {
    id: 'castle',
    name: 'Ember Keep',
    laps: 3,
    controls: [
      { x: 450, y: 1500, w: 70 },
      { x: 1150, y: 1600, w: 70 },
      { x: 1850, y: 1500, w: 68 },
      { x: 2200, y: 1200, w: 66 },
      { x: 2320, y: 800, w: 64 },
      { x: 1900, y: 550, w: 66 },
      { x: 1450, y: 700, w: 64 },
      { x: 1000, y: 520, w: 64 },
      { x: 550, y: 620, w: 64 },
      { x: 250, y: 950, w: 66 },
      { x: 300, y: 1300, w: 70 },
    ],
    itemRowsAt: [0.16, 0.52, 0.84],
    boostPadsAt: [0.36, 0.74],
    offroadWidth: 60,
    offroadFactor: 0.22, // scorched gravel by the lava
    theme: {
      skyTop: '#2a1420',
      skyBottom: '#6e2a24',
      hills: '#3c1c22',
      hillsFar: '#54222a',
      grass: '#8a3a1e', // ember field
      grassSpeckle: '#c95a24',
      road: '#4e4a52',
      roadEdge: '#2a262e',
      curbA: '#d9763e',
      curbB: '#8a8694',
      fog: '#6e2a24',
      night: true,
      roadStyle: 'stone',
      void: false,
    },
  },
  {
    id: 'rainbow',
    name: 'Prism Road',
    laps: 2,
    controls: [
      { x: 500, y: 1700, w: 66 },
      { x: 1400, y: 1850, w: 64 },
      { x: 2300, y: 1650, w: 62 },
      { x: 2700, y: 1200, w: 60 },
      { x: 2600, y: 650, w: 60 },
      { x: 2000, y: 400, w: 62 },
      { x: 1400, y: 620, w: 60 },
      { x: 900, y: 380, w: 60 },
      { x: 400, y: 550, w: 60 },
      { x: 150, y: 1050, w: 60 },
      { x: 250, y: 1450, w: 64 },
    ],
    itemRowsAt: [0.12, 0.4, 0.66, 0.88],
    boostPadsAt: [0.24, 0.55, 0.8],
    offroadWidth: 14, // starlight has no shoulder
    offroadFactor: 0.3,
    theme: {
      skyTop: '#0a0a1e',
      skyBottom: '#1c1440',
      hills: '#141034',
      hillsFar: '#1a1240',
      grass: '#0c0c24', // space
      grassSpeckle: '#2a2a5e',
      road: '#3a3a5e', // repainted per-stripe by the rainbow style
      roadEdge: '#f2e460',
      curbA: '#f2e460',
      curbB: '#7ad9e8',
      fog: '#1c1440',
      night: true,
      roadStyle: 'rainbow',
      void: true,
    },
  },
];

export const TRACKS: Record<TrackId, Track> = Object.fromEntries(
  SPECS.map((s) => [s.id, buildTrack(s)]),
) as Record<TrackId, Track>;

export const TRACK_IDS: readonly TrackId[] = SPECS.map((s) => s.id);

// ── Queries ────────────────────────────────────────────────────────────────

/**
 * Index of the sample nearest (x, y). With a hint, only a window around the
 * hint is searched — karts move a few units per step, so this stays exact in
 * practice while making per-tick lookups O(window).
 */
export function nearestSampleIndex(track: Track, x: number, y: number, hint?: number): number {
  const n = track.samples.length;
  let bestI = 0;
  let bestD = Infinity;
  const scan = (i: number): void => {
    const s = track.samples[i]!;
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      bestI = i;
    }
  };
  if (hint === undefined) {
    for (let i = 0; i < n; i++) scan(i);
  } else {
    const WINDOW = 28;
    for (let o = -WINDOW; o <= WINDOW; o++) scan((((hint + o) % n) + n) % n);
  }
  return bestI;
}

/** Signed lateral distance from the centerline at sample `idx` (left +). */
export function lateralOffset(track: Track, idx: number, x: number, y: number): number {
  const s = track.samples[idx]!;
  return (x - s.x) * -s.dy + (y - s.y) * s.dx;
}

/** Arc position (world units from sample 0) of the point, via its nearest sample. */
export function arcAt(track: Track, idx: number, x: number, y: number): number {
  const s = track.samples[idx]!;
  const along = (x - s.x) * s.dx + (y - s.y) * s.dy;
  const raw = idx * track.spacing + along;
  return ((raw % track.totalLength) + track.totalLength) % track.totalLength;
}

/** Forward arc distance from `fromS` to `toS`, wrapping the loop. */
export function arcAhead(track: Track, fromS: number, toS: number): number {
  return (((toS - fromS) % track.totalLength) + track.totalLength) % track.totalLength;
}

/** Arc position of checkpoint `j`. */
export function checkpointArc(track: Track, j: number): number {
  return track.checkpoints[j % track.checkpoints.length]! * track.spacing;
}

/** Grid slot for seat `i`: staggered 2-wide grid behind the start line. */
export function startSlot(track: Track, i: number): { x: number; y: number; heading: number } {
  const startIdx = track.checkpoints[0]!;
  const n = track.samples.length;
  const row = Math.floor(i / 2);
  const col = i % 2 === 0 ? -0.35 : 0.35;
  const back = 10 + row * 6; // samples behind the line
  const idx = (((startIdx - back) % n) + n) % n;
  const s = track.samples[idx]!;
  const p = lateral(s, col * s.halfWidth);
  return { x: p.x, y: p.y, heading: Math.atan2(s.dy, s.dx) };
}

export function wrapAngle(a: number): number {
  let r = a % TAU;
  if (r > Math.PI) r -= TAU;
  if (r < -Math.PI) r += TAU;
  return r;
}
