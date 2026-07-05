import { pieceSvgMarkup } from './pieceGlyphData';
import type { PieceColor, PieceType } from './pieceGlyphData';

/**
 * The bughouse flourish: when a capture pockets a piece for the capturing
 * player's partner, a ghost of that piece visually flies from the square it
 * was captured on to the receiving player's pocket badge. Pure DOM + the Web
 * Animations API — no library, no React state, self-cleaning (mirrors the
 * style of `lib/confetti.ts`).
 *
 * No-ops quietly whenever an endpoint isn't on screen, or under
 * prefers-reduced-motion (the pocket's own count still updates instantly).
 */
export function flyPieceToPocket(
  fromEl: Element,
  toEl: Element,
  piece: PieceType,
  color: PieceColor,
): void {
  if (typeof document === 'undefined') return;
  const reduce =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  const fromRect = fromEl.getBoundingClientRect();
  const toRect = toEl.getBoundingClientRect();
  if (fromRect.width === 0 || toRect.width === 0) return;

  const size = Math.max(20, Math.min(fromRect.width, fromRect.height) * 0.9);
  const ghost = document.createElement('div');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.innerHTML = pieceSvgMarkup(piece, color, size);
  Object.assign(ghost.style, {
    position: 'fixed',
    left: `${fromRect.left + fromRect.width / 2 - size / 2}px`,
    top: `${fromRect.top + fromRect.height / 2 - size / 2}px`,
    pointerEvents: 'none',
    zIndex: '9999',
    filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.5))',
  } satisfies Partial<CSSStyleDeclaration>);
  document.body.appendChild(ghost);

  const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
  const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);

  const anim = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      {
        transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 28}px) scale(0.8)`,
        opacity: 1,
        offset: 0.55,
      },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0 },
    ],
    { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1.1)' },
  );
  const cleanup = () => ghost.remove();
  anim.addEventListener('finish', cleanup);
  anim.addEventListener('cancel', cleanup);
}
