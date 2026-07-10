import { describe, expect, it } from 'vitest';
import { endMoment } from './endMoment';

const you = { id: 'p1', name: 'Ada' };
const players = ['p1', 'p2', 'p3'];

describe('endMoment', () => {
  it('celebrates a winner by id', () => {
    expect(endMoment(['p1'], you, players)).toEqual({ sound: 'fanfare', confetti: true });
  });

  it('celebrates a winner listed by display name', () => {
    expect(endMoment(['Ada'], you, players)).toEqual({ sound: 'fanfare', confetti: true });
  });

  it('gives a losing player a gentle downbeat, no confetti', () => {
    expect(endMoment(['p2'], you, players)).toEqual({ sound: 'settle', confetti: false });
  });

  it('treats a draw (no winners) as neutral even for players', () => {
    expect(endMoment([], you, players)).toEqual({ sound: 'chime', confetti: false });
  });

  it('keeps spectators neutral when someone else wins', () => {
    expect(endMoment(['p2'], { id: 'spec', name: 'Sam' }, players)).toEqual({
      sound: 'chime',
      confetti: false,
    });
  });

  it('handles a missing viewer (not yet identified)', () => {
    expect(endMoment(['p2'], null, players)).toEqual({ sound: 'chime', confetti: false });
  });

  it('handles an empty player list (lobby state lost)', () => {
    expect(endMoment(['p2'], you, [])).toEqual({ sound: 'chime', confetti: false });
  });
});
