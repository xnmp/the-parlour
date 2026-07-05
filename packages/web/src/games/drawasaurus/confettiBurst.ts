/**
 * A one-shot confetti burst anchored on a specific DOM element (the guess
 * box's chat feed) rather than the full viewport — the "guessed-it" moment
 * is that line's own small celebration, per docs/DESIGN-BAR.md's drawasaurus
 * flourish. Mirrors the style of `lib/confetti.ts` / hanabi's
 * `launchFirework`: pure canvas, self-cleaning, no dependencies.
 *
 * Under `prefers-reduced-motion`, no particles spawn — the caller should
 * still rely on the line's own (non-motion) success styling to acknowledge
 * the guess.
 */

// Same candy set as lib/confetti.ts (brass/coral/teal/cobalt/grape/lemon) so
// the two confetti bursts read as one visual language.
const COLORS = ['#ffb938', '#ff5d73', '#3ecfa2', '#5b8cff', '#b07ef2', '#ffe066'];
const PARTICLE_COUNT = 46;
const DURATION_MS = 900;

interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  color: string;
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Launches the burst anchored on `container` (must be `position: relative`
 * so the overlay lines up). No-ops quietly if the container isn't on screen
 * yet, or under reduced motion.
 */
export function fireGuessConfetti(container: HTMLElement): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) return;

  const rect = container.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '5',
  } satisfies Partial<CSSStyleDeclaration>);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  container.appendChild(canvas);

  const dpr = Math.min(typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width;
  const flakes: Flake[] = Array.from({ length: PARTICLE_COUNT }, () => ({
    x: w * (0.15 + Math.random() * 0.7),
    y: 8,
    vx: (Math.random() - 0.5) * 5,
    vy: -3 - Math.random() * 3,
    w: 4 + Math.random() * 4,
    h: 6 + Math.random() * 5,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.35,
    color: COLORS[(Math.random() * COLORS.length) | 0]!,
  }));

  const start = performance.now();
  let raf = 0;

  const cleanup = (): void => {
    cancelAnimationFrame(raf);
    canvas.remove();
  };

  const tick = (now: number): void => {
    const elapsed = now - start;
    if (elapsed >= DURATION_MS) {
      cleanup();
      return;
    }
    ctx.clearRect(0, 0, rect.width, rect.height);
    const fade = 1 - elapsed / DURATION_MS;
    for (const f of flakes) {
      f.vy += 0.15; // gravity
      f.x += f.vx;
      f.y += f.vy;
      f.rot += f.vr;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.globalAlpha = Math.max(fade, 0);
      ctx.fillStyle = f.color;
      ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      ctx.restore();
    }
    raf = requestAnimationFrame(tick);
  };

  raf = requestAnimationFrame(tick);
}
