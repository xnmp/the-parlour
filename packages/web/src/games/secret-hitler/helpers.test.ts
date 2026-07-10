import { describe, expect, it } from 'vitest';
import type { View } from '@parlour/games/secret-hitler/engine.js';
import { ballotSignature, soundsForViewChange } from './helpers';

/** A minimal, fully-populated View — tests override only the fields they diff. */
function makeView(overrides: Partial<View> = {}): View {
  return {
    phase: 'nomination',
    players: [
      { id: 'p1', name: 'Ada', seat: 0, alive: true },
      { id: 'p2', name: 'Bea', seat: 1, alive: true },
    ],
    enacted: { liberal: 0, fascist: 0 },
    electionTracker: 0,
    deckCount: 17,
    discardCount: 0,
    presidentCandidate: 'p1',
    chancellorNominee: null,
    government: null,
    termLimited: [],
    investigated: [],
    pendingPower: null,
    lastBallots: null,
    log: [],
    waitingOn: [],
    winner: null,
    winReason: null,
    roles: null,
    yourRole: null,
    fascists: [],
    hitler: null,
    yourHand: null,
    investigations: [],
    peek: null,
    canAct: false,
    ...overrides,
  };
}

describe('soundsForViewChange', () => {
  it('is silent on the initial render (prev undefined)', () => {
    expect(soundsForViewChange(undefined, makeView())).toEqual([]);
  });

  it('is silent when nothing meaningful changed', () => {
    const prev = makeView({ phase: 'election' });
    const next = makeView({ phase: 'election' });
    expect(soundsForViewChange(prev, next)).toEqual([]);
  });

  it('cues a flip when ballots are revealed', () => {
    const prev = makeView({ lastBallots: null });
    const next = makeView({ lastBallots: [{ voter: 'p1', ja: true }] });
    expect(soundsForViewChange(prev, next)).toEqual(['flip']);
  });

  // Regression: the engine rebuilds lastBallots (new array + new objects) on
  // every view() call. A reference comparison fired 'flip' on every broadcast
  // once any election had happened; content comparison must stay silent.
  it('does NOT re-flip when the same ballots arrive as a fresh array identity', () => {
    const prev = makeView({ lastBallots: [{ voter: 'p1', ja: true }, { voter: 'p2', ja: false }] });
    const next = makeView({ lastBallots: [{ voter: 'p1', ja: true }, { voter: 'p2', ja: false }] });
    // Different array + object identities, identical content:
    expect(next.lastBallots).not.toBe(prev.lastBallots);
    expect(soundsForViewChange(prev, next)).toEqual([]);
  });

  it('re-flips when a genuinely new election produces different ballots', () => {
    const prev = makeView({ lastBallots: [{ voter: 'p1', ja: true }] });
    const next = makeView({ lastBallots: [{ voter: 'p1', ja: false }] });
    expect(soundsForViewChange(prev, next)).toEqual(['flip']);
  });

  it('signature is order-independent (ballots may arrive in any voter order)', () => {
    expect(
      ballotSignature([
        { voter: 'p2', ja: false },
        { voter: 'p1', ja: true },
      ]),
    ).toEqual(
      ballotSignature([
        { voter: 'p1', ja: true },
        { voter: 'p2', ja: false },
      ]),
    );
    expect(ballotSignature(null)).toEqual('');
  });

  it('cues a clunk when the election tracker advances', () => {
    const prev = makeView({ electionTracker: 0 });
    const next = makeView({ electionTracker: 1 });
    expect(soundsForViewChange(prev, next)).toEqual(['clunk']);
  });

  it('does not clunk when the tracker resets backward', () => {
    const prev = makeView({ electionTracker: 2 });
    const next = makeView({ electionTracker: 0 });
    expect(soundsForViewChange(prev, next)).toEqual([]);
  });

  it('cues a chime for a liberal policy', () => {
    const prev = makeView({ enacted: { liberal: 0, fascist: 0 } });
    const next = makeView({ enacted: { liberal: 1, fascist: 0 } });
    expect(soundsForViewChange(prev, next)).toEqual(['chime']);
  });

  it('cues dread for a fascist policy', () => {
    const prev = makeView({ enacted: { liberal: 0, fascist: 0 } });
    const next = makeView({ enacted: { liberal: 0, fascist: 1 } });
    expect(soundsForViewChange(prev, next)).toEqual(['dread']);
  });

  it('cues a womp when a living player is executed', () => {
    const prev = makeView({
      players: [
        { id: 'p1', name: 'Ada', seat: 0, alive: true },
        { id: 'p2', name: 'Bea', seat: 1, alive: true },
      ],
    });
    const next = makeView({
      players: [
        { id: 'p1', name: 'Ada', seat: 0, alive: true },
        { id: 'p2', name: 'Bea', seat: 1, alive: false },
      ],
    });
    expect(soundsForViewChange(prev, next)).toEqual(['womp']);
  });

  it('cues a tap when entering a presidential-power phase', () => {
    const prev = makeView({ phase: 'legislative-chancellor', pendingPower: null });
    const next = makeView({ phase: 'power', pendingPower: 'investigate' });
    expect(soundsForViewChange(prev, next)).toEqual(['tap']);
  });

  it('does not re-tap while remaining in the power phase (e.g. a peek result arriving)', () => {
    const prev = makeView({ phase: 'power', pendingPower: 'peek' });
    const next = makeView({ phase: 'power', pendingPower: 'peek' });
    expect(soundsForViewChange(prev, next)).toEqual([]);
  });

  it('dedupes a failed election to two sounds: flip then clunk', () => {
    const prev = makeView({ lastBallots: null, electionTracker: 0 });
    const next = makeView({ lastBallots: [{ voter: 'p1', ja: false }], electionTracker: 1 });
    expect(soundsForViewChange(prev, next)).toEqual(['flip', 'clunk']);
  });

  it('combines a fascist enactment that immediately grants a power into dread + tap, capped at two', () => {
    const prev = makeView({ phase: 'legislative-chancellor', enacted: { liberal: 0, fascist: 0 }, pendingPower: null });
    const next = makeView({ phase: 'power', enacted: { liberal: 0, fascist: 1 }, pendingPower: 'execute' });
    expect(soundsForViewChange(prev, next)).toEqual(['dread', 'tap']);
  });

  it('never returns more than two sounds even if several fields change at once', () => {
    const prev = makeView({
      players: [
        { id: 'p1', name: 'Ada', seat: 0, alive: true },
        { id: 'p2', name: 'Bea', seat: 1, alive: true },
      ],
      enacted: { liberal: 0, fascist: 0 },
      lastBallots: null,
      electionTracker: 0,
      phase: 'power',
      pendingPower: null,
    });
    const next = makeView({
      players: [
        { id: 'p1', name: 'Ada', seat: 0, alive: true },
        { id: 'p2', name: 'Bea', seat: 1, alive: false },
      ],
      enacted: { liberal: 0, fascist: 1 },
      lastBallots: [{ voter: 'p1', ja: true }],
      electionTracker: 1,
      phase: 'power',
      pendingPower: 'execute',
    });
    const sounds = soundsForViewChange(prev, next);
    expect(sounds.length).toBeLessThanOrEqual(2);
    expect(sounds).toEqual(['womp', 'dread']);
  });

  it('is silent on malformed/degenerate input where nothing tracked has changed', () => {
    const view = makeView({ log: [{ text: 'irrelevant' }], waitingOn: ['p1'] });
    expect(soundsForViewChange(view, view)).toEqual([]);
  });
});
