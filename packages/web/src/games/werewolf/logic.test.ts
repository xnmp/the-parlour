import { describe, expect, it } from 'vitest';
import type { LogEntry, PublicPlayerInfo } from '@parlour/games/werewolf/types.js';
import { buildRoster, deathCause, soundForLogText, tallyVotes } from './logic';

const line = (round: number, text: string): LogEntry => ({ round, text, ts: round });

describe('buildRoster', () => {
  const players = [
    { id: 'p2', name: 'Bea', seat: 1 },
    { id: 'p1', name: 'Ada', seat: 0 },
    { id: 'p3', name: 'Cy', seat: 2 },
  ];
  const viewPlayers: PublicPlayerInfo[] = [
    { id: 'p1', alive: true },
    { id: 'p2', alive: false, role: 'wolf' },
    { id: 'p3', alive: true },
  ];

  it('sorts by seat regardless of view order', () => {
    const roster = buildRoster(players, viewPlayers);
    expect(roster.map((r) => r.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('merges the seated name onto the redacted view entry', () => {
    const roster = buildRoster(players, viewPlayers);
    expect(roster[1]).toEqual({ id: 'p2', name: 'Bea', seat: 1, alive: false, role: 'wolf' });
  });

  it('falls back to the id when a viewer is unseated (defensive; should not happen in practice)', () => {
    const roster = buildRoster([], [{ id: 'ghost', alive: true }]);
    expect(roster[0]).toMatchObject({ id: 'ghost', name: 'ghost', seat: 0 });
  });
});

describe('tallyVotes', () => {
  it('counts candidates and abstains separately', () => {
    const summary = tallyVotes({ a: 'c', b: 'c', c: null, d: 'a' });
    expect(summary.tallies).toEqual([
      { target: 'c', count: 2 },
      { target: 'a', count: 1 },
    ]);
    expect(summary.abstain).toBe(1);
    expect(summary.totalVoters).toBe(4);
    expect(summary.maxCount).toBe(2);
  });

  it('is empty when nobody has voted yet', () => {
    expect(tallyVotes({})).toEqual({ tallies: [], abstain: 0, totalVoters: 0, maxCount: 0 });
  });

  it('breaks ties alphabetically by target id for a stable render order', () => {
    const summary = tallyVotes({ v1: 'zed', v2: 'amy' });
    expect(summary.tallies.map((t) => t.target)).toEqual(['amy', 'zed']);
  });
});

describe('deathCause', () => {
  it('reads a wolf kill from the narration text', () => {
    expect(deathCause([line(1, 'p1 was found dead.')], 'p1')).toBe('wolves');
  });

  it('reads a lynching from the narration text', () => {
    expect(deathCause([line(1, 'p1 is lynched by the village. They were a seer.')], 'p1')).toBe('lynched');
  });

  it('does not match one id that is a text-prefix of another', () => {
    // p1 and p10 share a prefix; only an exact "id " prefix should match.
    expect(deathCause([line(1, 'p10 was found dead.')], 'p1')).toBe('unknown');
  });

  it('falls back to unknown when the player is never named', () => {
    expect(deathCause([line(1, 'Night falls. The village sleeps.')], 'p1')).toBe('unknown');
  });

  it('picks the most recent matching line', () => {
    const log = [line(1, 'p1 is lynched by the village. They were a wolf.'), line(3, 'p1 was found dead.')];
    expect(deathCause(log, 'p1')).toBe('wolves');
  });
});

describe('soundForLogText', () => {
  it('cues a womp for deaths', () => {
    expect(soundForLogText('p1 was found dead.')).toBe('womp');
    expect(soundForLogText('p1 is lynched by the village. They were a wolf.')).toBe('womp');
  });

  it('cues a tap for nightfall', () => {
    expect(soundForLogText('Night falls. The village sleeps.')).toBe('tap');
  });

  it('cues a chime for a peaceful dawn or a hung vote', () => {
    expect(soundForLogText('The village wakes, everyone breathes.')).toBe('chime');
    expect(soundForLogText('The village cannot agree. No one is lynched.')).toBe('chime');
  });

  it('stays silent on the win line — the shell already plays the fanfare', () => {
    expect(soundForLogText('The werewolves have overrun the village. Wolves win.')).toBeNull();
    expect(soundForLogText('Every wolf is dead. The village wins.')).toBeNull();
  });
});
