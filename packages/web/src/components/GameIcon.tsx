import type { GameId } from '@parlour/shared';
import type { ReactElement } from 'react';

/**
 * Hand-drawn-feel game marks: 2px paper stroke, sub-elements nudged 1–3° so
 * nothing sits perfectly square. One per GameId.
 */

const S = {
  fill: 'none',
  stroke: 'var(--paper)',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const glyphs: Record<GameId, ReactElement> = {
  codenames: (
    <g transform="rotate(1 24 24)">
      <rect x="8" y="10" width="10" height="8" rx="1.5" />
      <rect x="20" y="10" width="10" height="8" rx="1.5" transform="rotate(-2 25 14)" />
      <rect x="32" y="10" width="8" height="8" rx="1.5" />
      <rect x="8" y="21" width="10" height="8" rx="1.5" fill="var(--coral)" stroke="var(--coral)" />
      <rect x="20" y="21" width="10" height="8" rx="1.5" transform="rotate(2 25 25)" />
      <rect x="32" y="21" width="8" height="8" rx="1.5" />
      <rect x="8" y="32" width="10" height="8" rx="1.5" />
      <rect x="20" y="32" width="10" height="8" rx="1.5" transform="rotate(-1 25 36)" />
      <rect x="32" y="32" width="8" height="8" rx="1.5" fill="var(--teal)" stroke="var(--teal)" />
    </g>
  ),
  drawasaurus: (
    <g>
      <path d="M12 34c4-10 8 6 12-2s7-9 12-4" transform="rotate(-2 24 30)" />
      <path d="M30 14l8 8-14 14-9 2 2-9z" transform="rotate(2 30 20)" />
      <path d="M28 16l6 6" />
    </g>
  ),
  chess: (
    <g transform="rotate(1 24 24)">
      <path d="M15 12v5h3v-3h4v3h4v-3h4v3h3v-5" transform="translate(0 0)" />
      <path d="M15 17l3 4v10h12V21l3-4" />
      <path d="M16 31h16l2 6H14z" />
    </g>
  ),
  chess4: (
    <g transform="rotate(2 24 24)">
      <path d="M18 8h12v10h10v12H30v10H18V30H8V18h10z" />
      <path d="M18 18h12v12H18z" fill="var(--felt)" stroke="var(--paper)" />
    </g>
  ),
  bughouse: (
    <g>
      <rect x="7" y="12" width="17" height="17" rx="1.5" transform="rotate(-3 15 20)" />
      <rect x="25" y="20" width="17" height="17" rx="1.5" transform="rotate(3 33 28)" />
      <path d="M24 18l4 4-4 4" />
    </g>
  ),
  gartic: (
    <g>
      <path d="M10 12h28a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H22l-8 6v-6h-4a3 3 0 0 1-3-3V15a3 3 0 0 1 3-3z" />
      <path d="M15 24c3-6 6 4 9-1s6-4 9 0" transform="rotate(-1 24 22)" />
    </g>
  ),
  werewolf: (
    <g>
      <path d="M32 10a13 13 0 1 0 6 17 10 10 0 0 1-6-17z" transform="rotate(-2 26 24)" />
      <circle cx="19" cy="24" r="1.4" fill="var(--paper)" />
      <circle cx="26" cy="24" r="1.4" fill="var(--paper)" />
    </g>
  ),
  'secret-hitler': (
    <g transform="rotate(-2 24 24)">
      <path d="M17 26V13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v13" />
      <path d="M11 26h26v3a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z" />
      <path d="M17 21h14" />
    </g>
  ),
  tetris: (
    <g transform="rotate(2 24 24)">
      <rect x="12" y="14" width="10" height="10" />
      <rect x="22" y="14" width="10" height="10" />
      <rect x="22" y="24" width="10" height="10" />
      <rect x="32" y="24" width="10" height="10" transform="rotate(1 37 29)" />
    </g>
  ),
  hanabi: (
    <g transform="rotate(1 24 24)">
      <circle cx="24" cy="24" r="2" fill="var(--brass)" stroke="var(--brass)" />
      <path d="M24 24V9M24 24l11-11M24 24h15M24 24l11 11M24 24v15M24 24L13 35M24 24H9M24 24L13 13" />
      <circle cx="24" cy="7" r="1.3" fill="var(--paper)" />
      <circle cx="41" cy="24" r="1.3" fill="var(--paper)" />
      <circle cx="24" cy="41" r="1.3" fill="var(--paper)" />
      <circle cx="7" cy="24" r="1.3" fill="var(--paper)" />
    </g>
  ),
  'seven-wonders': (
    <g transform="rotate(-1 24 24)">
      <path d="M24 9L40 38H8z" />
      <path d="M17 26h14" />
      <path d="M13 32h22" />
      <path d="M24 9v29" />
    </g>
  ),
  karts: (
    <g transform="rotate(-2 24 24)">
      <path d="M14 10v26" />
      <path d="M14 10h20l-4 5 4 5H14" />
      <path d="M18 12.5h4v5h-4zM26 12.5h4v5h-4z" fill="var(--paper)" stroke="none" opacity="0.85" />
      <path d="M10 38c4-3 8 3 12 0s8 3 12 0" transform="rotate(2 24 38)" />
    </g>
  ),
};

interface GameIconProps {
  gameId: GameId;
  size?: number;
  className?: string;
}

export function GameIcon({ gameId, size = 40, className }: GameIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ display: 'block', flex: 'none' }}
      {...S}
    >
      {glyphs[gameId]}
    </svg>
  );
}
