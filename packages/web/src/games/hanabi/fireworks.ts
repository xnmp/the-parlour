/**
 * A one-shot canvas particle burst, launched from a specific stack tile when
 * its firework completes. Localized (not full-viewport) — it's the stack's
 * own small celebration, not a screen-wide event. Self-cleaning, no deps.
 *
 * Under `prefers-reduced-motion`, no particles are spawned at all; instead
 * the container gets a brief static glow class, per the design bar's
 * "fireworks become a gentle glow" rule.
 */

const GLOW_CLASS = 'hb-stack--glow';
const GLOW_MS = 900;
const BURST_MS = 900;
const PARTICLE_COUNT = 26;

interface Particle {
  vx: number;
  vy: number;
  r: number;
}

/** Exported so callers (e.g. EndScreen's volley) can skip motion entirely, not just fall back to a glow. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Launches the burst anchored on `container` (which must be positioned —
 * `position: relative` — so the canvas overlay lines up). Returns a cleanup
 * function: call it to cancel early (e.g. on unmount); it also fires once
 * naturally when the animation finishes.
 */
export function launchFirework(container: HTMLElement, colorHex: string, onDone: () => void): () => void {
  if (typeof document === 'undefined') {
    onDone();
    return () => {};
  }

  if (prefersReducedMotion()) {
    container.classList.add(GLOW_CLASS);
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      container.classList.remove(GLOW_CLASS);
      onDone();
    };
    const timer = setTimeout(finish, GLOW_MS);
    return () => {
      clearTimeout(timer);
      finish();
    };
  }

  const rect = container.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height, 40) * 3;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: `${size}px`,
    height: `${size}px`,
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'none',
    zIndex: '5',
  } satisfies Partial<CSSStyleDeclaration>);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    onDone();
    return () => {};
  }
  container.appendChild(canvas);

  const dpr = Math.min(typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1, 2);
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cx = size / 2;
  const cy = size / 2;
  const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const angle = (Math.PI * 2 * i) / PARTICLE_COUNT + (Math.random() - 0.5) * 0.35;
    const speed = size * (0.1 + Math.random() * 0.09);
    return {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: 1.6 + Math.random() * 2,
    };
  });

  const start = performance.now();
  let raf = 0;
  let finished = false;

  const cleanup = (): void => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    canvas.remove();
    onDone();
  };

  const tick = (now: number): void => {
    const k = (now - start) / BURST_MS;
    if (k >= 1) {
      cleanup();
      return;
    }
    ctx.clearRect(0, 0, size, size);
    const fade = 1 - k;
    for (const p of particles) {
      const x = cx + p.vx * k;
      const y = cy + p.vy * k + 70 * k * k; // gentle gravity arc
      ctx.beginPath();
      ctx.globalAlpha = Math.max(fade, 0);
      ctx.fillStyle = colorHex;
      ctx.arc(x, y, Math.max(p.r * fade, 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    // A bright flash core in the first moments sells the "launch". A cream
    // core alone washes out against the light mint felt it bursts over, so a
    // thin dark rim grounds it against any surface (light or dark).
    if (k < 0.22) {
      const flashAlpha = (0.22 - k) / 0.22;
      ctx.beginPath();
      ctx.globalAlpha = flashAlpha;
      ctx.fillStyle = '#fff6df';
      ctx.arc(cx, cy, size * 0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = flashAlpha * 0.4;
      ctx.lineWidth = Math.max(1, size * 0.004);
      ctx.strokeStyle = 'rgba(51, 38, 63, 0.5)';
      ctx.stroke();
    }
    raf = requestAnimationFrame(tick);
  };

  raf = requestAnimationFrame(tick);
  return cleanup;
}
