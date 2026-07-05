import type { ReactNode } from 'react';
import type { PowerType } from '@parlour/games/secret-hitler/engine.js';

/** Hand-drawn-feel monoline glyphs for the four executive powers — kept in
 * the same single-stroke style as GameIcon so the fascist track reads as
 * part of the one visual system, not a bag of emoji. */

interface PowerIconProps {
  power: PowerType;
  size?: number;
  className?: string;
}

const paths: Record<PowerType, ReactNode> = {
  peek: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12c2.2-4 5.8-6.4 10-6.4S19.8 8 22 12c-2.2 4-5.8 6.4-10 6.4S4.2 16 2 12z" />
      <circle cx="12" cy="12" r="2.6" />
    </g>
  ),
  investigate: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.3 15.3 21 21" />
    </g>
  ),
  'special-election': (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v6M12 3l-3 3M12 3l3 3" />
      <path d="M4.5 12a7.5 7.5 0 1 0 3-6" />
    </g>
  ),
  execute: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v4M12 16v4M4 12h4M16 12h4" />
    </g>
  ),
};

export function PowerIcon({ power, size = 18, className }: PowerIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ display: 'block', flex: 'none' }}
    >
      {paths[power]}
    </svg>
  );
}
