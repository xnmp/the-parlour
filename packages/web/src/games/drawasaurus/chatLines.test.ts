import type { ChatMessage } from '@parlour/shared';
import { describe, expect, it } from 'vitest';
import { isGuessedLine, isYourGuessLine } from './chatLines';

const line = (over: Partial<ChatMessage>): ChatMessage => ({ from: '⁂', text: '', ts: 0, ...over });

describe('isGuessedLine', () => {
  it('matches the engine\'s public guessed narration', () => {
    expect(isGuessedLine(line({ kind: 'system', text: 'Ada guessed the word! (+50)' }))).toBe(true);
  });

  it('matches an explicit success kind regardless of text', () => {
    expect(isGuessedLine(line({ kind: 'success', text: 'anything' }))).toBe(true);
  });

  it('does not match unrelated system lines', () => {
    expect(isGuessedLine(line({ kind: 'system', text: 'no spoilers from the artist' }))).toBe(false);
  });

  it('does not match plain player chat', () => {
    expect(isGuessedLine(line({ kind: 'player', text: 'guessed the word! lol' }))).toBe(false);
  });
});

describe('isYourGuessLine', () => {
  it('matches the private "You got it" line', () => {
    expect(isYourGuessLine(line({ kind: 'system', text: 'You got it: DOG (+50)' }))).toBe(true);
  });

  it('does not match the public narration', () => {
    expect(isYourGuessLine(line({ kind: 'system', text: 'Ada guessed the word! (+50)' }))).toBe(false);
  });

  it('does not match unrelated text', () => {
    expect(isYourGuessLine(line({ kind: 'player', text: 'You got it wrong' }))).toBe(false);
  });
});
