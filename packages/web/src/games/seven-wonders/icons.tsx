/**
 * Hand-drawn SVG icon set for 7 Wonders — no emoji, no unicode glyphs. One
 * cohesive "gem token" silhouette for the seven resources (distinguished by
 * colour + a letter tag elsewhere, colourblind-safe), plus effect marks.
 */

import type { Resource, Science } from '@parlour/games/seven-wonders/cards.js';

/** Fixed resource fills — warm, distinct, and harmonious with the parlour palette. */
export const RESOURCE_FILL: Record<Resource, string> = {
  wood: '#6f8a3c',
  stone: '#8f96a0',
  ore: '#535c68',
  clay: '#b85c39',
  glass: '#57a6b8',
  papyrus: '#d0be7f',
  loom: '#b479ad',
};

interface IconProps {
  size?: number;
  className?: string;
}

/** A cut-gem resource token; the facet highlight gives it depth. */
export function ResourceIcon({ resource, size = 16, className }: IconProps & { resource: Resource }) {
  const fill = RESOURCE_FILL[resource];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      className={className}
      aria-hidden="true"
      style={{ display: 'block', flex: 'none' }}
    >
      <path d="M10 1.5 18 8 10 18.5 2 8Z" fill={fill} stroke="rgba(0,0,0,0.35)" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M10 1.5 18 8H2Z" fill="rgba(255,255,255,0.28)" />
      <path d="M10 1.5 6 8l4 10.5L14 8Z" fill="rgba(255,255,255,0.12)" />
    </svg>
  );
}

/** A brass coin. */
export function CoinIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <circle cx="10" cy="10" r="8.5" fill="var(--brass)" stroke="var(--brass-deep)" strokeWidth="1" />
      <circle cx="10" cy="10" r="5.5" fill="none" stroke="var(--brass-deep)" strokeWidth="0.9" opacity="0.7" />
      <path d="M10 6.2v7.6M7.4 8.1h3.2a1.6 1.6 0 0 1 0 3.2H8" fill="none" stroke="var(--brass-deep)" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

/** A heraldic shield (military strength). */
export function ShieldIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <path
        d="M10 1.6 17 4v6.4c0 4.4-3.3 6.9-7 8.4-3.7-1.5-7-4-7-8.4V4Z"
        fill="var(--coral)"
        stroke="rgba(0,0,0,0.35)"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d="M10 1.6 17 4v6.4c0 4.4-3.3 6.9-7 8.4Z" fill="rgba(0,0,0,0.14)" />
      <path d="M10 5.5v9" stroke="rgba(255,255,255,0.5)" strokeWidth="1" strokeLinecap="round" />
      <path d="M5.5 8h9" stroke="rgba(255,255,255,0.5)" strokeWidth="1" strokeLinecap="round" />
    </svg>
  );
}

/** A laurel-star victory point mark. */
export function VpIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <path
        d="M10 2.2 12.2 7l5.3.5-4 3.5 1.2 5.2L10 13.9 5.3 16.2l1.2-5.2-4-3.5L7.8 7Z"
        fill="var(--brass)"
        stroke="var(--brass-deep)"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Science symbol: compass, gear, or tablet — three distinct outlines. */
export function ScienceIcon({ science, size = 16, className }: IconProps & { science: Science }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 20 20',
    className,
    'aria-hidden': true as const,
    style: { display: 'block', flex: 'none' as const },
  };
  const stroke = 'var(--teal)';
  if (science === 'compass') {
    return (
      <svg {...common}>
        <circle cx="10" cy="10" r="7.5" fill="none" stroke={stroke} strokeWidth="1.4" />
        <path d="M10 5.5 12 10l-2 4.5L8 10Z" fill={stroke} />
        <circle cx="10" cy="10" r="1.2" fill="var(--ink)" />
      </svg>
    );
  }
  if (science === 'gear') {
    return (
      <svg {...common}>
        <path
          d="M10 2.2 11 4.4 13.3 4l.2 2.4 2.2 1-.9 2.2 1.6 1.8-1.9 1.5.3 2.4-2.4-.2-1.2 2.1-2-1.4-2 1.4-1.2-2.1-2.4.2.3-2.4L1.5 12l1.6-1.8-.9-2.2 2.2-1L4.7 4 7 4.4 8 2.2Z"
          fill="none"
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <circle cx="10" cy="10" r="2.4" fill="none" stroke={stroke} strokeWidth="1.3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="3.5" y="2.5" width="13" height="15" rx="1.6" fill="none" stroke={stroke} strokeWidth="1.4" />
      <path d="M6 6.5h8M6 9.5h8M6 12.5h5" stroke={stroke} strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** Two interlocking links — the free "chain" build. */
export function ChainIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <rect x="2.5" y="6.5" width="9" height="7" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <rect x="8.5" y="6.5" width="9" height="7" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/** A three-point crown for the winner. */
export function CrownIcon({ size = 18, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 20" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <path
        d="M2.5 6 6.5 11 12 4l5.5 7 4-5 .9 10.5H1.6Z"
        fill="var(--brass)"
        stroke="var(--brass-deep)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle cx="2.5" cy="6" r="1.6" fill="var(--brass)" stroke="var(--brass-deep)" strokeWidth="0.8" />
      <circle cx="21.5" cy="6" r="1.6" fill="var(--brass)" stroke="var(--brass-deep)" strokeWidth="0.8" />
      <circle cx="12" cy="3.6" r="1.7" fill="var(--brass)" stroke="var(--brass-deep)" strokeWidth="0.8" />
    </svg>
  );
}

/** A stepped monument — a wonder / wonder stage. */
export function WonderIcon({ size = 16, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <path d="M10 2 17 16H3Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6.7 9h6.6M5.1 12.5h9.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** A curved sweeping arrow used for the pass-direction indicator. */
export function PassArrow({ size = 22, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" style={{ display: 'block', flex: 'none' }}>
      <path d="M4 12a8 8 0 0 1 14-5.3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M18 3v4h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
