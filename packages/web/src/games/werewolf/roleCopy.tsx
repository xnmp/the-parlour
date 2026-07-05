import type { ReactElement } from 'react';
import type { Role } from '@parlour/games/werewolf/types.js';

/** In-voice copy for each role: card label/tagline and the night-phase
 * instruction shown while that role waits or acts. */
export interface RoleCopy {
  label: string;
  tagline: string;
  nightPrompt: string;
}

export const ROLE_COPY: Record<Role, RoleCopy> = {
  wolf: {
    label: 'Werewolf',
    tagline: 'You hunt with the pack. Choose the village’s next casualty.',
    nightPrompt: 'Mark tonight’s victim.',
  },
  seer: {
    label: 'Seer',
    tagline: 'You alone can glimpse the truth beneath a face.',
    nightPrompt: 'Peer into a soul.',
  },
  doctor: {
    label: 'Doctor',
    tagline: 'You cannot save everyone — but you can save one.',
    nightPrompt: 'Choose who to protect.',
  },
  villager: {
    label: 'Villager',
    tagline: 'No power but your voice, your vote, and your suspicion.',
    nightPrompt: 'The village sleeps. There is nothing to do but dream — and wait for dawn.',
  },
};

const GLYPH_PATHS: Record<Role, ReactElement> = {
  // Paw print: one pad, four toes.
  wolf: (
    <g>
      <ellipse cx="12" cy="15.5" rx="5.2" ry="4.2" />
      <ellipse cx="5.6" cy="8.6" rx="2" ry="2.6" transform="rotate(-12 5.6 8.6)" />
      <ellipse cx="10.6" cy="5.4" rx="2" ry="2.7" transform="rotate(-3 10.6 5.4)" />
      <ellipse cx="15.8" cy="5.8" rx="2" ry="2.6" transform="rotate(6 15.8 5.8)" />
      <ellipse cx="19.4" cy="9.8" rx="1.9" ry="2.5" transform="rotate(18 19.4 9.8)" />
    </g>
  ),
  // A watchful eye.
  seer: (
    <g>
      <path d="M2 12S6.5 5 12 5s10 7 10 7-4.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none" />
    </g>
  ),
  // A bandaged cross.
  doctor: (
    <g>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </g>
  ),
  // A candle flame — the villager's only light.
  villager: (
    <g>
      <path d="M12 3c1.7 2.1 2.6 3.7 2.6 5.1a2.6 2.6 0 1 1-5.2 0c0-1.4.9-3 2.6-5.1z" />
      <path d="M8.6 21v-8.4h6.8V21" />
    </g>
  ),
};

interface RoleGlyphProps {
  role: Role;
  size?: number;
  className?: string;
}

/** A single-stroke role glyph in the house style (see components/GameIcon). */
export function RoleGlyph({ role, size = 20, className }: RoleGlyphProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {GLYPH_PATHS[role]}
    </svg>
  );
}
