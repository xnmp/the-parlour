import type { Track } from '@parlour/games/karts/track.js';

import type { Atlas, AtlasSprite } from './sprites.js';
import { KART_ANGLES, decorFor } from './sprites.js';
import type { BakedMap } from './texture.js';
import { MAP_SIZE, bakeTrack } from './texture.js';
import { createMapTexture, createProgram, rgb } from './webgl.js';

/**
 * The racing view: a WebGL "mode-7" pass (perspective ground sampled from the
 * baked track texture, plus a procedural sky with parallax hills, sun/moon
 * and stars — all in one fragment shader) under a 2D overlay canvas that
 * draws depth-sorted billboards (karts, boxes, shells, props), skid marks and
 * particles. HUD lives in the DOM above both.
 */

export interface Camera {
  x: number;
  y: number;
  yaw: number;
  /** Extra FOV while boosting (1 = none). */
  warp: number;
}

export interface SpriteInstance {
  x: number;
  y: number;
  sprite: AtlasSprite;
  /** World size of the sprite's cell width. */
  size: number;
  /** Extra rotation applied at draw time (spin-outs). */
  rotate?: number;
  alpha?: number;
  /** Vertical lift in world units (item boxes hover). */
  lift?: number;
  /** Optional glow drawn under the sprite. */
  glow?: AtlasSprite;
  glowSize?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number; // ms remaining
  maxLife: number;
  sprite: AtlasSprite;
  size: number;
  drag?: number;
}

interface Projected {
  sx: number;
  sy: number;
  scale: number;
  depth: number;
}

const HORIZON_FRAC = 0.6; // fraction of canvas height from the bottom
const CAM_HEIGHT = 132;
const NEAR_CLIP = 24;
const FAR_FOG = 2400;

const VS = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FS = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uCam;
uniform float uYaw;
uniform float uHorizon;   // px from bottom
uniform float uFocal;     // px
uniform float uCamH;
uniform sampler2D uMap;
uniform vec3 uMapRect;    // originX, originY, scale (world → texel)
uniform vec3 uBg;
uniform vec3 uFog;
uniform vec3 uSkyTop;
uniform vec3 uSkyBot;
uniform vec3 uHills;
uniform vec3 uHillsFar;
uniform float uNight;
uniform float uTime;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 fwd = vec2(cos(uYaw), sin(uYaw));
  vec2 rgt = vec2(-fwd.y, fwd.x);

  if (frag.y > uHorizon) {
    // ── Sky ──
    float t = clamp((frag.y - uHorizon) / (uRes.y - uHorizon), 0.0, 1.0);
    vec3 col = mix(uSkyBot, uSkyTop, pow(t, 0.8));

    // Sun / moon: fixed world azimuth, so it swings as you turn.
    float az = atan(fwd.y, fwd.x);
    float sunX = uRes.x * 0.5 + (sin(az - 0.9)) * uRes.x * 0.75;
    float sunY = uHorizon + (uRes.y - uHorizon) * 0.55;
    float d = distance(frag, vec2(sunX, sunY));
    float disc = smoothstep(26.0, 22.0, d);
    float halo = smoothstep(120.0, 0.0, d) * 0.35;
    vec3 sunCol = mix(vec3(1.0, 0.95, 0.8), vec3(0.92, 0.94, 1.0), uNight);
    col = mix(col, sunCol, clamp(disc + halo * (0.6 + 0.4 * uNight), 0.0, 1.0));

    // Stars at night.
    if (uNight > 0.5) {
      vec2 cell = floor(vec2(frag.x + az * 340.0, frag.y) / 3.0);
      float s = hash(cell);
      float tw = 0.75 + 0.25 * sin(uTime * 0.003 + s * 40.0);
      if (s > 0.994 && t > 0.12) col += vec3(0.8) * tw;
    }

    // Parallax hill silhouettes.
    float ph1 = (frag.x + az * uRes.x * 0.9);
    float h1 = uHorizon + (uRes.y - uHorizon) * (0.10 + 0.055 * sin(ph1 * 0.006) + 0.035 * sin(ph1 * 0.013 + 1.7));
    float ph2 = (frag.x + az * uRes.x * 1.6);
    float h2 = uHorizon + (uRes.y - uHorizon) * (0.17 + 0.075 * sin(ph2 * 0.004 + 3.0) + 0.03 * sin(ph2 * 0.011));
    if (frag.y < h2) col = mix(uHillsFar, col, 0.12);
    if (frag.y < h1) col = mix(uHills, col, 0.10);

    // Haze hugging the horizon.
    col = mix(uFog, col, smoothstep(0.0, 0.22, t));
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  // ── Ground (mode-7) ──
  float dy = max(uHorizon - frag.y, 1.0);
  float dist = uCamH * uFocal / dy;
  float lat = (frag.x - uRes.x * 0.5) * dist / uFocal;
  vec2 world = uCam + fwd * dist + rgt * lat;

  vec2 uv = (world - uMapRect.xy) * uMapRect.z / ${MAP_SIZE.toFixed(1)};
  vec3 col;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    float n = hash(floor(world / 40.0));
    col = uBg * (0.92 + 0.08 * n);
  } else {
    col = texture2D(uMap, uv).rgb;
  }

  float fog = smoothstep(${(FAR_FOG * 0.35).toFixed(1)}, ${FAR_FOG.toFixed(1)}, dist);
  col = mix(col, uFog, fog);
  // Gentle near-field vignette lighting so the foreground pops.
  col *= 1.0 + 0.06 * (1.0 - smoothstep(0.0, 500.0, dist)) - 0.10 * uNight * fog;
  gl_FragColor = vec4(col, 1.0);
}
`;

interface Uniforms {
  [k: string]: WebGLUniformLocation | null;
}

interface DecorProp {
  x: number;
  y: number;
  sprite: AtlasSprite;
  size: number;
}

export class KartsRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private uni: Uniforms = {};
  private mapTex: WebGLTexture | null = null;
  private baked: BakedMap | null = null;
  private trackId: string | null = null;
  private decorProps: DecorProp[] = [];
  readonly atlas: Atlas;
  private skids = new Map<string, { x: number; y: number; life: number }[]>();
  particles: Particle[] = [];

  constructor(glCanvas: HTMLCanvasElement, atlas: Atlas) {
    const gl =
      glCanvas.getContext('webgl', { antialias: true }) ??
      (glCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) throw new Error('webgl-unavailable');
    this.gl = gl;
    this.atlas = atlas;
    this.program = createProgram(gl, VS, FS);
    gl.useProgram(this.program);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const name of [
      'uRes',
      'uCam',
      'uYaw',
      'uHorizon',
      'uFocal',
      'uCamH',
      'uMap',
      'uMapRect',
      'uBg',
      'uFog',
      'uSkyTop',
      'uSkyBot',
      'uHills',
      'uHillsFar',
      'uNight',
      'uTime',
    ]) {
      this.uni[name] = gl.getUniformLocation(this.program, name);
    }
  }

  setTrack(track: Track): void {
    if (this.trackId === track.id) return;
    this.trackId = track.id;
    this.baked = bakeTrack(track);
    if (this.mapTex) this.gl.deleteTexture(this.mapTex);
    this.mapTex = createMapTexture(this.gl, this.baked.canvas);
    this.skids.clear();
    this.particles = [];

    // Roadside props: deterministic, beyond the wall so they never collide.
    this.decorProps = [];
    const kind = this.atlas.decor[decorFor(track.id)]!;
    const n = track.samples.length;
    const step = Math.max(18, Math.floor(n / 56));
    for (let i = 0; i < n; i += step) {
      const s = track.samples[i]!;
      const side = (i / step) % 2 === 0 ? 1 : -1;
      const o = side * (s.halfWidth + track.offroadWidth + 34 + (i % 3) * 16);
      this.decorProps.push({
        x: s.x - s.dy * o,
        y: s.y + s.dx * o,
        sprite: kind,
        size: 74,
      });
    }
  }

  /** Ground + sky pass. */
  renderGround(width: number, height: number, cam: Camera, track: Track, timeMs: number): void {
    const { gl } = this;
    if (!this.baked || !this.mapTex) return;
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    const horizon = height * HORIZON_FRAC;
    const focal = (height * 0.95) / cam.warp;
    gl.uniform2f(this.uni.uRes!, width, height);
    gl.uniform2f(this.uni.uCam!, cam.x, cam.y);
    gl.uniform1f(this.uni.uYaw!, cam.yaw);
    gl.uniform1f(this.uni.uHorizon!, horizon);
    gl.uniform1f(this.uni.uFocal!, focal);
    gl.uniform1f(this.uni.uCamH!, CAM_HEIGHT);
    gl.uniform3f(this.uni.uMapRect!, this.baked.originX, this.baked.originY, this.baked.scale);
    const t = track.theme;
    const set3 = (u: WebGLUniformLocation | null, hex: string): void => {
      const [r, g, b] = rgb(hex);
      gl.uniform3f(u, r, g, b);
    };
    set3(this.uni.uBg!, t.grass);
    set3(this.uni.uFog!, t.fog);
    set3(this.uni.uSkyTop!, t.skyTop);
    set3(this.uni.uSkyBot!, t.skyBottom);
    set3(this.uni.uHills!, t.hills);
    set3(this.uni.uHillsFar!, t.hillsFar);
    gl.uniform1f(this.uni.uNight!, t.night ? 1 : 0);
    gl.uniform1f(this.uni.uTime!, timeMs);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mapTex);
    gl.uniform1i(this.uni.uMap!, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** World → screen for the overlay. Returns null when behind the camera. */
  project(width: number, height: number, cam: Camera, wx: number, wy: number): Projected | null {
    const fwdX = Math.cos(cam.yaw);
    const fwdY = Math.sin(cam.yaw);
    const relX = wx - cam.x;
    const relY = wy - cam.y;
    const depth = relX * fwdX + relY * fwdY;
    if (depth < NEAR_CLIP) return null;
    const lat = relX * -fwdY + relY * fwdX;
    const horizon = height * HORIZON_FRAC;
    const focal = (height * 0.95) / cam.warp;
    const sx = width / 2 + (lat * focal) / depth;
    const syFromHorizon = (CAM_HEIGHT * focal) / depth;
    const sy = height - horizon + syFromHorizon; // canvas y grows downward
    return { sx, sy, scale: focal / depth, depth };
  }

  addSkid(id: string, x: number, y: number): void {
    let arr = this.skids.get(id);
    if (!arr) {
      arr = [];
      this.skids.set(id, arr);
    }
    arr.push({ x, y, life: 2600 });
    if (arr.length > 90) arr.shift();
  }

  spawnParticles(
    x: number,
    y: number,
    sprite: AtlasSprite,
    count: number,
    speed: number,
    size: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 380 + Math.random() * 300,
        maxLife: 680,
        sprite,
        size,
        drag: 0.9,
      });
    }
  }

  /** Overlay pass: skids, billboards (sorted far→near), particles. */
  renderOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cam: Camera,
    sprites: SpriteInstance[],
    dtMs: number,
  ): void {
    ctx.clearRect(0, 0, width, height);

    // Skid marks (ground-plane ribbons).
    ctx.lineCap = 'round';
    for (const arr of this.skids.values()) {
      for (let i = arr.length - 1; i >= 0; i--) {
        arr[i]!.life -= dtMs;
        if (arr[i]!.life <= 0) arr.splice(i, 1);
      }
      for (let i = 1; i < arr.length; i++) {
        const a = arr[i - 1]!;
        const b = arr[i]!;
        if (Math.hypot(b.x - a.x, b.y - a.y) > 40) continue; // separate drift episodes
        const pa = this.project(width, height, cam, a.x, a.y);
        const pb = this.project(width, height, cam, b.x, b.y);
        if (!pa || !pb) continue;
        ctx.strokeStyle = `rgba(30, 24, 34, ${(0.30 * b.life) / 2600})`;
        ctx.lineWidth = Math.max(1, 7 * pb.scale);
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
      }
    }

    // Billboards.
    const drawList: { p: Projected; s: SpriteInstance }[] = [];
    for (const s of sprites) {
      const p = this.project(width, height, cam, s.x, s.y);
      if (p && p.sx > -160 && p.sx < width + 160) drawList.push({ p, s });
    }
    drawList.sort((a, b) => b.p.depth - a.p.depth);
    for (const { p, s } of drawList) {
      const px = s.size * p.scale;
      if (px < 2) continue;
      const lift = (s.lift ?? 0) * p.scale;
      ctx.save();
      ctx.globalAlpha = s.alpha ?? 1;
      // Contact shadow.
      ctx.fillStyle = 'rgba(20, 14, 28, 0.30)';
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, px * 0.34, px * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      if (s.glow) {
        const gs = (s.glowSize ?? s.size * 1.6) * p.scale;
        ctx.drawImage(
          this.atlas.canvas,
          s.glow.x,
          s.glow.y,
          s.glow.w,
          s.glow.h,
          p.sx - gs / 2,
          p.sy - lift - gs / 2 - px * 0.3,
          gs,
          gs,
        );
      }
      ctx.translate(p.sx, p.sy - lift - px * 0.28);
      if (s.rotate) ctx.rotate(s.rotate);
      ctx.drawImage(
        this.atlas.canvas,
        s.sprite.x,
        s.sprite.y,
        s.sprite.w,
        s.sprite.h,
        -px / 2,
        -px / 2,
        px,
        px,
      );
      ctx.restore();
    }

    // Particles.
    const dt = dtMs / 1000;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]!;
      pt.life -= dtMs;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.drag) {
        pt.vx *= Math.pow(pt.drag, dtMs / 16);
        pt.vy *= Math.pow(pt.drag, dtMs / 16);
      }
      const p = this.project(width, height, cam, pt.x, pt.y);
      if (!p) continue;
      const px = pt.size * p.scale;
      ctx.globalAlpha = Math.min(1, pt.life / (pt.maxLife * 0.5));
      ctx.drawImage(
        this.atlas.canvas,
        pt.sprite.x,
        pt.sprite.y,
        pt.sprite.w,
        pt.sprite.h,
        p.sx - px / 2,
        p.sy - px / 2,
        px,
        px,
      );
    }
    ctx.globalAlpha = 1;
  }

  get decor(): readonly DecorProp[] {
    return this.decorProps;
  }
}

/** Sprite frame for a kart seen from `heading` by a camera at `yaw`. */
export function kartAngleIndex(heading: number, yaw: number): number {
  const rel = heading - yaw;
  const idx = Math.round((rel / (Math.PI * 2)) * KART_ANGLES) % KART_ANGLES;
  return ((idx % KART_ANGLES) + KART_ANGLES) % KART_ANGLES;
}
