import { describe, expect, it } from 'vitest';
import type { View, ViewCard } from '@parlour/games/codenames/types.js';
import { soundsForViewChange } from './lib';

/** A minimal, fully-populated View — tests override only the fields they diff. */
function makeView(cards: ViewCard[]): View {
  return {
    cards,
    seats: [],
    turn: { team: 'red', stage: 'clue', clue: null, guessesLeft: 'unlimited' },
    winner: null,
    score: { red: 8, blue: 8 },
    yourRole: null,
    yourTeam: null,
  };
}

const blank = (word: string): ViewCard => ({ word, color: null });

describe('soundsForViewChange', () => {
  it('is silent on the initial render (prev undefined)', () => {
    const next = makeView([blank('APPLE'), blank('TRAIN')]);
    expect(soundsForViewChange(undefined, next, 'red')).toEqual([]);
  });

  it('is silent when nothing changed', () => {
    const prev = makeView([blank('APPLE'), { word: 'TRAIN', color: 'bystander' }]);
    const next = makeView([blank('APPLE'), { word: 'TRAIN', color: 'bystander' }]);
    expect(soundsForViewChange(prev, next, 'red')).toEqual([]);
  });

  it('cues a chime when your own agent is revealed', () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN')]);
    const next = makeView([{ word: 'APPLE', color: 'red' }, blank('TRAIN')]);
    expect(soundsForViewChange(prev, next, 'red')).toEqual(['chime']);
  });

  it("cues a womp when the other team's agent is revealed", () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN')]);
    const next = makeView([{ word: 'APPLE', color: 'blue' }, blank('TRAIN')]);
    expect(soundsForViewChange(prev, next, 'red')).toEqual(['womp']);
  });

  it('cues a neutral flip for a bystander', () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN')]);
    const next = makeView([{ word: 'APPLE', color: 'bystander' }, blank('TRAIN')]);
    expect(soundsForViewChange(prev, next, 'red')).toEqual(['flip']);
  });

  it('cues a neutral flip for a teamless spectator, whatever is revealed', () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN')]);
    const next = makeView([{ word: 'APPLE', color: 'red' }, blank('TRAIN')]);
    expect(soundsForViewChange(prev, next, null)).toEqual(['flip']);
  });

  it('cues only the most consequential sound when multiple cards reveal at once', () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN'), blank('MOON')]);
    const next = makeView([
      { word: 'APPLE', color: 'red' },
      { word: 'TRAIN', color: 'bystander' },
      blank('MOON'),
    ]);
    // chime (your agent) outranks the bystander flip
    expect(soundsForViewChange(prev, next, 'red')).toEqual(['chime']);
  });

  it('cues dread instead of everything else when the assassin is revealed', () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN')]);
    const next = makeView([blank('APPLE'), { word: 'TRAIN', color: 'assassin' }]);
    expect(soundsForViewChange(prev, next, 'red')).toEqual(['dread']);
  });

  it('cues dread even when the assassin is revealed alongside other cards', () => {
    const prev = makeView([blank('APPLE'), blank('TRAIN'), blank('MOON')]);
    const next = makeView([
      { word: 'APPLE', color: 'blue' },
      { word: 'TRAIN', color: 'assassin' },
      blank('MOON'),
    ]);
    expect(soundsForViewChange(prev, next, 'red')).toEqual(['dread']);
  });
});
