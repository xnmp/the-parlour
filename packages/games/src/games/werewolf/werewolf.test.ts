import { describe, expect, it } from 'vitest';
import { createRng, IllegalActionError, type EngineCtx, type GameEvent, type GamePlayer } from '@parlour/shared';
import { engine } from './engine.js';
import type { Action, State } from './engine.js';
import { DAY_MS, ENDED_REVEAL_MS, NIGHT_MS } from './types.js';

function makePlayers(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}`, seat: i }));
}

function ctxAt(now: number): EngineCtx {
  return { now, rng: createRng(1) };
}

/** 6-player fixture: p0/p1 wolves, p2 seer, p3 doctor, p4/p5 villagers. */
function baseState(overrides: Partial<State> = {}): State {
  const ids = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
  const roles: State['roles'] = {
    p0: 'wolf',
    p1: 'wolf',
    p2: 'seer',
    p3: 'doctor',
    p4: 'villager',
    p5: 'villager',
  };
  const alive: State['alive'] = Object.fromEntries(ids.map((id) => [id, true]));
  return {
    roles,
    names: {},
    alive,
    phase: 'night',
    round: 1,
    deadline: 45_000,
    night: { wolfVotes: {} },
    dayVotes: {},
    seerFindings: {},
    log: [],
    winner: null,
    finalized: false,
    ...overrides,
  };
}

/** 5-player fixture: p0 wolf, p1 seer, p2 doctor, p3/p4 villagers. */
function fixture5(overrides: Partial<State> = {}): State {
  const ids = ['p0', 'p1', 'p2', 'p3', 'p4'];
  const roles: State['roles'] = {
    p0: 'wolf',
    p1: 'seer',
    p2: 'doctor',
    p3: 'villager',
    p4: 'villager',
  };
  const alive: State['alive'] = Object.fromEntries(ids.map((id) => [id, true]));
  return {
    roles,
    names: {},
    alive,
    phase: 'night',
    round: 1,
    deadline: 45_000,
    night: { wolfVotes: {} },
    dayVotes: {},
    seerFindings: {},
    log: [],
    winner: null,
    finalized: false,
    ...overrides,
  };
}

function applyAll(
  state: State,
  steps: Array<[string, Action]>,
  ctx: EngineCtx,
): { state: State; events: GameEvent[] } {
  let current = state;
  let events: GameEvent[] = [];
  for (const [player, action] of steps) {
    const result = engine.applyAction(current, player, action, ctx);
    current = result.state;
    events = events.concat(result.events ?? []);
  }
  return { state: current, events };
}

describe('role distribution', () => {
  it.each([
    [5, 1],
    [6, 1],
    [7, 2],
    [8, 2],
    [9, 2],
    [10, 3],
    [11, 3],
    [12, 3],
  ])('%i players -> %i wolves, 1 seer, 1 doctor, rest villagers', (n, expectedWolves) => {
    const state = engine.init(makePlayers(n), ctxAt(0));
    const roles = Object.values(state.roles);
    const count = (role: string) => roles.filter((r) => r === role).length;

    expect(Object.keys(state.roles)).toHaveLength(n);
    expect(count('wolf')).toBe(expectedWolves);
    expect(count('seer')).toBe(1);
    expect(count('doctor')).toBe(1);
    expect(count('villager')).toBe(n - expectedWolves - 2);
  });

  it('starts on night 1 with a full deadline and a "night falls" log entry', () => {
    const state = engine.init(makePlayers(5), ctxAt(1_000));
    expect(state.phase).toBe('night');
    expect(state.round).toBe(1);
    expect(state.deadline).toBe(1_000 + NIGHT_MS);
    expect(state.log).toHaveLength(1);
    expect(state.log[0]?.text).toMatch(/night falls/i);
    expect(state.winner).toBeNull();
  });
});

describe('night resolution: wolf votes, doctor save', () => {
  it('a unanimous wolf majority kills the victim and advances to day', () => {
    const ctx = ctxAt(1_000);
    const { state: next, events } = applyAll(
      baseState(),
      [
        ['p0', { type: 'nightAction', target: 'p4' }],
        ['p1', { type: 'nightAction', target: 'p4' }],
        ['p2', { type: 'nightAction', target: 'p0' }],
        ['p3', { type: 'nightAction', target: 'p3' }],
      ],
      ctx,
    );

    expect(next.phase).toBe('day');
    expect(next.alive.p4).toBe(false);
    expect(next.deadline).toBe(1_000 + DAY_MS);
    expect(next.dayVotes).toEqual({});
    expect(
      events.some((e) => e.type === 'chat' && e['kind'] === 'system' && String(e['text']).includes('p4')),
    ).toBe(true);
    expect(events.some((e) => e.type === 'phase' && e['phase'] === 'day')).toBe(true);
  });

  it('doctor save prevents the wolves’ victim from dying', () => {
    const ctx = ctxAt(1_000);
    const { state: next, events } = applyAll(
      baseState(),
      [
        ['p0', { type: 'nightAction', target: 'p4' }],
        ['p1', { type: 'nightAction', target: 'p4' }],
        ['p2', { type: 'nightAction', target: 'p5' }],
        ['p3', { type: 'nightAction', target: 'p4' }],
      ],
      ctx,
    );

    expect(next.alive.p4).toBe(true);
    expect(next.phase).toBe('day');
    expect(
      events.some(
        (e) => e.type === 'chat' && e['kind'] === 'system' && String(e['text']).includes('everyone breathes'),
      ),
    ).toBe(true);
  });

  it('tied wolf votes -> no kill', () => {
    const ctx = ctxAt(1_000);
    const { state: next } = applyAll(
      baseState(),
      [
        ['p0', { type: 'nightAction', target: 'p4' }],
        ['p1', { type: 'nightAction', target: 'p5' }],
        ['p2', { type: 'nightAction', target: 'p0' }],
        ['p3', { type: 'nightAction', target: 'p3' }],
      ],
      ctx,
    );

    expect(next.alive.p4).toBe(true);
    expect(next.alive.p5).toBe(true);
    expect(next.phase).toBe('day');
  });

  it('a lone wolf’s single vote is already a majority', () => {
    const ctx = ctxAt(1_000);
    const { state: next } = applyAll(
      fixture5(),
      [
        ['p0', { type: 'nightAction', target: 'p3' }],
        ['p1', { type: 'nightAction', target: 'p0' }],
        ['p2', { type: 'nightAction', target: 'p2' }],
      ],
      ctx,
    );
    expect(next.alive.p3).toBe(false);
  });
});

describe('seer', () => {
  it('immediately learns the target’s team via a private event', () => {
    const ctx = ctxAt(1_000);
    const events = engine.applyAction(baseState(), 'p2', { type: 'nightAction', target: 'p0' }, ctx).events ?? [];

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'chat', kind: 'system', to: ['p2'] });
    expect(events[0]?.['text']).toContain('is a werewolf');
  });

  it('reports non-wolves accurately too', () => {
    const ctx = ctxAt(1_000);
    const events = engine.applyAction(baseState(), 'p2', { type: 'nightAction', target: 'p4' }, ctx).events ?? [];
    expect(events[0]?.['text']).toContain('is not a werewolf');
  });

  it('findings accumulate privately in the seer’s own view, invisible to everyone else', () => {
    const ctx = ctxAt(1_000);
    const { state: next } = engine.applyAction(baseState(), 'p2', { type: 'nightAction', target: 'p0' }, ctx);

    const seerView = engine.view(next, 'p2');
    expect(seerView.you?.seerFindings).toEqual([{ round: 1, target: 'p0', isWolf: true }]);

    expect(engine.view(next, 'p0').you?.seerFindings).toBeUndefined();
    expect(engine.view(next, 'p4').you?.seerFindings).toBeUndefined();
    expect(engine.view(next, null).you).toBeNull();
  });

  it('cannot look twice in the same night', () => {
    const ctx = ctxAt(1_000);
    const { state: next } = engine.applyAction(baseState(), 'p2', { type: 'nightAction', target: 'p0' }, ctx);
    expect(() => engine.applyAction(next, 'p2', { type: 'nightAction', target: 'p4' }, ctx)).toThrow(
      IllegalActionError,
    );
  });
});

describe('night chat routing', () => {
  it('a living wolf’s chat reaches only living wolves and the dead', () => {
    const state = baseState({ alive: { ...baseState().alive, p5: false } });
    const events = engine.applyAction(state, 'p0', { type: 'chat', text: 'hi wolves' }, ctxAt(0)).events ?? [];

    expect(events).toHaveLength(1);
    expect(events[0]?.to?.slice().sort()).toEqual(['p0', 'p1', 'p5']);
    expect(events[0]?.['kind']).toBe('player');
  });

  it('a non-wolf living player’s chat is suppressed with a private note', () => {
    const events = engine.applyAction(baseState(), 'p4', { type: 'chat', text: 'psst' }, ctxAt(0)).events ?? [];

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'chat', kind: 'system', to: ['p4'] });
    expect(events[0]?.['text']).toMatch(/talk in your sleep/);
  });

  it('this applies to the seer and doctor too, not just villagers', () => {
    const seerEvents = engine.applyAction(baseState(), 'p2', { type: 'chat', text: 'hmm' }, ctxAt(0)).events ?? [];
    const doctorEvents = engine.applyAction(baseState(), 'p3', { type: 'chat', text: 'hmm' }, ctxAt(0)).events ?? [];
    expect(seerEvents[0]?.to).toEqual(['p2']);
    expect(doctorEvents[0]?.to).toEqual(['p3']);
  });

  it('dead players always reach only the dead, even at night', () => {
    const state = baseState({ alive: { ...baseState().alive, p4: false, p5: false } });
    const events = engine.applyAction(state, 'p4', { type: 'chat', text: 'gossip' }, ctxAt(0)).events ?? [];

    expect(events).toHaveLength(1);
    expect(events[0]?.to?.slice().sort()).toEqual(['p4', 'p5']);
  });
});

describe('day chat routing', () => {
  it('living players broadcast to everyone', () => {
    const state = baseState({ phase: 'day' });
    const events = engine.applyAction(state, 'p4', { type: 'chat', text: 'hello' }, ctxAt(0)).events ?? [];

    expect(events).toHaveLength(1);
    expect(events[0]?.to).toBeUndefined();
    expect(events[0]?.['kind']).toBe('player');
  });

  it('dead players still only reach other dead during the day', () => {
    const state = baseState({ phase: 'day', alive: { ...baseState().alive, p4: false, p5: false } });
    const events = engine.applyAction(state, 'p4', { type: 'chat', text: 'boo' }, ctxAt(0)).events ?? [];

    expect(events[0]?.to?.slice().sort()).toEqual(['p4', 'p5']);
  });
});

describe('day lynch resolution', () => {
  it('resolves by plurality and reveals the lynched player’s role', () => {
    const ctx = ctxAt(1_000);
    const { state: next, events } = applyAll(
      baseState({ phase: 'day' }),
      [
        ['p0', { type: 'vote', target: 'p4' }],
        ['p1', { type: 'vote', target: 'p4' }],
        ['p2', { type: 'vote', target: null }],
        ['p3', { type: 'vote', target: 'p5' }],
        ['p4', { type: 'vote', target: 'p5' }],
        ['p5', { type: 'vote', target: 'p4' }],
      ],
      ctx,
    );

    expect(next.alive.p4).toBe(false);
    expect(next.phase).toBe('night');
    expect(next.round).toBe(2);
    expect(next.deadline).toBe(1_000 + NIGHT_MS);
    expect(
      events.some(
        (e) => e.type === 'chat' && e['kind'] === 'system' && String(e['text']).includes('p4') && String(e['text']).includes('villager'),
      ),
    ).toBe(true);
  });

  it('a tie means nobody is lynched', () => {
    const ctx = ctxAt(1_000);
    const { state: next } = applyAll(
      baseState({ phase: 'day' }),
      [
        ['p0', { type: 'vote', target: 'p4' }],
        ['p1', { type: 'vote', target: 'p5' }],
        ['p2', { type: 'vote', target: 'p4' }],
        ['p3', { type: 'vote', target: 'p5' }],
        ['p4', { type: 'vote', target: null }],
        ['p5', { type: 'vote', target: null }],
      ],
      ctx,
    );

    expect(next.alive.p4).toBe(true);
    expect(next.alive.p5).toBe(true);
    expect(next.phase).toBe('night');
  });

  it('votes may change until resolution', () => {
    const ctx = ctxAt(1_000);
    let state = baseState({ phase: 'day' });
    ({ state } = engine.applyAction(state, 'p0', { type: 'vote', target: 'p4' }, ctx));
    ({ state } = engine.applyAction(state, 'p0', { type: 'vote', target: 'p5' }, ctx));
    expect(state.dayVotes.p0).toBe('p5');
  });
});

describe('win detection', () => {
  it('village wins once every wolf is dead, including via a lynch', () => {
    const state = fixture5({ phase: 'day' });
    const { state: next } = applyAll(
      state,
      [
        ['p0', { type: 'vote', target: 'p0' }],
        ['p1', { type: 'vote', target: 'p0' }],
        ['p2', { type: 'vote', target: 'p0' }],
        ['p3', { type: 'vote', target: 'p0' }],
        ['p4', { type: 'vote', target: 'p0' }],
      ],
      ctxAt(1_000),
    );

    expect(next.phase).toBe('ended');
    expect(next.winner).toBe('village');
    // The reveal lingers: status stays 'active' (so the shell keeps the win
    // screen up) until a tick past the reveal window finalizes the match.
    expect(engine.status(next)).toEqual({ phase: 'active' });
    const finalized = engine.tick?.(next, ctxAt(1_000 + ENDED_REVEAL_MS));
    expect(finalized).not.toBeNull();
    expect(engine.status(finalized!.state)).toEqual({
      phase: 'ended',
      winners: ['p1', 'p2', 'p3', 'p4'],
      summary: 'The village wins.',
    });
  });

  it('wolves win once they reach parity with the village, including via a lynch', () => {
    const state = fixture5({
      phase: 'day',
      alive: { p0: true, p1: true, p2: false, p3: false, p4: true },
    });
    const { state: next } = applyAll(
      state,
      [
        ['p0', { type: 'vote', target: 'p4' }],
        ['p1', { type: 'vote', target: 'p4' }],
        ['p4', { type: 'vote', target: null }],
      ],
      ctxAt(1_000),
    );

    expect(next.phase).toBe('ended');
    expect(next.winner).toBe('wolves');
    const finalized = engine.tick?.(next, ctxAt(1_000 + ENDED_REVEAL_MS));
    const status = engine.status(finalized!.state);
    expect(status.phase === 'ended' ? status.winners : null).toEqual(['p0']);
  });

  it('wolves winning also ends the game via a night kill', () => {
    const state = fixture5({ alive: { p0: true, p1: true, p2: false, p3: false, p4: false } });
    const { state: next } = applyAll(
      state,
      [
        ['p0', { type: 'nightAction', target: 'p1' }],
        ['p1', { type: 'nightAction', target: 'p0' }],
      ],
      ctxAt(1_000),
    );
    expect(next.phase).toBe('ended');
    expect(next.winner).toBe('wolves');
  });
});

describe('dead players cannot vote or act', () => {
  it('rejects a nightAction from a dead wolf', () => {
    const state = baseState({ alive: { ...baseState().alive, p0: false } });
    expect(() => engine.applyAction(state, 'p0', { type: 'nightAction', target: 'p4' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });

  it('rejects a vote from a dead player', () => {
    const state = baseState({ phase: 'day', alive: { ...baseState().alive, p4: false } });
    expect(() => engine.applyAction(state, 'p4', { type: 'vote', target: 'p0' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });
});

describe('other invalid actions', () => {
  it('villagers have no night action', () => {
    expect(() => engine.applyAction(baseState(), 'p4', { type: 'nightAction', target: 'p0' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });

  it('nightAction is illegal outside the night phase', () => {
    const state = baseState({ phase: 'day' });
    expect(() => engine.applyAction(state, 'p0', { type: 'nightAction', target: 'p4' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });

  it('vote is illegal outside the day phase', () => {
    expect(() => engine.applyAction(baseState(), 'p0', { type: 'vote', target: 'p4' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });

  it('a wolf cannot vote twice in the same night', () => {
    const ctx = ctxAt(0);
    const { state: next } = engine.applyAction(baseState(), 'p0', { type: 'nightAction', target: 'p4' }, ctx);
    expect(() => engine.applyAction(next, 'p0', { type: 'nightAction', target: 'p5' }, ctx)).toThrow(
      IllegalActionError,
    );
  });

  it('rejects a night-action target that is not alive', () => {
    const state = baseState({ alive: { ...baseState().alive, p4: false } });
    expect(() => engine.applyAction(state, 'p0', { type: 'nightAction', target: 'p4' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });

  it('rejects actions from a player outside the match', () => {
    expect(() => engine.applyAction(baseState(), 'ghost', { type: 'chat', text: 'hi' }, ctxAt(0))).toThrow(
      IllegalActionError,
    );
  });
});

describe('early phase advance', () => {
  it('night only resolves once every living night-actor has acted', () => {
    const ctx = ctxAt(1_000);
    let state = baseState();

    ({ state } = engine.applyAction(state, 'p0', { type: 'nightAction', target: 'p4' }, ctx));
    expect(state.phase).toBe('night');
    ({ state } = engine.applyAction(state, 'p1', { type: 'nightAction', target: 'p4' }, ctx));
    expect(state.phase).toBe('night');
    ({ state } = engine.applyAction(state, 'p2', { type: 'nightAction', target: 'p0' }, ctx));
    expect(state.phase).toBe('night');
    ({ state } = engine.applyAction(state, 'p3', { type: 'nightAction', target: 'p3' }, ctx));
    expect(state.phase).toBe('day');
  });

  it('a dead night-actor role does not block early advance', () => {
    const ctx = ctxAt(1_000);
    // Seer already dead. Wolves split their votes (no kill) so this stays
    // isolated from win-detection side effects of an actual death.
    const state = baseState({ alive: { ...baseState().alive, p2: false } });
    const { state: next } = applyAll(
      state,
      [
        ['p0', { type: 'nightAction', target: 'p4' }],
        ['p1', { type: 'nightAction', target: 'p5' }],
        ['p3', { type: 'nightAction', target: 'p3' }],
      ],
      ctx,
    );
    expect(next.phase).toBe('day');
    expect(next.alive.p4).toBe(true);
    expect(next.alive.p5).toBe(true);
  });

  it('day only resolves once every living player has voted (abstains count)', () => {
    const ctx = ctxAt(1_000);
    let state = baseState({ phase: 'day' });
    for (const p of ['p0', 'p1', 'p2', 'p3', 'p4']) {
      ({ state } = engine.applyAction(state, p, { type: 'vote', target: null }, ctx));
      expect(state.phase).toBe('day');
    }
    ({ state } = engine.applyAction(state, 'p5', { type: 'vote', target: null }, ctx));
    expect(state.phase).toBe('night');
  });
});

describe('tick', () => {
  it('returns null before the deadline', () => {
    const state = baseState({ deadline: 10_000 });
    expect(engine.tick?.(state, ctxAt(5_000))).toBeNull();
  });

  it('forces night resolution at the deadline, even with incomplete actions', () => {
    const state = baseState({ deadline: 10_000 });
    const result = engine.tick?.(state, ctxAt(10_000));
    expect(result).not.toBeNull();
    expect(result?.state.phase).toBe('day');
    expect(result?.state.alive.p4).toBe(true);
  });

  it('forces day resolution at the deadline, with only the votes cast so far', () => {
    const state = baseState({ phase: 'day', deadline: 10_000, dayVotes: { p0: 'p4', p1: 'p4' } });
    const result = engine.tick?.(state, ctxAt(10_000));
    expect(result?.state.phase).toBe('night');
    expect(result?.state.alive.p4).toBe(false);
  });

  it('holds the ended reveal until its deadline, then finalizes exactly once', () => {
    const state = baseState({ phase: 'ended', winner: 'village', deadline: 10_000 });

    // Reveal still on screen: no transition, and the shell is told 'active'.
    expect(engine.tick?.(state, ctxAt(5_000))).toBeNull();
    expect(engine.status(state)).toEqual({ phase: 'active' });

    // Reveal window over: one finalizing transition, then quiescence.
    const finalized = engine.tick?.(state, ctxAt(10_000));
    expect(finalized).not.toBeNull();
    expect(engine.status(finalized!.state).phase).toBe('ended');
    expect(engine.tick?.(finalized!.state, ctxAt(999_999))).toBeNull();
  });
});

describe('view redaction matrix', () => {
  const dying = baseState({
    phase: 'day',
    alive: { ...baseState().alive, p4: false },
    dayVotes: { p0: 'p5', p2: null },
  });

  it('villager view: sees own role, no wolf/seer info, dead player’s role revealed', () => {
    const view = engine.view(dying, 'p5');
    expect(view.you).toEqual({ role: 'villager' });
    const p0 = view.players.find((p) => p.id === 'p0');
    const p4 = view.players.find((p) => p.id === 'p4');
    expect(p0?.role).toBeUndefined();
    expect(p4?.role).toBe('villager');
    expect(view.votes).toEqual({ p0: 'p5', p2: null });
    expect(view.winner).toBeNull();
  });

  it('wolf view: sees fellow wolves, not seer findings, dead revealed', () => {
    const view = engine.view(dying, 'p0');
    expect(view.you?.role).toBe('wolf');
    expect(view.you?.fellowWolves).toEqual(['p1']);
    expect(view.you?.seerFindings).toBeUndefined();
    expect(view.you?.allRoles).toBeUndefined();
    const p1 = view.players.find((p) => p.id === 'p1');
    expect(p1?.role).toBeUndefined();
  });

  it('seer view: sees own findings, not fellow-wolves info', () => {
    const withFinding = { ...dying, seerFindings: { p2: [{ round: 1, target: 'p0', isWolf: true }] } };
    const view = engine.view(withFinding, 'p2');
    expect(view.you?.role).toBe('seer');
    expect(view.you?.seerFindings).toEqual([{ round: 1, target: 'p0', isWolf: true }]);
    expect(view.you?.fellowWolves).toBeUndefined();
  });

  it('dead view: omniscient, sees every role', () => {
    const view = engine.view(dying, 'p4');
    expect(view.you?.role).toBe('villager');
    expect(view.you?.allRoles).toEqual(dying.roles);
    const p0 = view.players.find((p) => p.id === 'p0');
    const p1 = view.players.find((p) => p.id === 'p1');
    expect(p0?.role).toBe('wolf');
    expect(p1?.role).toBe('wolf');
  });

  it('spectator view: only public info, no `you`', () => {
    const view = engine.view(dying, null);
    expect(view.you).toBeNull();
    const p0 = view.players.find((p) => p.id === 'p0');
    expect(p0?.role).toBeUndefined();
    const p4 = view.players.find((p) => p.id === 'p4');
    expect(p4?.role).toBe('villager');
    expect(view.votes).toEqual({ p0: 'p5', p2: null });
  });

  it('once the game ends, every role is revealed to everyone, spectators included', () => {
    const ended = { ...dying, phase: 'ended' as const, winner: 'village' as const };
    for (const viewer of ['p0', 'p5', null]) {
      const view = engine.view(ended, viewer);
      const roles = Object.fromEntries(view.players.map((p) => [p.id, p.role]));
      expect(roles).toEqual(ended.roles);
    }
  });
});
