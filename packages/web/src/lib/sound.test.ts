import { describe, expect, it } from 'vitest';
import { shouldPlay, type SoundName } from './sound';

describe('shouldPlay (80ms same-cue debounce)', () => {
  it('plays a sound that has never fired', () => {
    expect(shouldPlay('tap', 1000, new Map())).toBe(true);
  });

  it('suppresses the same cue within 80ms', () => {
    const last = new Map<SoundName, number>([['flip', 1000]]);
    expect(shouldPlay('flip', 1050, last)).toBe(false);
  });

  it('allows the same cue at exactly 80ms', () => {
    const last = new Map<SoundName, number>([['flip', 1000]]);
    expect(shouldPlay('flip', 1080, last)).toBe(true);
  });

  it('never suppresses a different cue', () => {
    const last = new Map<SoundName, number>([['flip', 1000]]);
    expect(shouldPlay('clunk', 1001, last)).toBe(true);
  });
});
