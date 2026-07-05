import { describe, expect, it } from 'vitest';
import { createRng, IllegalActionError } from '@parlour/shared';
import { engine } from './engine.js';
import { ENDED_LINGER_MS } from './resolve.js';
import { discard0, fixture, makeCtx, makePlayers, resolvePicks } from './testkit.js';
import type { Action, State } from './types.js';
import type { WonderId } from './wonders.js';

const build = (handIndex: number, olympia = false): Action => ({ type: 'pick', handIndex, use: 'build', olympia });
const wonder = (handIndex: number): Action => ({ type: 'pick', handIndex, use: 'wonder' });
const w = (boardId: WonderId, stagesBuilt = 0) => ({ boardId, stagesBuilt });

// ── Setup ──────────────────────────────────────────────────────────────────

describe('init', () => {
  it('deals 7 cards and 3 coins to each of N players with distinct wonders', () => {
    for (let n = 3; n <= 7; n++) {
      const s = engine.init(makePlayers(n), makeCtx(n));
      expect(s.players).toHaveLength(n);
      expect(s.hands.every((h) => h.length === 7)).toBe(true);
      expect(s.coins).toEqual(Array(n).fill(3));
      expect(new Set(s.wonders.map((x) => x.boardId)).size).toBe(n);
      expect(s.guilds).toHaveLength(n + 2);
      expect(s.age).toBe(1);
      expect(s.turn).toBe(1);
      expect(s.phase).toBe('pick');
    }
  });
});

// ── Turn / age flow ─────────────────────────────────────────────────────────

describe('simultaneous resolution', () => {
  it('waits for all picks before revealing', () => {
    const s = fixture({ hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Press']] });
    const r = engine.applyAction(s, 'p0', discard0, makeCtx());
    expect(r.state.phase).toBe('pick');
    expect(r.state.turn).toBe(1);
    expect(r.state.log).toHaveLength(0); // no reveal yet
    const view = engine.view(r.state, 'p1');
    expect(view.waitingOn).toContain('p1');
    expect(view.waitingOn).toContain('p2');
    expect(view.players[0]!.hasSubmitted).toBe(true);
  });

  it('allows resubmission that replaces the prior pick', () => {
    const s = fixture({ hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'x'], ['Loom', 'y']] });
    let st = engine.applyAction(s, 'p0', build(0), makeCtx()).state;
    expect(st.picks[0]).toMatchObject({ use: 'build', handIndex: 0 });
    st = engine.applyAction(st, 'p0', { type: 'pick', handIndex: 1, use: 'discard' }, makeCtx()).state;
    expect(st.picks[0]).toMatchObject({ use: 'discard', handIndex: 1 });
    expect(st.phase).toBe('pick'); // still not resolved
  });

  it('rotates hands left in Age I (to seat+1)', () => {
    const s = fixture({
      age: 1,
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Glassworks']],
    });
    const { state } = resolvePicks(s, [discard0, discard0, discard0]);
    // remaining = [Ore Vein],[Clay Pool],[Glassworks]; pass left → hand[t]=remaining[t-1]
    expect(state.hands).toEqual([['Glassworks'], ['Ore Vein'], ['Clay Pool']]);
    expect(state.turn).toBe(2);
  });

  it('rotates hands right in Age II (to seat−1)', () => {
    const s = fixture({
      age: 2,
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Glassworks']],
    });
    const { state } = resolvePicks(s, [discard0, discard0, discard0]);
    // remaining = [Ore Vein],[Clay Pool],[Glassworks]; pass right → hand[t]=remaining[t+1]
    expect(state.hands).toEqual([['Clay Pool'], ['Glassworks'], ['Ore Vein']]);
  });

  it('auto-discards the turn-6 leftover and starts the next age', () => {
    const s = fixture({
      age: 1,
      turn: 6,
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Press']],
    });
    const { state } = resolvePicks(s, [discard0, discard0, discard0], makeCtx(3));
    expect(state.discard).toHaveLength(6); // 3 discarded + 3 auto-discarded leftovers
    expect(state.age).toBe(2);
    expect(state.turn).toBe(1);
    expect(state.hands.every((h) => h.length === 7)).toBe(true);
  });
});

// ── Building, chains, duplicates, affordability ─────────────────────────────

describe('building rules', () => {
  it('builds a chain child for free, ignoring its printed cost', () => {
    const s = fixture({
      cities: [['Altar'], [], []],
      coins: [0, 3, 3],
      hands: [['Temple', 'x'], ['Lumber Yard', 'y'], ['Ore Vein', 'z']],
    });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.cities[0]).toContain('Temple');
    expect(state.coins[0]).toBe(0);
  });

  it('rejects a duplicate structure at submit time', () => {
    const s = fixture({ cities: [['Lumber Yard'], [], []], hands: [['Lumber Yard', 'x'], [], []] });
    expect(() => engine.applyAction(s, 'p0', build(0), makeCtx())).toThrow(IllegalActionError);
  });

  it('rejects a duplicate even when a chain parent is present', () => {
    const s = fixture({ cities: [['Altar', 'Temple'], [], []], hands: [['Temple', 'x'], [], []] });
    expect(() => engine.applyAction(s, 'p0', build(0), makeCtx())).toThrow(IllegalActionError);
  });

  it('rejects an unaffordable build at submit time', () => {
    const s = fixture({ coins: [0, 3, 3], hands: [['Palace', 'x'], [], []] });
    expect(() => engine.applyAction(s, 'p0', build(0), makeCtx())).toThrow(IllegalActionError);
  });

  it('sends a card coin cost to the bank, not to neighbours', () => {
    const s = fixture({ coins: [3, 3, 3], hands: [['Clay Pit', 'x'], ['Ore Vein', 'y'], ['Stone Pit', 'z']] });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.cities[0]).toContain('Clay Pit');
    expect(state.coins[0]).toBe(2); // 3 − 1 to bank
    expect(state.coins[1]).toBe(6); // discard +3 only, no trade received
    expect(state.coins[2]).toBe(6);
  });

  it('pays a neighbour and routes coins correctly', () => {
    // p0 (Gizah, stone) builds Stockade (wood). Left neighbour p1 sells wood; no discount → 2 coins left.
    const s = fixture({
      cities: [[], ['Lumber Yard'], []],
      coins: [3, 3, 3],
      hands: [['Stockade', 'x'], ['Ore Vein', 'y'], ['Stone Pit', 'z']],
    });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.cities[0]).toContain('Stockade');
    expect(state.coins[0]).toBe(1); // 3 − 2
    expect(state.coins[1]).toBe(3 + 3 + 2); // discard +3, plus 2 sold to p0
  });
});

describe('affordability annotations in the view', () => {
  it('marks chain / affordable / unaffordable / duplicate correctly', () => {
    const s = fixture({
      cities: [['Altar', 'Lumber Yard'], [], []],
      coins: [2, 3, 3],
      hands: [['Temple', 'Palace', 'Lumber Yard', 'Stockade'], [], []],
    });
    const hand = engine.view(s, 'p0').hand!;
    const byName = (name: string) => hand.find((h) => h.card.name === name)!;

    expect(byName('Temple')).toMatchObject({ canChain: true, canBuild: true, isDuplicate: false });
    expect(byName('Temple').buildCost).toEqual({ bank: 0, toLeft: 0, toRight: 0 });

    expect(byName('Palace')).toMatchObject({ canBuild: false, canChain: false, buildCost: null });

    expect(byName('Lumber Yard')).toMatchObject({ isDuplicate: true, canBuild: false, buildCost: null });

    expect(byName('Stockade')).toMatchObject({ canBuild: true, canChain: false });
    expect(byName('Stockade').buildCost).toEqual({ bank: 0, toLeft: 0, toRight: 0 });

    // Next Gizah stage (SS) costs 1 own stone + one bought stone (2 coins) ≤ 2 coins.
    expect(hand.every((h) => h.canWonder)).toBe(true);
  });
});

// ── Coin effects ────────────────────────────────────────────────────────────

describe('coin effects at reveal', () => {
  it('Tavern grants +5 coins', () => {
    const s = fixture({ hands: [['Tavern', 'x'], ['Ore Vein', 'y'], ['Stone Pit', 'z']] });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.coins[0]).toBe(3 + 5);
  });

  it('Vineyard pays 1 per brown card across self and both neighbours', () => {
    const s = fixture({
      age: 2,
      cities: [['Ore Vein', 'Stone Pit'], ['Lumber Yard'], ['Clay Pool']],
      hands: [['Vineyard', 'x'], ['Timber Yard', 'y'], ['Guard Tower', 'z']],
    });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.coins[0]).toBe(3 + 4); // browns: 2 self + 1 left + 1 right
  });

  it('Bazar pays 2 per gray card across self and both neighbours', () => {
    const s = fixture({
      age: 2,
      cities: [['Loom'], ['Glassworks'], []],
      hands: [['Bazar', 'x'], ['Ore Vein', 'y'], ['Stone Pit', 'z']],
    });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.coins[0]).toBe(3 + 4); // grays: 1 self + 1 left + 0 right, ×2
  });

  it('Age III commercial (Haven) pays coins at reveal counting own browns', () => {
    const s = fixture({
      age: 3,
      cities: [['Lumber Yard', 'Ore Vein', 'Loom', 'Stone Pit'], [], []],
      hands: [['Haven', 'x'], ['a', 'b'], ['c', 'd']],
    });
    const { state } = resolvePicks(s, [build(0), discard0, discard0]);
    expect(state.cities[0]).toContain('Haven');
    expect(state.coins[0]).toBe(3 + 3); // 3 own browns
  });
});

// ── Wonders ─────────────────────────────────────────────────────────────────

describe('wonders', () => {
  it('builds stages in order and blocks a fourth', () => {
    const s = fixture({
      wonders: [w('rhodos', 0), w('gizah'), w('gizah')],
      cities: [['Sawmill'], [], []],
      hands: [['Lumber Yard', 'x'], ['a', 'b'], ['c', 'd']],
    });
    const { state } = resolvePicks(s, [wonder(0), discard0, discard0]);
    expect(state.wonders[0]!.stagesBuilt).toBe(1);

    const done = fixture({ wonders: [w('gizah', 3), w('gizah'), w('gizah')], hands: [['Lumber Yard', 'x'], [], []] });
    expect(() => engine.applyAction(done, 'p0', wonder(0), makeCtx())).toThrow(IllegalActionError);
  });

  it('rejects an unaffordable wonder stage at submit time', () => {
    const s = fixture({ wonders: [w('gizah', 0), w('gizah'), w('gizah')], coins: [0, 3, 3], hands: [['Lumber Yard', 'x'], [], []] });
    expect(() => engine.applyAction(s, 'p0', wonder(0), makeCtx())).toThrow(IllegalActionError);
  });

  it('Ephesos stage 2 grants +9 coins', () => {
    const s = fixture({
      age: 2,
      wonders: [w('ephesos', 1), w('gizah'), w('gizah')],
      cities: [['Sawmill'], [], []],
      hands: [['Lumber Yard', 'x'], ['a', 'b'], ['c', 'd']],
    });
    const { state } = resolvePicks(s, [wonder(0), discard0, discard0]);
    expect(state.wonders[0]!.stagesBuilt).toBe(2);
    expect(state.coins[0]).toBe(3 + 9);
  });

  it('Olympia free-build is once per age and resets each age', () => {
    const s = fixture({
      wonders: [w('olympia', 2), w('gizah'), w('gizah')],
      coins: [0, 3, 3],
      hands: [['Palace', 'Stockade'], ['Ore Vein', 'y'], ['Stone Pit', 'z']],
    });
    const { state } = resolvePicks(s, [build(0, true), discard0, discard0]);
    expect(state.cities[0]).toContain('Palace'); // built free despite 0 coins
    expect(state.coins[0]).toBe(0);
    expect(state.olympiaUsedThisAge[0]).toBe(true);
    // Second olympia build the same age is rejected.
    expect(() => engine.applyAction(state, 'p0', build(0, true), makeCtx())).toThrow(IllegalActionError);

    // Age transition resets the flag.
    const endAge = fixture({
      age: 1,
      turn: 6,
      olympiaUsedThisAge: [true, true, true],
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Press']],
    });
    const after = resolvePicks(endAge, [discard0, discard0, discard0], makeCtx(2)).state;
    expect(after.age).toBe(2);
    expect(after.olympiaUsedThisAge).toEqual([false, false, false]);
  });
});

// ── Military ────────────────────────────────────────────────────────────────

describe('military at age end', () => {
  it('awards tokens vs both neighbours with ties scoring nothing', () => {
    const s = fixture({
      age: 1,
      turn: 6,
      cities: [['Stockade', 'Barracks'], [], ['Guard Tower']], // shields 2, 0, 1
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Press']],
    });
    const { state } = resolvePicks(s, [discard0, discard0, discard0], makeCtx(4));
    // shields 2/0/1; p0 beats both; p1 loses both; p2 loses to p0, beats p1.
    expect(state.militaryWins).toEqual([2, 0, 1]); // age I value 1
    expect(state.militaryLosses).toEqual([0, 2, 1]);
  });
});

// ── Halikarnassos ───────────────────────────────────────────────────────────

describe('Halikarnassos', () => {
  it('builds a card from the pile (including turn-6 auto-discards) for free', () => {
    const ctx = makeCtx(5);
    const s = fixture({
      age: 1,
      turn: 6,
      wonders: [w('halikarnassos', 1), w('gizah'), w('gizah')],
      cities: [['Foundry', 'Ore Vein'], [], []], // 3 ore for stage 2 (OOO)
      discard: ['Pawnshop'],
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Press']],
    });
    const r1 = resolvePicks(s, [wonder(0), discard0, discard0], ctx);
    expect(r1.state.phase).toBe('halikarnassos');
    expect(r1.state.pendingHalikarnassos).toBe(0);
    // 'Clay Pool' entered the pile as p1's turn-6 leftover.
    const idx = r1.state.discard.indexOf('Clay Pool');
    expect(idx).toBeGreaterThanOrEqual(0);
    const r2 = engine.applyAction(r1.state, 'p0', { type: 'discardBuild', discardIndex: idx }, ctx);
    expect(r2.state.cities[0]).toContain('Clay Pool');
    expect(r2.state.pendingHalikarnassos).toBeNull();
    expect(r2.state.age).toBe(2); // military ran, next age dealt
    expect(r2.state.phase).toBe('pick');
  });

  it('skips the window when the discard pile is empty', () => {
    const s = fixture({
      age: 1,
      turn: 2,
      wonders: [w('halikarnassos', 1), w('gizah'), w('gizah')],
      cities: [['Foundry', 'Ore Vein'], [], []],
      discard: [],
      hands: [['Lumber Yard', 'x'], ['Lumber Yard', 'y'], ['Ore Vein', 'z']],
    });
    // Neighbours build (not discard) so the pile stays empty.
    const { state } = resolvePicks(s, [wonder(0), build(0), build(0)]);
    expect(state.pendingHalikarnassos).toBeNull();
    expect(state.phase).toBe('pick');
    expect(state.turn).toBe(3);
  });

  it('forces a pick even when every pile card duplicates the city', () => {
    const s = fixture({
      phase: 'halikarnassos',
      pendingHalikarnassos: 0,
      cities: [['Pawnshop'], [], []],
      discard: ['Pawnshop'],
      hands: [['Lumber Yard'], ['Ore Vein'], ['Stone Pit']],
    });
    const r = engine.applyAction(s, 'p0', { type: 'discardBuild', discardIndex: 0 }, makeCtx());
    expect(r.state.cities[0]).toEqual(['Pawnshop', 'Pawnshop']);
    expect(r.state.phase).toBe('pick');
  });

  it('rejects a duplicate discard-build while non-duplicates remain', () => {
    const s = fixture({
      phase: 'halikarnassos',
      pendingHalikarnassos: 0,
      cities: [['Pawnshop'], [], []],
      discard: ['Pawnshop', 'Aqueduct'],
      hands: [['Lumber Yard'], ['Ore Vein'], ['Stone Pit']],
    });
    expect(() => engine.applyAction(s, 'p0', { type: 'discardBuild', discardIndex: 0 }, makeCtx())).toThrow(
      IllegalActionError,
    );
    const ok = engine.applyAction(s, 'p0', { type: 'discardBuild', discardIndex: 1 }, makeCtx());
    expect(ok.state.cities[0]).toContain('Aqueduct');
  });
});

// ── View redaction ──────────────────────────────────────────────────────────

describe('view redaction', () => {
  it('hides other players hands and unrevealed picks', () => {
    const s = engine.init(makePlayers(3), makeCtx(11));
    const submitted = engine.applyAction(s, 'p0', discard0, makeCtx(11)).state;

    const p1view = engine.view(submitted, 'p1');
    expect(p1view.hand).not.toBeNull(); // p1 sees own hand
    expect(p1view.pick).toBeNull(); // p1 has not submitted
    // No public player object carries a hand.
    for (const pp of p1view.players) expect('hand' in pp).toBe(false);
    // p0 has submitted but neither its pick nor its hand is exposed to p1.
    expect(p1view.players[0]!.hasSubmitted).toBe(true);
    // The only hand in the view is p1's own; p0's discarded card is not revealed.
    expect(p1view.players[0]!.city).toEqual([]);
    expect(JSON.stringify(p1view.players)).not.toContain('Lumber Yard');

    const p0view = engine.view(submitted, 'p0');
    expect(p0view.pick).toMatchObject({ use: 'discard', handIndex: 0 });

    const spec = engine.view(submitted, null);
    expect(spec.hand).toBeNull();
    expect(spec.players).toHaveLength(3);
  });

  it('shows the discard pile only to the Halikarnassos chooser', () => {
    const s = fixture({
      phase: 'halikarnassos',
      pendingHalikarnassos: 0,
      discard: ['Pawnshop', 'Aqueduct'],
    });
    expect(engine.view(s, 'p0').halikarnassos).toEqual({ chooser: 'p0', discardPile: ['Pawnshop', 'Aqueduct'] });
    expect(engine.view(s, 'p1').halikarnassos).toEqual({ chooser: 'p0', discardPile: [] });
    expect(engine.view(s, 'p1').discardCount).toBe(2);
  });
});

// ── Ended-screen linger ─────────────────────────────────────────────────────

describe('ended-screen linger', () => {
  it("keeps status 'active' after final scoring until a tick past the window", () => {
    const s = fixture({
      age: 3,
      turn: 6,
      hands: [['Lumber Yard', 'Ore Vein'], ['Stone Pit', 'Clay Pool'], ['Loom', 'Press']],
    });
    const { state } = resolvePicks(s, [discard0, discard0, discard0]); // ctx.now = 0

    // The game is over internally, but the shell must not be told yet.
    expect(state.phase).toBe('ended');
    expect(state.scores).not.toBeNull();
    expect(engine.status(state)).toEqual({ phase: 'active' });

    // Ticks inside the window change nothing.
    expect(engine.tick!(state, { now: ENDED_LINGER_MS - 1, rng: createRng(1) })).toBeNull();
    expect(engine.status(state)).toEqual({ phase: 'active' });

    // A tick past the window flips the reported status to ended.
    const flipped = engine.tick!(state, { now: ENDED_LINGER_MS + 1, rng: createRng(1) });
    expect(flipped).not.toBeNull();
    const status = engine.status(flipped!.state);
    expect(status.phase).toBe('ended');
    expect(status.phase === 'ended' && status.summary).toContain('share the greatest civilization');
  });
});

// ── Full scripted game ──────────────────────────────────────────────────────

function choose(state: State, seat: number): Action {
  const view = engine.view(state, state.players[seat]!.id);
  const hand = view.hand ?? [];
  const buildable = hand.find((h) => h.canBuild);
  if (buildable) return build(buildable.handIndex);
  if (hand[0]?.canWonder) return wonder(0);
  return discard0;
}

function autoPlay(seed: number, n: number): State {
  const ctx = makeCtx(seed);
  let state = engine.init(makePlayers(n), ctx);
  let guard = 0;
  while (state.phase !== 'ended' && guard++ < 2000) {
    if (state.phase === 'pick') {
      for (let i = 0; i < n; i++) {
        if (state.picks[i] === null) {
          state = engine.applyAction(state, state.players[i]!.id, choose(state, i), ctx).state;
        }
      }
    } else if (state.phase === 'halikarnassos') {
      const seat = state.pendingHalikarnassos!;
      const eligible = state.discard.findIndex((c) => !state.cities[seat]!.includes(c));
      const idx = eligible >= 0 ? eligible : 0;
      state = engine.applyAction(state, state.players[seat]!.id, { type: 'discardBuild', discardIndex: idx }, ctx).state;
    }
  }
  // Complete the ended-screen linger: a tick past the window flips status().
  const flipped = engine.tick!(state, { now: ENDED_LINGER_MS + 1, rng: ctx.rng });
  return flipped ? flipped.state : state;
}

describe('full scripted 3-player game', () => {
  it('plays to completion with exact final scores (seed 1)', () => {
    const state = autoPlay(1, 3);
    expect(engine.status(state).phase).toBe('ended');
    expect(state.wonders.map((x) => x.boardId)).toEqual(['babylon', 'olympia', 'rhodos']);
    expect(state.scores).toEqual([
      { player: 'p0', military: 9, treasury: 2, wonders: 0, civilian: 3, scientific: 26, commercial: 4, guilds: 0, total: 44, coins: 6 },
      { player: 'p1', military: -6, treasury: 1, wonders: 3, civilian: 30, scientific: 1, commercial: 1, guilds: 1, total: 31, coins: 3 },
      { player: 'p2', military: 9, treasury: 2, wonders: 0, civilian: 17, scientific: 13, commercial: 0, guilds: 6, total: 47, coins: 7 },
    ]);
    expect(state.winners).toEqual(['p2']);
    const status = engine.status(state);
    expect(status).toMatchObject({ phase: 'ended', winners: ['p2'] });
    expect(status.phase === 'ended' && status.summary).toBe('P2 builds the greatest civilization — 47 points');
  });

  it('completes for every player count 3..7', () => {
    for (let n = 3; n <= 7; n++) {
      const state = autoPlay(100 + n, n);
      expect(engine.status(state).phase).toBe('ended');
      expect(state.scores).toHaveLength(n);
      // Every card was drafted or discarded: no hands remain.
      expect(state.hands.every((h) => h.length === 0)).toBe(true);
    }
  });
});
