import { DRIVERS } from '@parlour/games/karts/drivers.js';
import type { KartView, View } from '@parlour/games/karts/engine.js';
import type { DriverStats, KartBody, KartInput } from '@parlour/games/karts/physics.js';
import { NEUTRAL_STATS, stepKart } from '@parlour/games/karts/physics.js';
import type { Track } from '@parlour/games/karts/track.js';
import { nearestSampleIndex, wrapAngle } from '@parlour/games/karts/track.js';

/**
 * Client-side motion: your kart is *predicted* by running the same pure
 * physics the server runs, fed by your live inputs, and gently pulled toward
 * a server "ghost" every frame (snap on big divergence — shell hits,
 * teleports). Everyone else is interpolated ~120ms behind the newest
 * snapshot, which is glass-smooth at the server's 20Hz broadcast rate.
 */

export interface Pose {
  x: number;
  y: number;
  heading: number;
  speed: number;
}

interface Snapshot {
  t: number; // performance.now() at arrival
  view: View;
}

const INTERP_DELAY_MS = 120;
const SNAP_DIST = 90;
const CORRECT_RATE = 3.2; // 1/s pull toward the server ghost

function bodyFromView(k: KartView, track: Track, driftCharge: number): KartBody {
  return {
    x: k.x,
    y: k.y,
    heading: k.heading,
    speed: k.speed,
    driftDir: k.driftDir,
    driftCharge,
    boostMs: k.boostMs,
    spinMs: k.spinMs,
    starMs: k.starMs,
    shrinkMs: k.shrinkMs,
    offroad: k.offroad,
    trackIdx: nearestSampleIndex(track, k.x, k.y),
  };
}

const lerpAngle = (a: number, b: number, t: number): number => a + wrapAngle(b - a) * t;

export class ClientSim {
  private readonly track: Track;
  private readonly you: string | null;
  private snaps: Snapshot[] = [];
  private predicted: KartBody | null = null;
  private ghost: KartBody | null = null;

  constructor(track: Track, you: string | null) {
    this.track = track;
    this.you = you;
  }

  get latest(): View | null {
    return this.snaps[this.snaps.length - 1]?.view ?? null;
  }

  onView(view: View, t: number): void {
    this.snaps.push({ t, view });
    if (this.snaps.length > 8) this.snaps.shift();
    if (!this.you) return;
    const mine = view.karts.find((k) => k.id === this.you);
    if (!mine) return;

    const server = bodyFromView(mine, this.track, this.predicted?.driftCharge ?? 0);
    // No local authority before GO, after the flag, mid-fall, or with no
    // prediction yet — the server owns those beats outright.
    if (view.msToGo > 0 || mine.finished || mine.fallMs > 0 || !this.predicted) {
      this.predicted = server;
      this.ghost = server;
      return;
    }
    this.ghost = server;
    const err = Math.hypot(this.predicted.x - server.x, this.predicted.y - server.y);
    const spunOnServer = server.spinMs > 0 && this.predicted.spinMs <= 0;
    if (err > SNAP_DIST || spunOnServer) {
      this.predicted = server;
    } else {
      // Adopt authoritative timers/effects, keep the predicted pose.
      this.predicted = {
        ...this.predicted,
        boostMs: server.boostMs,
        spinMs: server.spinMs,
        starMs: server.starMs,
        shrinkMs: server.shrinkMs,
      };
    }
  }

  /** Advance your kart one render frame. */
  stepSelf(input: KartInput, dtMs: number): void {
    if (!this.predicted || !this.ghost) return;
    const view = this.latest;
    if (!view || view.msToGo > 0) return;
    const mine = this.you ? view.karts.find((k) => k.id === this.you) : undefined;
    if (!mine || mine.finished || mine.fallMs > 0) return;

    // Mirror the server's handling model exactly, driver class included.
    const stats: DriverStats = DRIVERS[mine.driver] ?? NEUTRAL_STATS;
    const dt = Math.min(dtMs, 50);
    this.predicted = stepKart(this.predicted, input, this.track, dt, stats).body;
    this.ghost = stepKart(this.ghost, input, this.track, dt, stats).body;
    const pull = 1 - Math.exp(-CORRECT_RATE * (dt / 1000));
    this.predicted = {
      ...this.predicted,
      x: this.predicted.x + (this.ghost.x - this.predicted.x) * pull,
      y: this.predicted.y + (this.ghost.y - this.predicted.y) * pull,
      heading: lerpAngle(this.predicted.heading, this.ghost.heading, pull * 0.6),
    };
  }

  /** Your kart's render pose (predicted), if you're racing. */
  selfPose(): (Pose & { body: KartBody }) | null {
    if (!this.predicted) return null;
    return {
      x: this.predicted.x,
      y: this.predicted.y,
      heading: this.predicted.heading,
      speed: this.predicted.speed,
      body: this.predicted,
    };
  }

  /** Interpolated pose for any other kart. */
  kartPose(id: string, now: number): Pose | null {
    const rt = now - INTERP_DELAY_MS;
    const { s0, s1 } = this.around(rt);
    if (!s1) return null;
    const k1 = s1.view.karts.find((k) => k.id === id);
    if (!k1) return null;
    const k0 = s0?.view.karts.find((k) => k.id === id);
    if (!s0 || !k0 || s1.t === s0.t) return { x: k1.x, y: k1.y, heading: k1.heading, speed: k1.speed };
    const t = Math.max(0, Math.min(1.25, (rt - s0.t) / (s1.t - s0.t))); // mild extrapolation
    return {
      x: k0.x + (k1.x - k0.x) * t,
      y: k0.y + (k1.y - k0.y) * t,
      heading: lerpAngle(k0.heading, k1.heading, t),
      speed: k0.speed + (k1.speed - k0.speed) * t,
    };
  }

  /** Interpolated shell positions from the two snapshots around render time. */
  shellPoses(now: number): { id: number; kind: 'green' | 'red' | 'blue'; x: number; y: number }[] {
    const rt = now - INTERP_DELAY_MS;
    const { s0, s1 } = this.around(rt);
    if (!s1) return [];
    return s1.view.shells.map((sh) => {
      const prev = s0?.view.shells.find((p) => p.id === sh.id);
      if (!s0 || !prev || s1.t === s0.t) return { id: sh.id, kind: sh.kind, x: sh.x, y: sh.y };
      const t = Math.max(0, Math.min(1.25, (rt - s0.t) / (s1.t - s0.t)));
      return {
        id: sh.id,
        kind: sh.kind,
        x: prev.x + (sh.x - prev.x) * t,
        y: prev.y + (sh.y - prev.y) * t,
      };
    });
  }

  private around(rt: number): { s0: Snapshot | null; s1: Snapshot | null } {
    if (this.snaps.length === 0) return { s0: null, s1: null };
    let s0: Snapshot | null = null;
    let s1: Snapshot | null = this.snaps[this.snaps.length - 1]!;
    for (let i = this.snaps.length - 1; i >= 0; i--) {
      if (this.snaps[i]!.t <= rt) {
        s0 = this.snaps[i]!;
        s1 = this.snaps[Math.min(i + 1, this.snaps.length - 1)]!;
        break;
      }
    }
    if (!s0) {
      s0 = this.snaps[0]!;
      s1 = this.snaps[Math.min(1, this.snaps.length - 1)]!;
    }
    return { s0, s1 };
  }
}
