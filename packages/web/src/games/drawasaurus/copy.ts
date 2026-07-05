import type { Phase } from '@parlour/games/drawasaurus/engine.js';

/**
 * In-voice copy for Drawasaurus — the artist's table. Kept separate from
 * markup so the phase components stay focused on layout/behavior.
 */

export const PHASE_LABEL: Record<Phase, string> = {
  choosing: 'Choosing a word',
  drawing: 'At the easel',
  reveal: 'Reveal',
  ended: 'Final tally',
};

export const drawerIsChoosingCopy = (name: string): string => `${name} is choosing a word…`;

export const YOURE_DRAWING = "You're drawing";

export const SPECTATOR_NOTE = "You're on the bench — watching the easel tonight.";

export const GUESS_PLACEHOLDER = 'Type your guess…';
export const GUESSED_PLACEHOLDER = 'You got it — keep chatting…';
export const DRAWER_CHAT_PLACEHOLDER = "Chat (don't spill the word!)";
export const PLAIN_CHAT_PLACEHOLDER = 'Say something…';

export const podiumOrdinal = (place: number): string =>
  place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : `${place}th`;

export const REVEAL_TAGLINE = 'The word was…';
export const ENDED_SUBTITLE = 'Easels down. Here is how the table shook out.';
