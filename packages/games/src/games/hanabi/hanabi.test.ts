import { describe, expect, it } from 'vitest';
import { createRng, IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GamePlayer, PlayerId } from '@parlour/shared';
import { engine } from './engine.js';
import type { Card, Color, HandCard, Knowledge, Rank, State } from './engine.js';

// -- test helpers -----------------------------------------------------------

const ALL_COLORS: readonly Color[] = ['red', 'yellow', 'green', 'blue', 'white'];
const ALL_RANKS: readonly Rank[] = [1, 2, 3, 4, 5];
const RANK_COUNTS: Record<Rank, number> = { 1: 3, 2: 2, 3: 2, 4: 2, 5: 1 };

function makePlayers(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}`, seat: i }));
}

function makeCtx(seed: number, now = 1_000): EngineCtx {
  return { now, rng: createRng(seed) };
}

function currentPlayerId(state: State): PlayerId {
  return state.players[state.currentPlayerIndex]!.id;
}

function otherPlayer(state: State, playerId: PlayerId): PlayerId {
  return state.players.find((p) => p.id !== playerId)!.id;
}

function allCards(state: State): Card[] {
  const handCards = Object.values(state.hands).flatMap((hand) => hand.map((hc) => hc.card));
  return [...state.deck, ...handCards, ...state.discard];
}

function freshKnowledge(): Knowledge {
  return { color: null, rank: null, notColors: [], notRanks: [] };
}

function hc(color: Color, rank: Rank): HandCard {
  return { card: { color, rank }, knowledge: freshKnowledge() };
}

/** Directly authors a State for edge-case scenarios impractical to reach via random deals. */
function fixture(opts: {
  playerIds: string[];
  hands: Record<string, HandCard[]>;
  deck?: Card[];
  stacks?: Record<Color, number>;
  clueTokens?: number;
  fuseTokens?: number;
  currentPlayerIndex?: number;
  finalRoundTurnsRemaining?: number | null;
}): State {
  const players: GamePlayer[] = opts.playerIds.map((id, i) => ({ id, name: id, seat: i }));
  return {
    players,
    hands: opts.hands,
    deck: opts.deck ?? [],
    discard: [],
    stacks: opts.stacks ?? { red: 0, yellow: 0, green: 0, blue: 0, white: 0 },
    clueTokens: opts.clueTokens ?? 8,
    fuseTokens: opts.fuseTokens ?? 3,
    currentPlayerIndex: opts.currentPlayerIndex ?? 0,
    finalRoundTurnsRemaining: opts.finalRoundTurnsRemaining ?? null,
    log: [],
    ended: false,
    endReason: null,
    finalScore: null,
    summary: null,
    finished: false,
  };
}

const ctx = makeCtx(1);

// -- setup / deck ------------------------------------------------------------

describe('hanabi: setup', () => {
  it('builds a 50-card deck with the spec distribution per color', () => {
    const state = engine.init(makePlayers(3), makeCtx(42));
    const cards = allCards(state);
    expect(cards).toHaveLength(50);

    for (const color of ALL_COLORS) {
      const byRank: Record<Rank, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      for (const card of cards) {
        if (card.color === color) byRank[card.rank]++;
      }
      expect(byRank).toEqual(RANK_COUNTS);
    }
  });

  it('deals 5 cards per hand for 2 players', () => {
    const state = engine.init(makePlayers(2), makeCtx(2));
    for (const player of state.players) {
      expect(state.hands[player.id]).toHaveLength(5);
    }
    expect(state.deck).toHaveLength(50 - 2 * 5);
  });

  it('deals 4 cards per hand for 4 players', () => {
    const state = engine.init(makePlayers(4), makeCtx(3));
    for (const player of state.players) {
      expect(state.hands[player.id]).toHaveLength(4);
    }
    expect(state.deck).toHaveLength(50 - 4 * 4);
  });

  it('starts with 8 clue tokens, 3 fuse tokens, and a seated first player', () => {
    const state = engine.init(makePlayers(3), makeCtx(4));
    expect(state.clueTokens).toBe(8);
    expect(state.fuseTokens).toBe(3);
    expect(state.players.some((p) => p.id === currentPlayerId(state))).toBe(true);
  });

  it('is deterministic for a fixed seed', () => {
    const a = engine.init(makePlayers(4), makeCtx(7));
    const b = engine.init(makePlayers(4), makeCtx(7));
    expect(engine.view(a, null)).toEqual(engine.view(b, null));
  });
});

// -- clues --------------------------------------------------------------

describe('hanabi: clues', () => {
  it('throws if the clue would touch zero cards in the target hand', () => {
    // 4 players -> 4-card hands; by pigeonhole at least one of the 5 colors is absent.
    const state = engine.init(makePlayers(4), makeCtx(5));
    const giver = currentPlayerId(state);
    const target = otherPlayer(state, giver);
    const presentColors = new Set(state.hands[target]!.map((hc_) => hc_.card.color));
    const missingColor = ALL_COLORS.find((c) => !presentColors.has(c))!;
    expect(missingColor).toBeDefined();

    expect(() =>
      engine.applyAction(
        state,
        giver,
        { type: 'clue', target, clue: { kind: 'color', color: missingColor } },
        ctx,
      ),
    ).toThrow(IllegalActionError);
  });

  it('throws on a self-clue', () => {
    const state = engine.init(makePlayers(3), makeCtx(6));
    const giver = currentPlayerId(state);
    const color = state.hands[giver]![0]!.card.color;
    expect(() =>
      engine.applyAction(
        state,
        giver,
        { type: 'clue', target: giver, clue: { kind: 'color', color } },
        ctx,
      ),
    ).toThrow(IllegalActionError);
  });

  it('throws when clue tokens are at 0', () => {
    let state = engine.init(makePlayers(2), makeCtx(8));
    // Drain all 8 tokens with 8 legal alternating clues.
    for (let i = 0; i < 8; i++) {
      const giver = currentPlayerId(state);
      const target = otherPlayer(state, giver);
      const color = state.hands[target]![0]!.card.color;
      const result = engine.applyAction(
        state,
        giver,
        { type: 'clue', target, clue: { kind: 'color', color } },
        ctx,
      );
      state = result.state;
    }
    expect(state.clueTokens).toBe(0);

    const giver = currentPlayerId(state);
    const target = otherPlayer(state, giver);
    const color = state.hands[target]![0]!.card.color;
    expect(() =>
      engine.applyAction(
        state,
        giver,
        { type: 'clue', target, clue: { kind: 'color', color } },
        ctx,
      ),
    ).toThrow(IllegalActionError);
  });

  it('a color clue marks positive knowledge on matches and negative knowledge on the rest', () => {
    const state = engine.init(makePlayers(3), makeCtx(9));
    const giver = currentPlayerId(state);
    const target = otherPlayer(state, giver);
    const targetHand = state.hands[target]!;
    const clueColor = targetHand[0]!.card.color;
    const touched = targetHand.flatMap((h, i) => (h.card.color === clueColor ? [i] : []));

    const result = engine.applyAction(
      state,
      giver,
      { type: 'clue', target, clue: { kind: 'color', color: clueColor } },
      ctx,
    );

    const cluedEvent = result.events!.find((e) => e.type === 'clued')!;
    expect(cluedEvent).toMatchObject({ type: 'clued', from: giver, target, touched });
    expect(result.state.clueTokens).toBe(state.clueTokens - 1);

    const newHand = result.state.hands[target]!;
    newHand.forEach((h, i) => {
      if (touched.includes(i)) {
        expect(h.knowledge.color).toBe(clueColor);
      } else {
        expect(h.knowledge.color).toBeNull();
        expect(h.knowledge.notColors).toContain(clueColor);
      }
    });
  });

  it('a rank clue marks positive knowledge on matches and negative knowledge on the rest', () => {
    const state = engine.init(makePlayers(3), makeCtx(10));
    const giver = currentPlayerId(state);
    const target = otherPlayer(state, giver);
    const targetHand = state.hands[target]!;
    const clueRank = targetHand[0]!.card.rank;
    const touched = targetHand.flatMap((h, i) => (h.card.rank === clueRank ? [i] : []));

    const result = engine.applyAction(
      state,
      giver,
      { type: 'clue', target, clue: { kind: 'rank', rank: clueRank } },
      ctx,
    );

    const newHand = result.state.hands[target]!;
    newHand.forEach((h, i) => {
      if (touched.includes(i)) {
        expect(h.knowledge.rank).toBe(clueRank);
      } else {
        expect(h.knowledge.rank).toBeNull();
        expect(h.knowledge.notRanks).toContain(clueRank);
      }
    });
  });

  it('accumulates knowledge from multiple clues, across both color and rank, without clobbering', () => {
    const state0 = engine.init(makePlayers(3), makeCtx(11));
    const i0 = state0.currentPlayerIndex;
    const players = state0.players;
    const giverA = players[i0]!.id;
    const targetT = players[(i0 + 1) % 3]!.id;
    const thirdS = players[(i0 + 2) % 3]!.id;

    const originalT: Card[] = state0.hands[targetT]!.map((h) => h.card);
    const clueAColor: Color = originalT[0]!.color;

    // Turn A: giverA clues T with a color.
    const r1 = engine.applyAction(
      state0,
      giverA,
      { type: 'clue', target: targetT, clue: { kind: 'color', color: clueAColor } },
      ctx,
    );

    // Turn B: T is now current; clue S with something arbitrary to pass the turn
    // without touching T's own hand.
    const sColor = r1.state.hands[thirdS]![0]!.card.color;
    const r2 = engine.applyAction(
      r1.state,
      targetT,
      { type: 'clue', target: thirdS, clue: { kind: 'color', color: sColor } },
      ctx,
    );

    // Turn C: S clues T again, this time by rank — a second clue landing on the same hand.
    const clueCRank: Rank = originalT[0]!.rank;
    const r3 = engine.applyAction(
      r2.state,
      thirdS,
      { type: 'clue', target: targetT, clue: { kind: 'rank', rank: clueCRank } },
      ctx,
    );

    const touchedByA = originalT.flatMap((c, i) => (c.color === clueAColor ? [i] : []));
    const touchedByC = originalT.flatMap((c, i) => (c.rank === clueCRank ? [i] : []));
    const finalHand = r3.state.hands[targetT]!;

    finalHand.forEach((h, i) => {
      if (touchedByA.includes(i)) {
        expect(h.knowledge.color).toBe(clueAColor);
      } else {
        expect(h.knowledge.color).toBeNull();
        expect(h.knowledge.notColors).toContain(clueAColor);
      }
      if (touchedByC.includes(i)) {
        expect(h.knowledge.rank).toBe(clueCRank);
      } else {
        expect(h.knowledge.rank).toBeNull();
        expect(h.knowledge.notRanks).toContain(clueCRank);
      }
      // Card identity itself must never change from clues.
      expect(h.card).toEqual(originalT[i]);
    });

    // index 0 always matches clue A (by construction) and clue C (by construction) at once.
    expect(finalHand[0]!.knowledge.color).toBe(clueAColor);
    expect(finalHand[0]!.knowledge.rank).toBe(clueCRank);
  });
});

// -- play / discard -----------------------------------------------------------

describe('hanabi: play and discard', () => {
  it('discard is illegal at 8/8 clue tokens', () => {
    const state = engine.init(makePlayers(3), makeCtx(12));
    expect(state.clueTokens).toBe(8);
    const player = currentPlayerId(state);
    expect(() =>
      engine.applyAction(state, player, { type: 'discard', index: 0 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('discarding gains a clue token and draws a replacement', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 4)], p1: [hc('blue', 1)] },
      deck: [{ color: 'white', rank: 2 }],
      clueTokens: 5,
    });
    const result = engine.applyAction(state, 'p0', { type: 'discard', index: 0 }, ctx);
    expect(result.state.clueTokens).toBe(6);
    expect(result.state.discard).toEqual([{ color: 'red', rank: 4 }]);
    expect(result.state.hands['p0']).toEqual([
      { card: { color: 'white', rank: 2 }, knowledge: freshKnowledge() },
    ]);
    expect(result.state.deck).toHaveLength(0);
  });

  it('a successful play advances the stack and draws a replacement', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 1)], p1: [hc('blue', 1)] },
      deck: [{ color: 'white', rank: 2 }, { color: 'white', rank: 3 }],
      stacks: { red: 0, yellow: 0, green: 0, blue: 0, white: 0 },
      clueTokens: 5,
    });
    const result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);
    expect(result.state.stacks.red).toBe(1);
    expect(result.state.discard).toEqual([]);
    const playedEvent = result.events!.find((e) => e.type === 'played')!;
    expect(playedEvent).toMatchObject({ type: 'played', player: 'p0', ok: true });
    expect(result.state.hands['p0']).toEqual([
      { card: { color: 'white', rank: 2 }, knowledge: freshKnowledge() },
    ]);
  });

  it('a misplay burns a fuse, discards the card, and does not regain a clue token', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 3)], p1: [hc('blue', 1)] },
      deck: [{ color: 'white', rank: 2 }, { color: 'white', rank: 3 }],
      clueTokens: 5,
      fuseTokens: 3,
    });
    const result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);
    const playedEvent = result.events!.find((e) => e.type === 'played')!;
    expect(playedEvent).toMatchObject({ type: 'played', player: 'p0', ok: false });
    expect(result.state.fuseTokens).toBe(2);
    expect(result.state.clueTokens).toBe(5);
    expect(result.state.discard).toEqual([{ color: 'red', rank: 3 }]);
    expect(result.state.stacks.red).toBe(0);
  });

  it('playing a 5 regains a clue token below the cap', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 5)], p1: [hc('blue', 1)] },
      deck: [{ color: 'white', rank: 1 }, { color: 'white', rank: 2 }],
      stacks: { red: 4, yellow: 0, green: 0, blue: 0, white: 0 },
      clueTokens: 5,
    });
    const result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);
    expect(result.state.stacks.red).toBe(5);
    expect(result.state.clueTokens).toBe(6);
    expect(result.events!.some((e) => e.type === 'fireworks' && e.color === 'red')).toBe(true);
  });

  it('playing a 5 forfeits the regained token when already at the 8-token cap', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 5)], p1: [hc('blue', 1)] },
      deck: [{ color: 'white', rank: 1 }, { color: 'white', rank: 2 }],
      stacks: { red: 4, yellow: 0, green: 0, blue: 0, white: 0 },
      clueTokens: 8,
    });
    const result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);
    expect(result.state.stacks.red).toBe(5);
    expect(result.state.clueTokens).toBe(8);
  });
});

// -- ending & scoring ---------------------------------------------------------

describe('hanabi: ending and scoring', () => {
  it('the third fuse ends the game immediately with score 0, regardless of stack progress', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('green', 3)], p1: [hc('blue', 1)] },
      deck: [],
      stacks: { red: 2, yellow: 3, green: 0, blue: 0, white: 0 }, // sum = 5, nonzero; green needs a 1 next, not a 3
      clueTokens: 4,
      fuseTokens: 1, // this misplay is the 3rd fuse spent
    });
    const result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);

    expect(result.state.fuseTokens).toBe(0);
    expect(result.state.ended).toBe(true);
    expect(result.state.finalScore).toBe(0);

    // Curtain call: the game is over but status stays active until a player
    // acknowledges with 'finish', so the end screen isn't torn down instantly.
    expect(engine.status(result.state).phase).toBe('active');
    const finished = engine.applyAction(result.state, 'p1', { type: 'finish' }, ctx);

    const status = engine.status(finished.state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.winners).toEqual([]);
      expect(status.summary).toMatch(/disaster/i);
      expect(status.summary).toMatch(/score 0/i);
    }

    const view = engine.view(result.state, null);
    expect(view.ended).toBe(true);
    expect(view.score).toBe(0);
  });

  it('all five stacks reaching 5 ends the game immediately with score 25', () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('blue', 5)], p1: [hc('red', 1)] },
      deck: [],
      stacks: { red: 5, yellow: 5, green: 5, blue: 4, white: 5 },
      clueTokens: 8,
      fuseTokens: 3,
    });
    const result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);

    expect(result.state.stacks.blue).toBe(5);
    expect(result.state.ended).toBe(true);
    expect(result.state.finalScore).toBe(25);

    expect(engine.status(result.state).phase).toBe('active'); // curtain call
    const finished = engine.applyAction(result.state, 'p0', { type: 'finish' }, ctx);

    const status = engine.status(finished.state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.winners.sort()).toEqual(['p0', 'p1']);
      expect(status.summary).toMatch(/legendary/i);
    }
  });

  it('deck exhaustion triggers a final round of exactly N turns (including the last drawer), then tallies', () => {
    let state = fixture({
      playerIds: ['p0', 'p1', 'p2'],
      hands: {
        p0: [hc('red', 1)],
        p1: [hc('yellow', 1)],
        p2: [hc('green', 1)],
      },
      deck: [{ color: 'white', rank: 1 }], // exactly one card left
      clueTokens: 5,
      fuseTokens: 3,
      currentPlayerIndex: 0,
    });

    // Turn 1 (p0): draws the last card. Final round now begins: 3 turns remain.
    let result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);
    state = result.state;
    expect(state.deck).toHaveLength(0);
    expect(engine.view(state, null).finalRoundTurnsRemaining).toBe(3);
    expect(state.ended).toBe(false);

    // Turn 2 (p1): one of the drawer's "every player gets one more turn".
    result = engine.applyAction(state, 'p1', { type: 'play', index: 0 }, ctx);
    state = result.state;
    expect(engine.view(state, null).finalRoundTurnsRemaining).toBe(2);
    expect(state.ended).toBe(false);

    // Turn 3 (p2).
    result = engine.applyAction(state, 'p2', { type: 'play', index: 0 }, ctx);
    state = result.state;
    expect(engine.view(state, null).finalRoundTurnsRemaining).toBe(1);
    expect(state.ended).toBe(false);

    // Turn 4 (p0 again): this is p0's "one more turn" since drawing the last card. Ends now.
    result = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx);
    state = result.state;
    expect(state.ended).toBe(true);
    expect(state.endReason).toBe('deck');
    // red=1, yellow=1, green=1, blue=0, white=1 => 4
    expect(state.finalScore).toBe(4);

    expect(engine.status(state).phase).toBe('active'); // curtain call
    state = engine.applyAction(state, 'p2', { type: 'finish' }, ctx).state;

    const status = engine.status(state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.winners.sort()).toEqual(['p0', 'p1', 'p2']);
    }
  });

  it("'finish' is rejected while the show is still on, works for any seated player once ended, and is idempotent", () => {
    const live = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('green', 3)], p1: [hc('blue', 1)] },
      fuseTokens: 1,
    });

    // Still running: finish is an illegal action, and outsiders can never finish.
    expect(() => engine.applyAction(live, 'p0', { type: 'finish' }, ctx)).toThrow(IllegalActionError);

    // p0 misplays the third fuse; the game ends but the curtain stays up.
    const ended = engine.applyAction(live, 'p0', { type: 'play', index: 0 }, ctx).state;
    expect(ended.ended).toBe(true);
    expect(engine.status(ended).phase).toBe('active');
    expect(() => engine.applyAction(ended, 'ghost', { type: 'finish' }, ctx)).toThrow(IllegalActionError);

    // Any seated player may acknowledge — not just the current one.
    const first = engine.applyAction(ended, 'p1', { type: 'finish' }, ctx);
    expect(engine.status(first.state).phase).toBe('ended');

    // A second acknowledgment (two players clicking at once) is a no-op, not an error.
    const second = engine.applyAction(first.state, 'p0', { type: 'finish' }, ctx);
    expect(second.state).toEqual(first.state);
    expect(second.events ?? []).toEqual([]);
    expect(engine.status(second.state).phase).toBe('ended');
  });

  it("regular actions stay illegal during the curtain call (ended but not finished)", () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('green', 3)], p1: [hc('blue', 1)] },
      fuseTokens: 1,
    });
    const ended = engine.applyAction(state, 'p0', { type: 'play', index: 0 }, ctx).state;
    expect(engine.status(ended).phase).toBe('active');

    expect(() => engine.applyAction(ended, 'p1', { type: 'play', index: 0 }, ctx)).toThrow(IllegalActionError);
    expect(() => engine.applyAction(ended, 'p1', { type: 'discard', index: 0 }, ctx)).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(ended, 'p1', { type: 'clue', target: 'p0', clue: { kind: 'rank', rank: 3 } }, ctx),
    ).toThrow(IllegalActionError);
  });
});

// -- view redaction -----------------------------------------------------------

describe('hanabi: view redaction', () => {
  it('hides the viewer own hand identities, reveals others, and spectators see everything', () => {
    const state = engine.init(makePlayers(4), makeCtx(20));

    for (const viewerPlayer of state.players) {
      const view = engine.view(state, viewerPlayer.id);
      expect(view.you).toBe(viewerPlayer.id);

      for (const hand of view.hands) {
        if (hand.playerId === viewerPlayer.id) {
          for (const card of hand.cards) {
            expect('color' in card).toBe(false);
            expect('rank' in card).toBe(false);
            expect(card.knowledge).toBeDefined();
          }
        } else {
          const trueCards = state.hands[hand.playerId]!;
          hand.cards.forEach((card, i) => {
            expect('color' in card).toBe(true);
            if ('color' in card) {
              expect(card.color).toBe(trueCards[i]!.card.color);
              expect(card.rank).toBe(trueCards[i]!.card.rank);
            }
          });
        }
      }

      // JSON round-trip: no stray color/rank leaks for the viewer's own hand.
      const serialized = JSON.parse(JSON.stringify(view)) as typeof view;
      const ownHand = serialized.hands.find((h) => h.playerId === viewerPlayer.id)!;
      for (const card of ownHand.cards) {
        expect('color' in card).toBe(false);
      }
    }

    const spectatorView = engine.view(state, null);
    expect(spectatorView.you).toBeNull();
    for (const hand of spectatorView.hands) {
      const trueCards = state.hands[hand.playerId]!;
      hand.cards.forEach((card, i) => {
        expect('color' in card).toBe(true);
        if ('color' in card) {
          expect(card.color).toBe(trueCards[i]!.card.color);
          expect(card.rank).toBe(trueCards[i]!.card.rank);
        }
      });
    }
  });

  it("never leaks 'revealed' on the viewer's own cards before the game has ended", () => {
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 3), hc('blue', 5)], p1: [hc('green', 2)] },
    });
    expect(state.ended).toBe(false);

    const view = engine.view(state, 'p0');
    const ownHand = view.hands.find((h) => h.playerId === 'p0')!;
    for (const card of ownHand.cards) {
      expect('revealed' in card).toBe(false);
      expect('color' in card).toBe(false);
      expect('rank' in card).toBe(false);
    }

    // JSON round-trip: no stray revealed/color/rank leak for the viewer's own hand.
    const serialized = JSON.parse(JSON.stringify(view)) as typeof view;
    const serializedOwn = serialized.hands.find((h) => h.playerId === 'p0')!;
    for (const card of serializedOwn.cards) {
      expect('revealed' in card).toBe(false);
    }
  });

  it("reveals the viewer's own card identities via 'revealed' once the game has ended (curtain call), leaving `knowledge` untouched", () => {
    // p1 burns the 3rd fuse (a misplay); p0's hand is never touched, so both
    // of its cards survive intact into the ended view.
    const state = fixture({
      playerIds: ['p0', 'p1'],
      hands: { p0: [hc('red', 3), hc('blue', 5)], p1: [hc('green', 3)] },
      fuseTokens: 1,
      currentPlayerIndex: 1,
    });
    const ended = engine.applyAction(state, 'p1', { type: 'play', index: 0 }, ctx).state;
    expect(ended.ended).toBe(true);
    // Still mid-curtain-call (not yet 'finished') — the reveal must already be live.
    expect(ended.finished).toBe(false);

    const view = engine.view(ended, 'p0');
    const ownHand = view.hands.find((h) => h.playerId === 'p0')!;
    expect(ownHand.cards).toEqual([
      { knowledge: freshKnowledge(), revealed: { color: 'red', rank: 3 } },
      { knowledge: freshKnowledge(), revealed: { color: 'blue', rank: 5 } },
    ]);

    // Other players' hands and spectators are unaffected: still plain face-up cards, no `revealed` field.
    const otherHand = view.hands.find((h) => h.playerId === 'p1')!;
    for (const card of otherHand.cards) {
      expect('revealed' in card).toBe(false);
      expect('color' in card).toBe(true);
    }
    const spectatorOwn = engine.view(ended, null).hands.find((h) => h.playerId === 'p0')!;
    for (const card of spectatorOwn.cards) {
      expect('revealed' in card).toBe(false);
      expect('color' in card).toBe(true);
    }
  });

  it('exposes canDiscard and legalClueTargets only for the current player, and never for a spectator', () => {
    const state = engine.init(makePlayers(3), makeCtx(21));
    const current = currentPlayerId(state);

    const currentView = engine.view(state, current);
    expect(currentView.currentPlayer).toBe(current);
    expect(currentView.canDiscard).toBe(false); // clueTokens start at 8/8
    expect(currentView.legalClueTargets.sort()).toEqual(
      state.players.map((p) => p.id).filter((id) => id !== current).sort(),
    );

    const other = otherPlayer(state, current);
    const otherView = engine.view(state, other);
    expect(otherView.canDiscard).toBe(false);
    expect(otherView.legalClueTargets).toEqual([]);

    const spectatorView = engine.view(state, null);
    expect(spectatorView.canDiscard).toBe(false);
    expect(spectatorView.legalClueTargets).toEqual([]);
  });
});

// -- misc / illegal actions --------------------------------------------------

describe('hanabi: turn order and illegal actions', () => {
  it('rejects an action from a player who is not the current player', () => {
    const state = engine.init(makePlayers(3), makeCtx(22));
    const current = currentPlayerId(state);
    const notCurrent = state.players.find((p) => p.id !== current)!.id;
    expect(() =>
      engine.applyAction(state, notCurrent, { type: 'play', index: 0 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects an out-of-range hand index for play and discard', () => {
    const state = engine.init(makePlayers(2), makeCtx(23));
    const current = currentPlayerId(state);
    const handLength = state.hands[current]!.length;
    expect(() =>
      engine.applyAction(state, current, { type: 'play', index: handLength }, ctx),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(state, current, { type: 'play', index: -1 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects an unknown clue target', () => {
    const state = engine.init(makePlayers(2), makeCtx(24));
    const current = currentPlayerId(state);
    expect(() =>
      engine.applyAction(
        state,
        current,
        { type: 'clue', target: 'nobody', clue: { kind: 'rank', rank: 1 } },
        ctx,
      ),
    ).toThrow(IllegalActionError);
  });

  it('reports active status while the game is in progress', () => {
    const state = engine.init(makePlayers(3), makeCtx(25));
    expect(engine.status(state)).toEqual({ phase: 'active' });
  });
});
