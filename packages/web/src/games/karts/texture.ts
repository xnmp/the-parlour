import type { Track } from '@parlour/games/karts/track.js';

/**
 * Bakes a track into a 2048² world texture the ground shader samples. All of
 * the "art" — surface styles per theme, curbs on corners, the chequered start
 * line, boost chevrons — happens once here on a 2D canvas, then lives on the
 * GPU with mipmaps. Deterministic (seeded speckle) so rejoins look identical.
 */

export const MAP_SIZE = 2048;

export interface BakedMap {
  canvas: HTMLCanvasElement;
  /** World → texture: uv = (world - origin) * scale / MAP_SIZE. */
  originX: number;
  originY: number;
  scale: number;
}

const mulberry = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Roadside quad between samples i and i+1 at lateral offsets [o0, o1]. */
function stripQuad(
  ctx: CanvasRenderingContext2D,
  track: Track,
  i: number,
  o0: number,
  o1: number,
): void {
  const n = track.samples.length;
  const a = track.samples[i]!;
  const b = track.samples[(i + 1) % n]!;
  ctx.beginPath();
  ctx.moveTo(a.x - a.dy * o0, a.y + a.dx * o0);
  ctx.lineTo(b.x - b.dy * o0, b.y + b.dx * o0);
  ctx.lineTo(b.x - b.dy * o1, b.y + b.dx * o1);
  ctx.lineTo(a.x - a.dy * o1, a.y + a.dx * o1);
  ctx.closePath();
  ctx.fill();
}

/** Trace the road (or shoulder) outline as one closed path and fill it. */
function fillBand(ctx: CanvasRenderingContext2D, track: Track, widen: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  const n = track.samples.length;
  for (let i = 0; i <= n; i++) {
    const s = track.samples[i % n]!;
    const o = s.halfWidth + widen;
    const x = s.x - s.dy * o;
    const y = s.y + s.dx * o;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const s = track.samples[i % n]!;
    const o = -(s.halfWidth + widen);
    ctx.lineTo(s.x - s.dy * o, s.y + s.dx * o);
  }
  ctx.closePath();
  ctx.fill('evenodd');
}

/** Turn strength at sample i (radians of tangent change across a window). */
function curvature(track: Track, i: number): number {
  const n = track.samples.length;
  const a = track.samples[(i - 6 + n) % n]!;
  const b = track.samples[(i + 6) % n]!;
  const cross = a.dx * b.dy - a.dy * b.dx;
  return Math.abs(Math.asin(Math.max(-1, Math.min(1, cross))));
}

const RAINBOW = ['#e8504e', '#f2913e', '#f2dc4e', '#58c470', '#4e9de8', '#7a5ee8', '#c45ec4'];

function paintSurface(ctx: CanvasRenderingContext2D, track: Track, rand: () => number): void {
  const t = track.theme;
  const n = track.samples.length;

  if (t.roadStyle === 'rainbow') {
    // Seven longitudinal ribbons.
    for (let band = 0; band < 7; band++) {
      ctx.fillStyle = RAINBOW[band]!;
      for (let i = 0; i < n; i++) {
        const s = track.samples[i]!;
        const w = s.halfWidth * 2;
        stripQuad(ctx, track, i, -s.halfWidth + (band / 7) * w, -s.halfWidth + ((band + 1) / 7) * w);
      }
    }
    // Soft dark overlay pulses for depth.
    ctx.fillStyle = 'rgba(20, 16, 48, 0.25)';
    for (let i = 0; i < n; i += 8) {
      if (i % 16 < 8) stripQuad(ctx, track, i, -track.samples[i]!.halfWidth, track.samples[i]!.halfWidth);
    }
    return;
  }

  if (t.roadStyle === 'wood') {
    // Cross planks.
    for (let i = 0; i < n; i++) {
      const s = track.samples[i]!;
      const shade = i % 2 === 0 ? '#6e5a48' : '#61503f';
      ctx.fillStyle = i % 9 === 0 ? '#55453a' : shade;
      stripQuad(ctx, track, i, -s.halfWidth, s.halfWidth);
    }
    return;
  }

  // Base coat + per-style detailing.
  ctx.fillStyle = t.road;
  for (let i = 0; i < n; i++) {
    const s = track.samples[i]!;
    stripQuad(ctx, track, i, -s.halfWidth, s.halfWidth);
  }

  if (t.roadStyle === 'asphalt' || t.roadStyle === 'stone') {
    // Wear line down the middle + joint shading for stone.
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let i = 0; i < n; i++) stripQuad(ctx, track, i, -track.samples[i]!.halfWidth * 0.22, track.samples[i]!.halfWidth * 0.22);
    if (t.roadStyle === 'stone') {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let i = 0; i < n; i += 6) stripQuad(ctx, track, i, -track.samples[i]!.halfWidth, track.samples[i]!.halfWidth);
    }
  } else if (t.roadStyle === 'ice') {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 60; k++) {
      const i = Math.floor(rand() * n);
      const s = track.samples[i]!;
      const off = (rand() - 0.5) * s.halfWidth * 1.6;
      ctx.beginPath();
      ctx.moveTo(s.x - s.dy * off, s.y + s.dx * off);
      ctx.lineTo(s.x - s.dy * off + (rand() - 0.5) * 60, s.y + s.dx * off + (rand() - 0.5) * 60);
      ctx.stroke();
    }
  } else if (t.roadStyle === 'choco') {
    ctx.fillStyle = 'rgba(240, 220, 190, 0.35)';
    for (let k = 0; k < 240; k++) {
      const i = Math.floor(rand() * n);
      const s = track.samples[i]!;
      const off = (rand() - 0.5) * s.halfWidth * 1.7;
      ctx.beginPath();
      ctx.arc(s.x - s.dy * off, s.y + s.dx * off, 2 + rand() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (t.roadStyle === 'sand' || t.roadStyle === 'dirt') {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let k = 0; k < 200; k++) {
      const i = Math.floor(rand() * n);
      const s = track.samples[i]!;
      const off = (rand() - 0.5) * s.halfWidth * 1.8;
      ctx.beginPath();
      ctx.arc(s.x - s.dy * off, s.y + s.dx * off, 1.5 + rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function bakeTrack(track: Track): BakedMap {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_SIZE;
  canvas.height = MAP_SIZE;
  const ctx = canvas.getContext('2d')!;
  const rnd = mulberry(1337 + track.samples.length);
  const t = track.theme;

  const margin = 160;
  const w = track.bounds.maxX - track.bounds.minX + margin * 2;
  const h = track.bounds.maxY - track.bounds.minY + margin * 2;
  const scale = MAP_SIZE / Math.max(w, h);
  const originX = track.bounds.minX - margin - (Math.max(w, h) - w) / 2;
  const originY = track.bounds.minY - margin - (Math.max(w, h) - h) / 2;

  // Everything below draws in world units.
  ctx.setTransform(scale, 0, 0, scale, -originX * scale, -originY * scale);

  // ── Terrain / void ───────────────────────────────────────────────────────
  ctx.fillStyle = t.grass;
  ctx.fillRect(originX, originY, Math.max(w, h), Math.max(w, h));
  ctx.fillStyle = t.grassSpeckle;
  const speckles = t.void ? 420 : 2400;
  for (let i = 0; i < speckles; i++) {
    const x = originX + rnd() * Math.max(w, h);
    const y = originY + rnd() * Math.max(w, h);
    const r = t.void ? rnd() * 2.2 + 0.6 : rnd() * 3 + 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Shoulder, road, edges ────────────────────────────────────────────────
  if (!t.void) {
    fillBand(ctx, track, track.offroadWidth, shade(t.grass, -14));
    fillBand(ctx, track, track.offroadWidth * 0.55, shade(t.grass, -26));
  } else {
    // A thin under-glow so the ribbon reads as floating.
    fillBand(ctx, track, 10, 'rgba(0,0,0,0.55)');
  }
  fillBand(ctx, track, 3, t.roadEdge);
  paintSurface(ctx, track, rnd);

  // Edge lines.
  const n = track.samples.length;
  ctx.strokeStyle = t.roadEdge;
  ctx.lineWidth = 3;
  for (const side of [1, -1]) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const s = track.samples[i % n]!;
      const o = side * (s.halfWidth - 4);
      const x = s.x - s.dy * o;
      const y = s.y + s.dx * o;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // ── Curbs on real corners ────────────────────────────────────────────────
  for (let i = 0; i < n; i += 2) {
    if (curvature(track, i) < 0.055) continue;
    const s = track.samples[i]!;
    for (const side of [1, -1]) {
      ctx.fillStyle = (i / 2) % 2 === 0 ? t.curbA : t.curbB;
      const o0 = side * (s.halfWidth - 2);
      const o1 = side * (s.halfWidth + 7);
      stripQuadRange(ctx, track, i, 2, o0, o1);
    }
  }

  // ── Start line ───────────────────────────────────────────────────────────
  const startIdx = track.checkpoints[0]!;
  for (let row = 0; row < 2; row++) {
    const i = (startIdx + row) % n;
    const s = track.samples[i]!;
    const cells = 8;
    for (let c = 0; c < cells; c++) {
      ctx.fillStyle = (c + row) % 2 === 0 ? '#f6f2e8' : '#232028';
      const w0 = -s.halfWidth + (c / cells) * s.halfWidth * 2;
      const w1 = -s.halfWidth + ((c + 1) / cells) * s.halfWidth * 2;
      stripQuad(ctx, track, i, w0, w1);
    }
  }

  // ── Boost pads ───────────────────────────────────────────────────────────
  for (const pad of track.boostPads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(Math.atan2(pad.dy, pad.dx));
    ctx.fillStyle = 'rgba(255, 178, 40, 0.92)';
    for (let c = 0; c < 3; c++) {
      const base = -pad.radius + c * pad.radius * 0.8;
      ctx.beginPath();
      ctx.moveTo(base, -pad.radius * 0.7);
      ctx.lineTo(base + pad.radius * 0.62, 0);
      ctx.lineTo(base, pad.radius * 0.7);
      ctx.lineTo(base + pad.radius * 0.3, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas, originX, originY, scale };
}

/** stripQuad across a run of `len` samples. */
function stripQuadRange(
  ctx: CanvasRenderingContext2D,
  track: Track,
  i: number,
  len: number,
  o0: number,
  o1: number,
): void {
  for (let k = 0; k < len; k++) stripQuad(ctx, track, (i + k) % track.samples.length, o0, o1);
}

/** Lighten (+) / darken (−) a #rrggbb color by `amt` (0–255 scale). */
function shade(hex: string, amt: number): string {
  const h = hex.replace('#', '');
  const c = (o: number): number =>
    Math.max(0, Math.min(255, parseInt(h.slice(o, o + 2), 16) + amt));
  return `rgb(${c(0)}, ${c(2)}, ${c(4)})`;
}
