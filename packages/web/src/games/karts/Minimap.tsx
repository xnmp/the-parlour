import { useEffect, useRef } from 'react';
import type { View } from '@parlour/games/karts/engine.js';
import type { Track } from '@parlour/games/karts/track.js';
import { KART_COLORS } from './sprites.js';

const SIZE = 148;

/** Corner map: the circuit ribbon plus a living dot per kart. */
export function Minimap({ track, view, you }: { track: Track; view: View; you: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pathRef = useRef<{ id: string; canvas: HTMLCanvasElement } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pad = 12;
    const w = track.bounds.maxX - track.bounds.minX;
    const h = track.bounds.maxY - track.bounds.minY;
    const scale = (SIZE - pad * 2) / Math.max(w, h);
    const ox = pad + ((SIZE - pad * 2) - w * scale) / 2 - track.bounds.minX * scale;
    const oy = pad + ((SIZE - pad * 2) - h * scale) / 2 - track.bounds.minY * scale;
    const px = (x: number): number => x * scale + ox;
    const py = (y: number): number => y * scale + oy;

    // Bake the ribbon once per track.
    if (pathRef.current?.id !== track.id) {
      const base = document.createElement('canvas');
      base.width = SIZE * 2;
      base.height = SIZE * 2;
      const b = base.getContext('2d')!;
      b.scale(2, 2);
      b.lineCap = 'round';
      b.lineJoin = 'round';
      const trace = (): void => {
        b.beginPath();
        const n = track.samples.length;
        for (let i = 0; i <= n; i += 3) {
          const s = track.samples[i % n]!;
          if (i === 0) b.moveTo(px(s.x), py(s.y));
          else b.lineTo(px(s.x), py(s.y));
        }
      };
      trace();
      b.strokeStyle = 'rgba(20, 14, 28, 0.55)';
      b.lineWidth = 11;
      b.stroke();
      trace();
      b.strokeStyle = 'rgba(255, 250, 240, 0.92)';
      b.lineWidth = 7;
      b.stroke();
      // Start line notch.
      const s0 = track.samples[track.checkpoints[0]!]!;
      b.strokeStyle = '#33263f';
      b.lineWidth = 3;
      b.beginPath();
      b.moveTo(px(s0.x - s0.dy * 60), py(s0.y + s0.dx * 60));
      b.lineTo(px(s0.x + s0.dy * 60), py(s0.y - s0.dx * 60));
      b.stroke();
      pathRef.current = { id: track.id, canvas: base };
    }

    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(pathRef.current.canvas, 0, 0, SIZE, SIZE);

    for (const shell of view.shells) {
      ctx.fillStyle = shell.kind === 'green' ? '#2fae4e' : '#e0483e';
      ctx.beginPath();
      ctx.arc(px(shell.x), py(shell.y), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const sorted = [...view.karts].sort((a, b) => (a.id === you ? 1 : 0) - (b.id === you ? 1 : 0));
    for (const k of sorted) {
      const color = KART_COLORS[k.seat % KART_COLORS.length]!;
      const r = k.id === you ? 5.5 : 4;
      ctx.beginPath();
      ctx.arc(px(k.x), py(k.y), r, 0, Math.PI * 2);
      ctx.fillStyle = color.body;
      ctx.fill();
      ctx.lineWidth = k.id === you ? 2.5 : 1.5;
      ctx.strokeStyle = k.id === you ? '#fffaf0' : 'rgba(20,14,28,0.7)';
      ctx.stroke();
    }
  }, [track, view, you]);

  return (
    <canvas
      ref={canvasRef}
      width={SIZE}
      height={SIZE}
      className="karts__minimap"
      data-testid="karts-minimap"
      aria-hidden="true"
    />
  );
}
