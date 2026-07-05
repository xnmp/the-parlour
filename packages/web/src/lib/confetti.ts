/**
 * A one-shot canvas confetti burst — ~80 paper rectangles in parlour colors,
 * gravity + flutter, self-cleaning. No dependencies, no assets.
 */

const COLORS = ['#ffb938', '#ff5d73', '#3ecfa2', '#5b8cff', '#b07ef2', '#ffe066'];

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

export function fireConfetti(count = 80): void {
  if (typeof document === 'undefined') return;
  const reduce =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '9999',
  } satisfies Partial<CSSStyleDeclaration>);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.appendChild(canvas);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();

  const W = window.innerWidth;
  const flakes: Flake[] = Array.from({ length: count }, () => ({
    x: W * (0.2 + Math.random() * 0.6),
    y: -20 - Math.random() * 40,
    vx: (Math.random() - 0.5) * 6,
    vy: 2 + Math.random() * 4,
    w: 6 + Math.random() * 6,
    h: 9 + Math.random() * 8,
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    color: COLORS[(Math.random() * COLORS.length) | 0]!,
  }));

  const start = performance.now();
  const DURATION = 2600;

  const tick = (now: number): void => {
    const elapsed = now - start;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const f of flakes) {
      f.vy += 0.08; // gravity
      f.vx += Math.sin((now + f.y) * 0.002) * 0.08; // flutter
      f.x += f.vx;
      f.y += f.vy;
      f.rot += f.vr;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);
      ctx.globalAlpha = Math.max(0, 1 - elapsed / DURATION);
      ctx.fillStyle = f.color;
      ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
      ctx.restore();
    }
    if (elapsed < DURATION && flakes.some((f) => f.y < h + 40)) {
      requestAnimationFrame(tick);
    } else {
      window.removeEventListener('resize', resize);
      canvas.remove();
    }
  };

  window.addEventListener('resize', resize);
  requestAnimationFrame(tick);
}
