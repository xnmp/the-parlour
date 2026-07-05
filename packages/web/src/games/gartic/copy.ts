import type { Phase } from '@parlour/games/gartic/engine.js';

/** In-voice labels for the always-visible phase banner (data-testid gartic-phase). */
export const PHASE_LABEL: Record<Phase, string> = {
  write: 'Write',
  draw: 'Draw',
  describe: 'Describe',
  reveal: 'Reveal',
  ended: 'Curtain',
};

export const PHASE_TAGLINE: Record<Phase, string> = {
  write: 'Give the table a line worth mangling.',
  draw: 'Draw what you were handed. No peeking at the rest of the chain.',
  describe: 'Caption what you see. Be honest — or don\'t.',
  reveal: 'Every telephone, replayed from the start.',
  ended: 'The line is dead. Long live the line.',
};

export const DEFAULT_PROMPT_LABEL = 'Your opening line';
export const CAPTION_LABEL = 'What is this, exactly?';

export const SPECTATOR_NOTE_WRITE = "You're on the bench — no line to write this round.";
export const SPECTATOR_NOTE_DRAW = "You're watching from the rail this round.";
export const SPECTATOR_NOTE_DESCRIBE = "You're watching from the rail this round.";

export const TIME_FLASH = "Time! Whatever you had is going to print.";

export const PROJECTIONIST_BADGE = 'the projectionist';
export const WAITING_ON_PROJECTIONIST = (name: string): string =>
  `Watching ${name} run the projector…`;

export const REVEAL_NEXT_LABEL = 'Turn the page';
export const REVEAL_FINISH_LABEL = 'Roll the credits';
export const REVEAL_CURTAIN_UP = (owner: string): string => `Curtain rising on ${owner}'s telephone…`;
export const REVEAL_ALBUM_TITLE = (owner: string): string => `${owner}'s telephone`;

export const ENDED_TITLE = 'The telephone is broken beyond repair';
export const ENDED_SUBTITLE = 'Every line, start to finish. Have a browse.';
export const ENDED_CLOSE_LABEL = 'Close the album';
export const ENDED_CLOSE_NOTE = (name: string): string =>
  `${name} will close the album once the table's had its fill.`;

export const blankDrawingCaption = "The artist submitted a blank canvas. Bold choice.";

export const submittedWaitingCopy = (label: string): string => `${label} Waiting on the table…`;
