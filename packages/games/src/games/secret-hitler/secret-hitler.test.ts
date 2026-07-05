import { describe, expect, it } from 'vitest';
import { createRng, IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GamePlayer } from '@parlour/shared';
import { engine } from './engine.js';
import type { Action, Policy, Role, State } from './engine.js';

// ─────────────────────────────────────────────────────────────────────────────
// Test helpers
// ─────────────────────────────────────────────────────────────────────────────

const mkPlayers = (n: number): GamePlayer[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, seat: i }));

const ctx = (seed = 1): EngineCtx => ({ now: 0, rng: createRng(seed) });

const base = (n: number, seed = 1): State => engine.init(mkPlayers(n), ctx(seed));

const rolesOf = (arr: Role[]): Record<string, Role> =>
  Object.fromEntries(arr.map((r, i) => [`p${i}`, r]));

const totalPolicies = (s: State): number =>
  s.deck.length +
  s.discard.length +
  s.enacted.liberal +
  s.enacted.fascist +
  (s.presidentHand?.length ?? 0) +
  (s.chancellorHand?.length ?? 0);

/** Apply an action, asserting the 17-policy conservation invariant afterwards. */
const step = (s: State, player: string, action: Action, c: EngineCtx): State => {
  const r = engine.applyAction(s, player, action, c);
  expect(totalPolicies(r.state)).toBe(17);
  return r.state;
};

const apply = (s: State, player: string, action: Action, c = ctx(0)) =>
  engine.applyAction(s, player, action, c);

const presId = (s: State): string => s.players[s.presidentIndex]!.id;

// ─────────────────────────────────────────────────────────────────────────────
// Setup / role & knowledge matrix
// ─────────────────────────────────────────────────────────────────────────────

describe('setup: roles by player count', () => {
  const expected: Record<number, { liberal: number; fascist: number; hitler: number }> = {
    5: { liberal: 3, fascist: 1, hitler: 1 },
    6: { liberal: 4, fascist: 1, hitler: 1 },
    7: { liberal: 4, fascist: 2, hitler: 1 },
    8: { liberal: 5, fascist: 2, hitler: 1 },
    9: { liberal: 5, fascist: 3, hitler: 1 },
    10: { liberal: 6, fascist: 3, hitler: 1 },
  };

  for (const n of [5, 6, 7, 8, 9, 10]) {
    it(`assigns the official role counts for ${n} players`, () => {
      const s = base(n, n * 7);
      const counts = { liberal: 0, fascist: 0, hitler: 0 };
      for (const p of s.players) counts[s.roles[p.id]!] += 1;
      expect(counts).toEqual(expected[n]);
      expect(s.deck.length + s.discard.length).toBe(17);
      expect(totalPolicies(s)).toBe(17);
    });
  }

  it('starts with 6 liberal and 11 fascist policies', () => {
    const s = base(5);
    const lib = s.deck.filter((p) => p === 'liberal').length;
    const fas = s.deck.filter((p) => p === 'fascist').length;
    expect(lib).toBe(6);
    expect(fas).toBe(11);
  });

  it('picks the first president via rng', () => {
    // Different seeds can yield different first presidents; the index is valid.
    const s = base(5, 12345);
    expect(s.presidentIndex).toBeGreaterThanOrEqual(0);
    expect(s.presidentIndex).toBeLessThan(5);
    expect(s.phase).toBe('nomination');
  });
});

describe('knowledge matrix', () => {
  const fascistId = (s: State) => s.players.find((p) => s.roles[p.id] === 'fascist')!.id;
  const hitlerId = (s: State) => s.players.find((p) => s.roles[p.id] === 'hitler')!.id;
  const libId = (s: State) => s.players.find((p) => s.roles[p.id] === 'liberal')!.id;

  it('fascists know each other and Hitler', () => {
    const s = base(8, 3); // 5L, 2F, H
    const fascists = s.players.filter((p) => s.roles[p.id] === 'fascist').map((p) => p.id);
    const hitler = hitlerId(s);
    const v = engine.view(s, fascists[0]!);
    expect(v.yourRole).toBe('fascist');
    expect(v.fascists.sort()).toEqual(fascists.filter((id) => id !== fascists[0]).sort());
    expect(v.hitler).toBe(hitler);
  });

  it('Hitler knows the fascists at 5 and 6 players only', () => {
    for (const n of [5, 6]) {
      const s = base(n, n);
      const fascists = s.players.filter((p) => s.roles[p.id] === 'fascist').map((p) => p.id);
      const v = engine.view(s, hitlerId(s));
      expect(v.yourRole).toBe('hitler');
      expect(v.fascists.sort()).toEqual(fascists.sort());
      expect(v.hitler).toBeNull();
    }
  });

  it('Hitler knows nothing at 7+ players', () => {
    for (const n of [7, 8, 9, 10]) {
      const s = base(n, n + 1);
      const v = engine.view(s, hitlerId(s));
      expect(v.yourRole).toBe('hitler');
      expect(v.fascists).toEqual([]);
      expect(v.hitler).toBeNull();
    }
  });

  it('liberals know nothing about others', () => {
    const s = base(9, 4);
    const v = engine.view(s, libId(s));
    expect(v.yourRole).toBe('liberal');
    expect(v.fascists).toEqual([]);
    expect(v.hitler).toBeNull();
  });

  it('spectators learn no roles mid-game', () => {
    const s = base(7, 9);
    const v = engine.view(s, null);
    expect(v.yourRole).toBeNull();
    expect(v.fascists).toEqual([]);
    expect(v.hitler).toBeNull();
    expect(v.roles).toBeNull();
    // Sanity: at least one player really is a fascist / hitler in state.
    expect(fascistId(s)).toBeTruthy();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Nomination & term limits
// ─────────────────────────────────────────────────────────────────────────────

describe('term limits & nomination eligibility', () => {
  const with5 = (): State => ({
    ...base(5),
    roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
    presidentIndex: 2,
    phase: 'nomination',
    lastElected: { president: 'p0', chancellor: 'p1' },
  });

  it('term-limits only the last chancellor at 5 alive (president exception)', () => {
    const s = with5();
    const v = engine.view(s, 'p2');
    expect(v.termLimited.sort()).toEqual(['p1']);
    // Nominating the term-limited chancellor is illegal.
    expect(() => apply(s, 'p2', { type: 'nominate', target: 'p1' })).toThrow(IllegalActionError);
    // The last president is nominable at 5 alive.
    expect(() => apply(s, 'p2', { type: 'nominate', target: 'p0' })).not.toThrow();
  });

  it('term-limits both last president and chancellor when more than 5 alive', () => {
    const s: State = {
      ...base(6),
      presidentIndex: 2,
      phase: 'nomination',
      lastElected: { president: 'p0', chancellor: 'p1' },
    };
    expect(engine.view(s, 'p2').termLimited.sort()).toEqual(['p0', 'p1']);
    expect(() => apply(s, 'p2', { type: 'nominate', target: 'p0' })).toThrow(IllegalActionError);
    expect(() => apply(s, 'p2', { type: 'nominate', target: 'p1' })).toThrow(IllegalActionError);
  });

  it('applies the ≤5-alive exception dynamically after a death', () => {
    const s: State = {
      ...base(6),
      presidentIndex: 2,
      phase: 'nomination',
      lastElected: { president: 'p0', chancellor: 'p1' },
      alive: { p0: true, p1: true, p2: true, p3: true, p4: true, p5: false }, // 5 alive
    };
    expect(engine.view(s, 'p2').termLimited.sort()).toEqual(['p1']);
    expect(() => apply(s, 'p2', { type: 'nominate', target: 'p0' })).not.toThrow();
  });

  it('rejects nominating self, the dead, and non-players', () => {
    const s: State = {
      ...base(5),
      presidentIndex: 0,
      phase: 'nomination',
      alive: { p0: true, p1: true, p2: true, p3: false, p4: true },
    };
    expect(() => apply(s, 'p0', { type: 'nominate', target: 'p0' })).toThrow(IllegalActionError);
    expect(() => apply(s, 'p0', { type: 'nominate', target: 'p3' })).toThrow(IllegalActionError);
    expect(() => apply(s, 'p0', { type: 'nominate', target: 'ghost' })).toThrow(IllegalActionError);
  });

  it('rejects nomination by a non-president', () => {
    const s: State = { ...base(5), presidentIndex: 0, phase: 'nomination' };
    expect(() => apply(s, 'p1', { type: 'nominate', target: 'p2' })).toThrow(IllegalActionError);
  });

  it('nomination moves to election and records the nominee', () => {
    const s: State = { ...base(5), presidentIndex: 0, phase: 'nomination' };
    const r = apply(s, 'p0', { type: 'nominate', target: 'p2' });
    expect(r.state.phase).toBe('election');
    expect(r.state.chancellorNominee).toBe('p2');
    expect(r.events?.some((e) => e.type === 'chat')).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Election, voting, chaos
// ─────────────────────────────────────────────────────────────────────────────

const electionState = (n = 5): State => ({
  ...base(n),
  presidentIndex: 0,
  phase: 'election',
  chancellorNominee: 'p1',
  votes: {},
});

describe('election & voting', () => {
  it('keeps ballots secret until every living player votes, then reveals them', () => {
    const c = ctx();
    let s = electionState(5);
    s = apply(s, 'p0', { type: 'vote', ja: true }, c).state;
    // Mid-vote: no ballots revealed, waiting on the rest.
    expect(engine.view(s, null).lastBallots).toBeNull();
    expect(engine.view(s, 'p1').waitingOn).toContain('p1');
    expect(engine.view(s, 'p1').waitingOn).not.toContain('p0');
    for (const p of ['p1', 'p2', 'p3', 'p4']) s = apply(s, p, { type: 'vote', ja: true }, c).state;
    const v = engine.view(s, null);
    expect(v.lastBallots).toHaveLength(5);
    expect(v.lastBallots!.every((b) => b.ja)).toBe(true);
  });

  it('elects on a Ja majority and enters the legislative phase', () => {
    const c = ctx();
    let s = electionState(5);
    for (const p of ['p0', 'p1', 'p2', 'p3']) s = apply(s, p, { type: 'vote', ja: true }, c).state;
    s = apply(s, 'p4', { type: 'vote', ja: false }, c).state; // 4-1 Ja
    expect(s.phase).toBe('legislative-president');
    expect(s.government).toEqual({ president: 'p0', chancellor: 'p1' });
    expect(s.presidentHand).toHaveLength(3);
    expect(s.electionTracker).toBe(0);
  });

  it('fails on a tie (Nein wins ties) and advances the tracker & candidate', () => {
    const c = ctx();
    let s = electionState(6); // even count enables a 3-3 tie
    for (const p of ['p0', 'p1', 'p2']) s = apply(s, p, { type: 'vote', ja: true }, c).state;
    for (const p of ['p3', 'p4', 'p5']) s = apply(s, p, { type: 'vote', ja: false }, c).state;
    expect(s.phase).toBe('nomination');
    expect(s.electionTracker).toBe(1);
    expect(s.presidentIndex).toBe(1); // advanced clockwise
  });

  it('rejects double-voting and votes from the dead', () => {
    const c = ctx();
    let s: State = { ...electionState(5), alive: { p0: true, p1: true, p2: true, p3: true, p4: false } };
    s = apply(s, 'p0', { type: 'vote', ja: true }, c).state;
    expect(() => apply(s, 'p0', { type: 'vote', ja: false }, c)).toThrow(IllegalActionError);
    expect(() => apply(s, 'p4', { type: 'vote', ja: true }, c)).toThrow(IllegalActionError);
    expect(engine.view(s, null).waitingOn).not.toContain('p4');
  });

  it('third failed election triggers chaos: enacts the top policy, resets tracker, clears term limits', () => {
    const c = ctx();
    let s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'nomination',
      lastElected: { president: 'p0', chancellor: 'p1' }, // pre-existing term limits
      deck: ['liberal', ...base(5).deck.slice(1)], // known top card
    };
    // Three consecutive failed elections.
    for (let round = 0; round < 3; round++) {
      const p = presId(s);
      const target = s.players.find((q) => q.id !== p && !engine.view(s, p).termLimited.includes(q.id))!.id;
      s = apply(s, p, { type: 'nominate', target }, c).state;
      for (const q of s.players) s = apply(s, q.id, { type: 'vote', ja: false }, c).state;
    }
    expect(s.enacted.liberal).toBe(1); // top policy auto-enacted
    expect(s.electionTracker).toBe(0); // reset
    expect(s.lastElected).toEqual({ president: null, chancellor: null }); // cleared
    expect(engine.view(s, presId(s)).termLimited).toEqual([]);
    expect(totalPolicies(s)).toBe(17);
    expect(s.phase).toBe('nomination');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Legislative session: card accounting & reshuffle
// ─────────────────────────────────────────────────────────────────────────────

describe('legislative session & card accounting', () => {
  const legisState = (): State => ({
    ...base(5),
    presidentIndex: 0,
    phase: 'legislative-president',
    government: { president: 'p0', chancellor: 'p1' },
    lastElected: { president: 'p0', chancellor: 'p1' },
    enacted: { liberal: 0, fascist: 0 },
    // 14 cards remain in the deck; the president already holds 3 (14 + 3 = 17).
    deck: base(5).deck.slice(3),
    discard: [],
    presidentHand: ['liberal', 'fascist', 'liberal'],
    chancellorHand: null,
  });

  it('conserves 17 policies through discard and enact', () => {
    const c = ctx();
    let s = legisState();
    // Deck has 14 (3 already drawn into hand). Total = 14 + 0 + 0 + 0 + 3 = 17.
    expect(totalPolicies(s)).toBe(17);
    s = step(s, 'p0', { type: 'discardPolicy', index: 1 }, c); // discard the fascist
    expect(s.phase).toBe('legislative-chancellor');
    expect(s.chancellorHand).toEqual(['liberal', 'liberal']);
    expect(s.discard).toEqual(['fascist']);
    s = step(s, 'p1', { type: 'enactPolicy', index: 0 }, c);
    expect(s.enacted.liberal).toBe(1);
    expect(s.discard).toEqual(['fascist', 'liberal']); // other card discarded
    expect(totalPolicies(s)).toBe(17);
  });

  it('reshuffles the discard pile into the deck when fewer than 3 remain', () => {
    const c = ctx();
    // deck=2, discard=8, enacted total 7 → 2+8+7 = 17.
    const s: State = {
      ...base(5),
      presidentIndex: 0,
      phase: 'election',
      chancellorNominee: 'p1',
      votes: {},
      enacted: { liberal: 3, fascist: 4 },
      deck: ['liberal', 'fascist'],
      discard: ['liberal', 'liberal', 'liberal', 'fascist', 'fascist', 'fascist', 'fascist', 'fascist'],
    };
    let s2 = s;
    for (const p of ['p0', 'p1', 'p2', 'p3', 'p4']) s2 = apply(s2, p, { type: 'vote', ja: true }, c).state;
    // Election passed → drew 3. Reshuffle merged 2+8=10, minus 3 in hand.
    expect(s2.phase).toBe('legislative-president');
    expect(s2.discard).toEqual([]);
    expect(s2.deck.length).toBe(7);
    expect(s2.presidentHand).toHaveLength(3);
    expect(totalPolicies(s2)).toBe(17);
  });

  it('rejects illegal legislative actors and indices', () => {
    const s = { ...base(5), presidentIndex: 0, phase: 'legislative-president' as const, government: { president: 'p0', chancellor: 'p1' }, presidentHand: ['liberal', 'fascist', 'liberal'] as Policy[] };
    expect(() => apply(s, 'p1', { type: 'discardPolicy', index: 0 })).toThrow(IllegalActionError); // not president
    expect(() => apply(s, 'p0', { type: 'discardPolicy', index: 5 })).toThrow(IllegalActionError); // bad index
    expect(() => apply(s, 'p0', { type: 'enactPolicy', index: 0 })).toThrow(IllegalActionError); // wrong phase
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Executive powers
// ─────────────────────────────────────────────────────────────────────────────

describe('executive powers', () => {
  it('peek: president privately sees the exact top 3, hidden from everyone else', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'legislative-chancellor',
      government: { president: 'p0', chancellor: 'p1' },
      lastElected: { president: 'p0', chancellor: 'p1' },
      enacted: { liberal: 0, fascist: 2 },
      chancellorHand: ['fascist', 'liberal'],
      deck: ['fascist', 'fascist', 'liberal', 'liberal', 'fascist'],
    };
    const s2 = apply(s, 'p1', { type: 'enactPolicy', index: 0 }, c).state; // 3rd fascist → peek
    expect(s2.phase).toBe('power');
    expect(s2.pendingPower).toBe('peek');
    expect(s2.peek).toEqual(['fascist', 'fascist', 'liberal']);
    expect(engine.view(s2, 'p0').peek).toEqual(['fascist', 'fascist', 'liberal']);
    expect(engine.view(s2, 'p2').peek).toBeNull();
    expect(engine.view(s2, null).peek).toBeNull();
    // Acknowledge.
    const s3 = apply(s2, 'p0', { type: 'usePower' }, c).state;
    expect(s3.phase).toBe('nomination');
    expect(s3.peek).toBeNull();
  });

  it('investigate: reveals PARTY not role (Hitler reads fascist) and cannot repeat', () => {
    const c = ctx();
    const s: State = {
      ...base(7),
      roles: rolesOf(['liberal', 'fascist', 'liberal', 'liberal', 'fascist', 'hitler', 'liberal']),
      presidentIndex: 0,
      phase: 'legislative-chancellor',
      government: { president: 'p0', chancellor: 'p2' },
      lastElected: { president: 'p0', chancellor: 'p2' },
      enacted: { liberal: 0, fascist: 1 },
      chancellorHand: ['fascist', 'liberal'],
      deck: base(7).deck.slice(0, 6),
    };
    const s2 = apply(s, 'p2', { type: 'enactPolicy', index: 0 }, c).state; // 2nd fascist → investigate (7p slot2)
    expect(s2.pendingPower).toBe('investigate');
    const r = apply(s2, 'p0', { type: 'usePower', target: 'p5' }, c); // p5 = Hitler
    const s3 = r.state;
    expect(engine.view(s3, 'p0').investigations).toEqual([{ target: 'p5', party: 'fascist' }]);
    // The party result never carries the underlying role.
    expect(JSON.stringify(engine.view(s3, 'p0').investigations)).not.toContain('hitler');
    // Private event delivered to the president only.
    expect(r.events?.some((e) => e.type === 'investigation' && Array.isArray(e.to) && e.to.includes('p0'))).toBe(true);
    // Other players never learn the result.
    expect(engine.view(s3, 'p1').investigations).toEqual([]);
    expect(engine.view(s3, 'p2').investigations).toEqual([]);
    // No re-investigation of the same player.
    const again: State = { ...s3, phase: 'power', pendingPower: 'investigate', government: { president: 'p0', chancellor: 'p2' }, investigated: ['p5'] };
    expect(() => apply(again, 'p0', { type: 'usePower', target: 'p5' }, c)).toThrow(IllegalActionError);
  });

  it('investigate: a liberal target reads liberal', () => {
    const c = ctx();
    const s: State = {
      ...base(7),
      roles: rolesOf(['liberal', 'fascist', 'liberal', 'liberal', 'fascist', 'hitler', 'liberal']),
      presidentIndex: 0,
      phase: 'power',
      pendingPower: 'investigate',
      government: { president: 'p0', chancellor: 'p2' },
      enacted: { liberal: 0, fascist: 2 },
    };
    const s2 = apply(s, 'p0', { type: 'usePower', target: 'p3' }, c).state; // liberal
    expect(engine.view(s2, 'p0').investigations).toEqual([{ target: 'p3', party: 'liberal' }]);
  });

  it('special election: sets the next president then resumes rotation to the caller’s left', () => {
    const c = ctx();
    const s: State = {
      ...base(7),
      roles: rolesOf(['liberal', 'fascist', 'liberal', 'liberal', 'fascist', 'hitler', 'liberal']),
      presidentIndex: 0,
      phase: 'legislative-chancellor',
      government: { president: 'p0', chancellor: 'p1' },
      lastElected: { president: 'p0', chancellor: 'p1' },
      enacted: { liberal: 0, fascist: 2 },
      chancellorHand: ['fascist', 'liberal'],
      deck: base(7).deck.slice(0, 6),
    };
    const s2 = apply(s, 'p1', { type: 'enactPolicy', index: 0 }, c).state; // 3rd fascist → special election
    expect(s2.pendingPower).toBe('special-election');
    const s3 = apply(s2, 'p0', { type: 'usePower', target: 'p3' }, c).state;
    expect(s3.phase).toBe('nomination');
    expect(presId(s3)).toBe('p3'); // special-elected president jumps the queue
    expect(s3.specialElectionReturn).toBe(1); // caller p0's left
    // p3 runs a (failed) term; rotation then resumes at p1, not p4.
    let s4 = apply(s3, 'p3', { type: 'nominate', target: 'p2' }, c).state;
    for (const p of ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']) s4 = apply(s4, p, { type: 'vote', ja: false }, c).state;
    expect(presId(s4)).toBe('p1');
    expect(s4.specialElectionReturn).toBeNull();
  });

  it('execute: kills the target, who then cannot act and is excluded from the vote', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'power',
      pendingPower: 'execute',
      government: { president: 'p0', chancellor: 'p1' },
      enacted: { liberal: 0, fascist: 4 },
    };
    const s2 = apply(s, 'p0', { type: 'usePower', target: 'p1' }, c).state; // p1 is liberal, not Hitler
    expect(s2.alive.p1).toBe(false);
    expect(s2.phase).toBe('nomination');
    expect(engine.view(s2, null).players.find((p) => p.id === 'p1')!.alive).toBe(false);
    // Dead player is excluded from a subsequent election.
    let s3 = apply(s2, presId(s2), { type: 'nominate', target: presId(s2) === 'p2' ? 'p3' : 'p2' }, c).state;
    expect(engine.view(s3, null).waitingOn).not.toContain('p1');
    expect(() => apply(s3, 'p1', { type: 'vote', ja: true }, c)).toThrow(IllegalActionError);
  });

  it('rejects powers used by non-presidents and missing targets', () => {
    const s: State = {
      ...base(5),
      presidentIndex: 0,
      phase: 'power',
      pendingPower: 'execute',
      government: { president: 'p0', chancellor: 'p1' },
    };
    expect(() => apply(s, 'p1', { type: 'usePower', target: 'p2' })).toThrow(IllegalActionError);
    expect(() => apply(s, 'p0', { type: 'usePower' })).toThrow(IllegalActionError); // no target
    expect(() => apply(s, 'p0', { type: 'usePower', target: 'p0' })).toThrow(IllegalActionError); // self
  });

  it('follows the official power table by slot & player count', () => {
    // Reconstruct the mapping via enactments at each count.
    const enactFascistAt = (n: number, priorFascist: number, roles: Role[]): State => {
      const c = ctx();
      const s: State = {
        ...base(n),
        roles: rolesOf(roles),
        presidentIndex: 0,
        phase: 'legislative-chancellor',
        government: { president: 'p0', chancellor: 'p1' },
        lastElected: { president: 'p0', chancellor: 'p1' },
        enacted: { liberal: 0, fascist: priorFascist },
        chancellorHand: ['fascist', 'liberal'],
        deck: base(n).deck.slice(0, 6),
      };
      return apply(s, 'p1', { type: 'enactPolicy', index: 0 }, c).state;
    };
    const roles5 = ['liberal', 'liberal', 'liberal', 'fascist', 'hitler'] as Role[];
    const roles7 = ['liberal', 'fascist', 'liberal', 'liberal', 'fascist', 'hitler', 'liberal'] as Role[];
    const roles9 = ['liberal', 'fascist', 'liberal', 'liberal', 'fascist', 'hitler', 'liberal', 'fascist', 'liberal'] as Role[];

    expect(enactFascistAt(5, 0, roles5).pendingPower).toBeNull(); // slot1
    expect(enactFascistAt(5, 1, roles5).pendingPower).toBeNull(); // slot2
    expect(enactFascistAt(5, 2, roles5).pendingPower).toBe('peek'); // slot3
    expect(enactFascistAt(5, 3, roles5).pendingPower).toBe('execute'); // slot4

    expect(enactFascistAt(7, 1, roles7).pendingPower).toBe('investigate'); // slot2
    expect(enactFascistAt(7, 2, roles7).pendingPower).toBe('special-election'); // slot3
    expect(enactFascistAt(7, 3, roles7).pendingPower).toBe('execute'); // slot4

    expect(enactFascistAt(9, 0, roles9).pendingPower).toBe('investigate'); // slot1
    expect(enactFascistAt(9, 1, roles9).pendingPower).toBe('investigate'); // slot2
    expect(enactFascistAt(9, 2, roles9).pendingPower).toBe('special-election'); // slot3
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Win conditions
// ─────────────────────────────────────────────────────────────────────────────

describe('win conditions', () => {
  it('liberals win at 5 liberal policies', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'legislative-chancellor',
      government: { president: 'p0', chancellor: 'p1' },
      enacted: { liberal: 4, fascist: 0 },
      chancellorHand: ['liberal', 'fascist'],
    };
    const s2 = apply(s, 'p1', { type: 'enactPolicy', index: 0 }, c).state;
    expect(s2.phase).toBe('ended');
    expect(s2.winner).toBe('liberal');
    const status = engine.status(s2);
    expect(status.phase).toBe('ended');
    expect(status.phase === 'ended' && status.winners.sort()).toEqual(['p0', 'p1', 'p2']);
  });

  it('fascists win at 6 fascist policies', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'legislative-chancellor',
      government: { president: 'p0', chancellor: 'p1' },
      enacted: { liberal: 0, fascist: 5 },
      chancellorHand: ['fascist', 'liberal'],
    };
    const s2 = apply(s, 'p1', { type: 'enactPolicy', index: 0 }, c).state;
    expect(s2.phase).toBe('ended');
    expect(s2.winner).toBe('fascist');
    const status = engine.status(s2);
    expect(status.phase === 'ended' && status.winners.sort()).toEqual(['p3', 'p4']);
  });

  it('fascists win instantly when Hitler is elected Chancellor after 3 fascist policies', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'election',
      chancellorNominee: 'p4', // Hitler
      votes: {},
      enacted: { liberal: 0, fascist: 3 },
    };
    let s2 = s;
    for (const p of ['p0', 'p1', 'p2', 'p3', 'p4']) s2 = apply(s2, p, { type: 'vote', ja: true }, c).state;
    expect(s2.phase).toBe('ended');
    expect(s2.winner).toBe('fascist');
    expect(s2.winReason).toMatch(/Hitler/);
  });

  it('does NOT win when Hitler is elected Chancellor with fewer than 3 fascist policies', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'election',
      chancellorNominee: 'p4',
      votes: {},
      enacted: { liberal: 0, fascist: 2 },
    };
    let s2 = s;
    for (const p of ['p0', 'p1', 'p2', 'p3', 'p4']) s2 = apply(s2, p, { type: 'vote', ja: true }, c).state;
    expect(s2.phase).toBe('legislative-president');
    expect(s2.winner).toBeNull();
  });

  it('liberals win when Hitler is executed', () => {
    const c = ctx();
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
      presidentIndex: 0,
      phase: 'power',
      pendingPower: 'execute',
      government: { president: 'p0', chancellor: 'p1' },
      enacted: { liberal: 0, fascist: 4 },
    };
    const s2 = apply(s, 'p0', { type: 'usePower', target: 'p4' }, c).state; // p4 = Hitler
    expect(s2.phase).toBe('ended');
    expect(s2.winner).toBe('liberal');
    expect(s2.winReason).toMatch(/Hitler/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Veto
// ─────────────────────────────────────────────────────────────────────────────

describe('veto', () => {
  const vetoState = (fascist: number, tracker = 0): State => ({
    ...base(5),
    roles: rolesOf(['liberal', 'liberal', 'liberal', 'fascist', 'hitler']),
    presidentIndex: 0,
    phase: 'legislative-chancellor',
    government: { president: 'p0', chancellor: 'p1' },
    lastElected: { president: 'p0', chancellor: 'p1' },
    enacted: { liberal: 0, fascist },
    electionTracker: tracker,
    chancellorHand: ['fascist', 'fascist'],
    // Keep the 17-policy invariant: deck + 2 (hand) + `fascist` enacted = 17.
    deck: base(5).deck.slice(0, 15 - fascist),
  });

  it('is unavailable before 5 fascist policies', () => {
    expect(() => apply(vetoState(4), 'p1', { type: 'proposeVeto' })).toThrow(IllegalActionError);
  });

  it('agree branch discards both policies, advances the tracker, and enacts nothing', () => {
    const c = ctx();
    let s = apply(vetoState(5), 'p1', { type: 'proposeVeto' }, c).state;
    expect(s.phase).toBe('veto-pending');
    const before = totalPolicies(s);
    s = apply(s, 'p0', { type: 'vetoResponse', agree: true }, c).state;
    expect(s.phase).toBe('nomination');
    expect(s.enacted.fascist).toBe(5); // unchanged
    expect(s.electionTracker).toBe(1);
    expect(s.discard.length).toBe(2);
    expect(totalPolicies(s)).toBe(before);
  });

  it('refuse branch forces the chancellor to enact and blocks a second veto', () => {
    const c = ctx();
    let s = apply(vetoState(5), 'p1', { type: 'proposeVeto' }, c).state;
    s = apply(s, 'p0', { type: 'vetoResponse', agree: false }, c).state;
    expect(s.phase).toBe('legislative-chancellor');
    expect(s.vetoRefused).toBe(true);
    expect(() => apply(s, 'p1', { type: 'proposeVeto' }, c)).toThrow(IllegalActionError);
    // Enacting the 6th fascist ends the game.
    s = apply(s, 'p1', { type: 'enactPolicy', index: 0 }, c).state;
    expect(s.phase).toBe('ended');
    expect(s.winner).toBe('fascist');
  });

  it('agree branch can trigger chaos when it advances the tracker to 3', () => {
    const c = ctx();
    let s = apply(vetoState(5, 2), 'p1', { type: 'proposeVeto' }, c).state;
    s = apply(s, 'p0', { type: 'vetoResponse', agree: true }, c).state;
    expect(s.electionTracker).toBe(0); // chaos reset
    expect(s.enacted.liberal + s.enacted.fascist).toBeGreaterThanOrEqual(5); // top policy auto-enacted
    expect(totalPolicies(s)).toBe(17);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// View redaction matrix
// ─────────────────────────────────────────────────────────────────────────────

describe('view redaction', () => {
  it('never exposes deck order or contents, only counts', () => {
    const s = base(6, 2);
    const v = engine.view(s, 'p0');
    expect((v as unknown as Record<string, unknown>).deck).toBeUndefined();
    expect((v as unknown as Record<string, unknown>).discard).toBeUndefined();
    expect(v.deckCount).toBe(17);
    expect(v.discardCount).toBe(0);
    // Fully JSON-serializable with no leaked structures.
    expect(() => JSON.parse(JSON.stringify(v))).not.toThrow();
  });

  it('shows the president hand only to the president during their draw', () => {
    const s: State = {
      ...base(5),
      presidentIndex: 0,
      phase: 'legislative-president',
      government: { president: 'p0', chancellor: 'p1' },
      presidentHand: ['liberal', 'fascist', 'liberal'],
    };
    expect(engine.view(s, 'p0').yourHand).toEqual(['liberal', 'fascist', 'liberal']);
    expect(engine.view(s, 'p1').yourHand).toBeNull();
    expect(engine.view(s, 'p2').yourHand).toBeNull();
    expect(engine.view(s, null).yourHand).toBeNull();
  });

  it('shows the chancellor hand only to the chancellor', () => {
    const s: State = {
      ...base(5),
      presidentIndex: 0,
      phase: 'legislative-chancellor',
      government: { president: 'p0', chancellor: 'p1' },
      chancellorHand: ['fascist', 'liberal'],
    };
    expect(engine.view(s, 'p1').yourHand).toEqual(['fascist', 'liberal']);
    expect(engine.view(s, 'p0').yourHand).toBeNull();
    expect(engine.view(s, null).yourHand).toBeNull();
  });

  it('reveals all roles only once the game has ended', () => {
    const mid = base(5, 5);
    expect(engine.view(mid, null).roles).toBeNull();
    const ended: State = { ...mid, phase: 'ended', winner: 'liberal', winReason: 'test' };
    const revealed = engine.view(ended, null).roles;
    expect(revealed).toHaveLength(5);
    expect(new Set(revealed!.map((r) => r.role))).toContain('hitler');
  });

  it('lets a dead player keep their own role but never act', () => {
    const s: State = {
      ...base(5),
      roles: rolesOf(['liberal', 'fascist', 'liberal', 'liberal', 'hitler']),
      presidentIndex: 2,
      phase: 'nomination',
      alive: { p0: false, p1: true, p2: true, p3: true, p4: true },
    };
    const v = engine.view(s, 'p0');
    expect(v.yourRole).toBe('liberal');
    expect(v.canAct).toBe(false);
    expect(v.waitingOn).not.toContain('p0');
  });

  it('marks canAct for exactly the waited-on players', () => {
    const s: State = { ...base(5), presidentIndex: 3, phase: 'nomination' };
    expect(engine.view(s, 'p3').canAct).toBe(true);
    expect(engine.view(s, 'p0').canAct).toBe(false);
    expect(engine.view(s, null).canAct).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// General guards
// ─────────────────────────────────────────────────────────────────────────────

describe('general guards', () => {
  it('rejects actions once the game has ended', () => {
    const s: State = { ...base(5), phase: 'ended', winner: 'liberal', winReason: 'done' };
    expect(() => apply(s, 'p0', { type: 'nominate', target: 'p1' })).toThrow(IllegalActionError);
  });

  it('rejects actions from players not in the game', () => {
    const s: State = { ...base(5), presidentIndex: 0, phase: 'nomination' };
    expect(() => apply(s, 'stranger', { type: 'nominate', target: 'p1' })).toThrow(IllegalActionError);
  });

  it('rejects unsupported player counts at init', () => {
    expect(() => engine.init(mkPlayers(4), ctx())).toThrow(IllegalActionError);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Full scripted 5-player game (liberals win, 17 policies conserved throughout)
// ─────────────────────────────────────────────────────────────────────────────

describe('full scripted 5-player game', () => {
  it('plays a complete game to a liberal policy victory with conservation at every step', () => {
    const c = ctx(777);
    // Deterministic deck: each 3-card draw is [F, L, F] so the president can
    // discard a fascist and the chancellor enacts the liberal. Five such rounds
    // enact 5 liberal policies → liberal win. (10 F + 1 F left = 11 F, 5 L + 1 L = 6 L.)
    const scriptedDeck: Policy[] = [
      ...Array.from({ length: 5 }, () => ['fascist', 'liberal', 'fascist'] as Policy[]).flat(),
      'liberal',
      'fascist',
    ];
    let s: State = { ...base(5, 777), presidentIndex: 0, deck: scriptedDeck, discard: [] };
    expect(totalPolicies(s)).toBe(17);

    let rounds = 0;
    while (s.phase !== 'ended' && rounds < 20) {
      rounds += 1;
      const p = presId(s);
      // Nominate the first eligible, non-term-limited living player.
      const termLimited = engine.view(s, p).termLimited;
      const target = s.players.find((q) => q.id !== p && s.alive[q.id] && !termLimited.includes(q.id))!.id;
      s = step(s, p, { type: 'nominate', target }, c);
      expect(s.phase).toBe('election');

      // Unanimous Ja → elected (5-0).
      for (const q of s.players) s = step(s, q.id, { type: 'vote', ja: true }, c);
      expect(s.phase).toBe('legislative-president');
      expect(s.lastBallots).toHaveLength(5);

      // President discards the fascist at index 0 → chancellor holds [L, F].
      expect(s.presidentHand).toEqual(['fascist', 'liberal', 'fascist']);
      s = step(s, s.government!.president, { type: 'discardPolicy', index: 0 }, c);
      expect(s.chancellorHand).toEqual(['liberal', 'fascist']);

      // Chancellor enacts the liberal.
      s = step(s, s.government!.chancellor, { type: 'enactPolicy', index: 0 }, c);
    }

    expect(s.phase).toBe('ended');
    expect(s.winner).toBe('liberal');
    expect(s.enacted.liberal).toBe(5);
    expect(totalPolicies(s)).toBe(17);

    // End-of-game view reveals every role to everyone (including spectators).
    const finalView = engine.view(s, null);
    expect(finalView.roles).toHaveLength(5);
    expect(finalView.winner).toBe('liberal');
    // Narration log accumulated system events.
    expect(s.log.length).toBeGreaterThan(10);
    expect(s.log.some((l) => /Liberals win/.test(l.text))).toBe(true);

    const status = engine.status(s);
    expect(status.phase).toBe('ended');
    // Winners are exactly the three liberals.
    const liberals = s.players.filter((pl) => s.roles[pl.id] === 'liberal').map((pl) => pl.id);
    expect(status.phase === 'ended' && [...status.winners].sort()).toEqual(liberals.sort());
  });
});
