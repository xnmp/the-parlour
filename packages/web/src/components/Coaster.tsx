import type { ReactElement } from 'react';
import { hashString } from '../lib/hash';

/**
 * A deterministic "coaster" avatar for a name: hash → one of six geometric
 * motifs and one of six accent inks. Same name always yields the same coaster.
 */

const MOTIFS = ['ring', 'diamond', 'scallop', 'star', 'moon', 'key'] as const;
type Motif = (typeof MOTIFS)[number];

const INKS = ['#ffb938', '#ff5d73', '#3ecfa2', '#5b8cff', '#b07ef2', '#ff9f43'] as const;

function motifPaint(motif: Motif, color: string): ReactElement {
  switch (motif) {
    case 'ring':
      return <circle cx="24" cy="24" r="10" fill="none" stroke={color} strokeWidth="3" />;
    case 'diamond':
      return (
        <rect
          x="15"
          y="15"
          width="18"
          height="18"
          rx="2"
          fill="none"
          stroke={color}
          strokeWidth="3"
          transform="rotate(45 24 24)"
        />
      );
    case 'scallop':
      return (
        <path
          d="M14 27a10 10 0 0 1 20 0"
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
        />
      );
    case 'star':
      return (
        <path
          d="M24 13l3.2 6.9 7.6.9-5.6 5.1 1.5 7.5L24 30l-6.7 3.4 1.5-7.5-5.6-5.1 7.6-.9z"
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      );
    case 'moon':
      return (
        <path
          d="M29 15a10 10 0 1 0 0 18 8 8 0 0 1 0-18z"
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      );
    case 'key':
      return (
        <g fill="none" stroke={color} strokeWidth="3" strokeLinecap="round">
          <circle cx="20" cy="20" r="6" />
          <path d="M24 24l8 8M29 29l3-3M32 32l3-3" />
        </g>
      );
  }
}

interface CoasterProps {
  name: string;
  size?: number;
  className?: string;
}

export function Coaster({ name, size = 32, className }: CoasterProps) {
  const h = hashString(name || '⁂');
  // Unsigned shifts (`>>>`): `hashString` returns a full 32-bit unsigned int,
  // so a plain signed `>>` turned any hash with the high bit set negative —
  // `negative % INKS.length` is negative, indexing off the end to `undefined`,
  // which dropped the motif's stroke entirely (the "empty ring" bug). `>>>`
  // keeps the value non-negative so every name gets a real motif + colour.
  const motif = MOTIFS[h % MOTIFS.length]!;
  const color = INKS[(h >>> 3) % INKS.length]!;
  const rot = ((h >>> 6) % 7) - 3; // -3°..+3°, hand-set feel
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label={`${name} coaster`}
      style={{ display: 'block', flex: 'none' }}
    >
      {/* Disc carries a faint wash of the motif's own hue so each coaster
          reads as colourful, not a grey token. */}
      <circle
        cx="24"
        cy="24"
        r="22"
        stroke="var(--hair-strong)"
        style={{ fill: `color-mix(in srgb, ${color} 16%, var(--ink-3))` }}
      />
      <g transform={`rotate(${rot} 24 24)`}>{motifPaint(motif, color)}</g>
    </svg>
  );
}
