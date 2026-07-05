import { describe, expect, it } from 'vitest';
import { createRng, IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GamePlayer } from '@parlour/shared';
import { engine } from './engine.js';
import type { Action, State } from './engine.js';
import { WINNER_LINGER_MS } from './rules.js';

// -- test helpers -----------------------------------------------------------

function makePlayers(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player ${i}`, seat: i }));
}

function makeCtx(seed: number, now = 1_000): EngineCtx {
  return { now, rng: createRng(seed) };
}

/**
 * A decided game lingers (status stays 'active', winner on screen) until the
 * post-win window elapses; advance the clock past it via tick to reach the
 * ended status the shell acts on.
 */
function finishMatch(state: State, ctx: EngineCtx): State {
  expect(engine.status(state).phase).toBe('active');
  const ticked = engine.tick!(state, { now: ctx.now + WINNER_LINGER_MS, rng: ctx.rng });
  expect(ticked).not.toBeNull();
  return ticked!.state;
}

/** Indices in `key` (as seen by a spymaster view) matching `color`. */
function indicesOfColor(key: readonly string[], color: string): number[] {
  const out: number[] = [];
  key.forEach((c, i) => {
    if (c === color) out.push(i);
  });
  return out;
}

interface Deal {
  state: ReturnType<typeof engine.init>;
  ctx: EngineCtx;
  startingTeam: 'red' | 'blue';
  otherTeam: 'red' | 'blue';
  seats: ReturnType<typeof engine.view>['seats'];
  startSpymaster: string;
  startOperative: string;
  otherSpymaster: string;
  otherOperative: string;
  key: readonly string[];
}

function deal(seed: number, n = 4): Deal {
  const ctx = makeCtx(seed);
  const state = engine.init(makePlayers(n), ctx);
  const spectator = engine.view(state, null);
  const startingTeam = spectator.turn.team;
  const otherTeam = startingTeam === 'red' ? 'blue' : 'red';
  const seats = spectator.seats;
  const find = (team: 'red' | 'blue', role: 'spymaster' | 'operative') =>
    seats.find((s) => s.team === team && s.role === role)!.id;
  const startSpymaster = find(startingTeam, 'spymaster');
  const key = engine.view(state, startSpymaster).key!;

  return {
    state,
    ctx,
    startingTeam,
    otherTeam,
    seats,
    startSpymaster,
    startOperative: find(startingTeam, 'operative'),
    otherSpymaster: find(otherTeam, 'spymaster'),
    otherOperative: find(otherTeam, 'operative'),
    key,
  };
}

// -- setup --------------------------------------------------------------

describe('codenames: setup', () => {
  it('deals a valid 25-card board with the spec key composition', () => {
    const { state, key } = deal(1);
    const spectator = engine.view(state, null);

    expect(spectator.cards).toHaveLength(25);
    expect(new Set(spectator.cards.map((c) => c.word)).size).toBe(25);
    expect(spectator.cards.every((c) => c.color === null)).toBe(true);

    expect(key).toHaveLength(25);
    const counts = { red: 0, blue: 0, bystander: 0, assassin: 0 };
    for (const c of key) counts[c as keyof typeof counts]++;
    expect(counts.bystander).toBe(7);
    expect(counts.assassin).toBe(1);
    expect(counts.red + counts.blue).toBe(17);
    expect([counts.red, counts.blue].sort()).toEqual([8, 9]);

    expect(spectator.turn).toEqual({ team: spectator.turn.team, stage: 'clue', clue: null, guessesLeft: 0 });
    expect(spectator.winner).toBeNull();
  });

  it('gives the starting team 9 cards and assigns exactly one spymaster per team for 4 players', () => {
    const { state, startingTeam, key } = deal(2);
    const spectator = engine.view(state, null);

    expect(indicesOfColor(key, startingTeam)).toHaveLength(9);

    for (const team of ['red', 'blue'] as const) {
      const teamSeats = spectator.seats.filter((s) => s.team === team);
      expect(teamSeats).toHaveLength(2);
      expect(teamSeats.filter((s) => s.role === 'spymaster')).toHaveLength(1);
      expect(teamSeats.filter((s) => s.role === 'operative')).toHaveLength(1);
    }
  });

  it('is deterministic for a fixed seed', () => {
    const a = deal(7);
    const b = deal(7);
    expect(engine.view(a.state, null)).toEqual(engine.view(b.state, null));
  });
});

// -- view redaction -------------------------------------------------------

describe('codenames: view redaction', () => {
  it('reveals the full key only to spymasters, never to operatives or spectators', () => {
    const { state, seats } = deal(3);

    for (const seat of seats) {
      const view = engine.view(state, seat.id);
      if (seat.role === 'spymaster') {
        expect(view.key).toHaveLength(25);
      } else {
        expect(view.key).toBeUndefined();
      }
      expect(view.yourRole).toBe(seat.role);
      expect(view.yourTeam).toBe(seat.team);
    }

    const spectatorView = engine.view(state, null);
    expect(spectatorView.key).toBeUndefined();
    expect(spectatorView.yourRole).toBeNull();
    expect(spectatorView.yourTeam).toBeNull();

    // Serialize round-trip: no stray `key` leaks into non-spymaster JSON.
    const operative = seats.find((s) => s.role === 'operative')!;
    const serialized = JSON.parse(JSON.stringify(engine.view(state, operative.id)));
    expect('key' in serialized).toBe(false);
  });

  it('never leaks the color of an unrevealed card through the public cards array', () => {
    const { state } = deal(4);
    const spectator = engine.view(state, null);
    expect(spectator.cards.every((c) => c.color === null)).toBe(true);
  });
});

// -- clue / guess / endGuessing happy paths --------------------------------

describe('codenames: full scripted game to a win', () => {
  it("finds all of the starting team's cards under one big clue and wins", () => {
    const { state: s0, ctx, startingTeam, startSpymaster, startOperative, key, seats } = deal(5);
    const ownIndices = indicesOfColor(key, startingTeam);
    expect(ownIndices).toHaveLength(9);

    const clueResult = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'SWEEP', count: 9 },
      ctx,
    );
    expect(
      clueResult.events?.some(
        (e) => e.type === 'chat' && String(e['text']).includes(`'SWEEP 9'`),
      ),
    ).toBe(true);
    expect(engine.view(clueResult.state, null).turn).toEqual({
      team: startingTeam,
      stage: 'guess',
      clue: { word: 'SWEEP', count: 9 },
      guessesLeft: 10,
    });

    let state = clueResult.state;
    ownIndices.forEach((index, i) => {
      const result = engine.applyAction(state, startOperative, { type: 'guess', index }, ctx);
      state = result.state;
      expect(result.events).toContainEqual({ type: 'reveal', index, card: startingTeam });

      if (i < ownIndices.length - 1) {
        const view = engine.view(state, null);
        expect(view.winner).toBeNull();
        expect(view.turn).toEqual({
          team: startingTeam,
          stage: 'guess',
          clue: { word: 'SWEEP', count: 9 },
          guessesLeft: 10 - (i + 1),
        });
      }
    });

    const finalView = engine.view(state, null);
    expect(finalView.winner).toBe(startingTeam);
    expect(finalView.score[startingTeam]).toBe(0);

    const status = engine.status(finishMatch(state, ctx));
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.summary.toLowerCase()).toContain('last agent');
      const winnerIds = seats.filter((s) => s.team === startingTeam).map((s) => s.id);
      expect(status.winners.slice().sort()).toEqual(winnerIds.slice().sort());
    }
  });
});

describe('codenames: guess limit', () => {
  it('allows exactly count+1 guesses before the turn flips automatically', () => {
    const { state: s0, ctx, startingTeam, otherTeam, startSpymaster, startOperative, key } = deal(
      6,
    );
    const ownIndices = indicesOfColor(key, startingTeam);
    expect(ownIndices.length).toBeGreaterThanOrEqual(3);

    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'TWO', count: 2 },
      ctx,
    ).state;
    expect(engine.view(state, null).turn.guessesLeft).toBe(3);

    for (const guessesLeftBefore of [3, 2]) {
      const index = ownIndices.shift()!;
      const result = engine.applyAction(state, startOperative, { type: 'guess', index }, ctx);
      state = result.state;
      const turn = engine.view(state, null).turn;
      expect(turn.stage).toBe('guess');
      expect(turn.team).toBe(startingTeam);
      expect(turn.guessesLeft).toBe(guessesLeftBefore - 1);
    }

    // Third guess exhausts the count+1 budget and flips the turn even though
    // it was a correct guess of the team's own card.
    const lastIndex = ownIndices.shift()!;
    const result = engine.applyAction(state, startOperative, { type: 'guess', index: lastIndex }, ctx);
    state = result.state;
    const turn = engine.view(state, null).turn;
    expect(turn.team).toBe(otherTeam);
    expect(turn.stage).toBe('clue');
    expect(turn.clue).toBeNull();
    expect(engine.view(state, null).winner).toBeNull();
  });

  it('treats count 0 as unlimited guesses', () => {
    const { state: s0, ctx, startingTeam, startSpymaster, startOperative, key } = deal(8);
    const ownIndices = indicesOfColor(key, startingTeam);

    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'ALL', count: 0 },
      ctx,
    ).state;
    expect(engine.view(state, null).turn.guessesLeft).toBe('unlimited');

    // Guess several of the team's own cards in a row; turn must never flip
    // and guessesLeft must stay 'unlimited' as long as we stop short of
    // finding every one of the team's cards.
    const toGuess = ownIndices.slice(0, ownIndices.length - 1);
    for (const index of toGuess) {
      const result = engine.applyAction(state, startOperative, { type: 'guess', index }, ctx);
      state = result.state;
      const turn = engine.view(state, null).turn;
      expect(turn.team).toBe(startingTeam);
      expect(turn.stage).toBe('guess');
      expect(turn.guessesLeft).toBe('unlimited');
    }
    expect(engine.view(state, null).winner).toBeNull();
  });
});

describe('codenames: endGuessing', () => {
  it('lets an operative end the turn voluntarily, discarding remaining guesses', () => {
    const { state: s0, ctx, startingTeam, otherTeam, startSpymaster, startOperative } = deal(9);

    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'MANY', count: 5 },
      ctx,
    ).state;
    expect(engine.view(state, null).turn.guessesLeft).toBe(6);

    const result = engine.applyAction(state, startOperative, { type: 'endGuessing' }, ctx);
    state = result.state;

    expect(result.events).toContainEqual(
      expect.objectContaining({ type: 'chat', kind: 'system' }),
    );
    const turn = engine.view(state, null).turn;
    expect(turn.team).toBe(otherTeam);
    expect(turn.stage).toBe('clue');
    expect(turn.clue).toBeNull();
  });
});

// -- assassin ---------------------------------------------------------------

describe('codenames: assassin', () => {
  it('ends the game instantly in favor of the other team when the assassin is revealed', () => {
    const { state: s0, ctx, otherTeam, startSpymaster, startOperative, key, seats } = deal(10);
    const assassinIndex = key.indexOf('assassin');

    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'RISKY', count: 1 },
      ctx,
    ).state;

    const result = engine.applyAction(
      state,
      startOperative,
      { type: 'guess', index: assassinIndex },
      ctx,
    );
    state = result.state;

    expect(result.events).toContainEqual({ type: 'reveal', index: assassinIndex, card: 'assassin' });
    expect(engine.view(state, null).winner).toBe(otherTeam);

    const status = engine.status(finishMatch(state, ctx));
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect(status.summary.toLowerCase()).toContain('assassin');
      const winnerIds = seats.filter((s) => s.team === otherTeam).map((s) => s.id);
      expect(status.winners.slice().sort()).toEqual(winnerIds.slice().sort());
    }
  });
});

// -- opposing-team card can win the opponents' game --------------------------

describe('codenames: revealing the opposing color', () => {
  it("lets a wrong guess of the opposing team's last card win the game for them", () => {
    const {
      state: s0,
      ctx,
      startingTeam,
      otherTeam,
      startSpymaster,
      startOperative,
      otherSpymaster,
      otherOperative,
      key,
      seats,
    } = deal(11);
    const opposingIndices = indicesOfColor(key, otherTeam);
    expect(opposingIndices.length).toBeGreaterThanOrEqual(2);

    let state = s0;
    opposingIndices.forEach((index, round) => {
      // Starting team's turn: give a clue, then (wrongly) guess an opposing card.
      state = engine.applyAction(
        state,
        startSpymaster,
        { type: 'clue', word: `WRONG${round}`, count: 1 },
        ctx,
      ).state;
      const guess = engine.applyAction(
        state,
        startOperative,
        { type: 'guess', index },
        ctx,
      );
      state = guess.state;
      expect(guess.events).toContainEqual({ type: 'reveal', index, card: otherTeam });

      const isLast = round === opposingIndices.length - 1;
      if (!isLast) {
        expect(engine.status(state).phase).toBe('active');
        expect(engine.view(state, null).turn.team).toBe(otherTeam);

        // Other team's turn: give a clue then pass, revealing nothing, so
        // only the starting team's wrong guesses deplete their card count.
        state = engine.applyAction(
          state,
          otherSpymaster,
          { type: 'clue', word: `PASS${round}`, count: 1 },
          ctx,
        ).state;
        state = engine.applyAction(state, otherOperative, { type: 'endGuessing' }, ctx).state;
        expect(engine.view(state, null).turn.team).toBe(startingTeam);
      } else {
        expect(engine.view(state, null).winner).toBe(otherTeam);
        const status = engine.status(finishMatch(state, ctx));
        expect(status.phase).toBe('ended');
        if (status.phase === 'ended') {
          expect(status.summary.toLowerCase()).toContain('last agent');
          const winnerIds = seats.filter((s) => s.team === otherTeam).map((s) => s.id);
          expect(status.winners.slice().sort()).toEqual(winnerIds.slice().sort());
        }
      }
    });
  });
});

// -- illegal actions ----------------------------------------------------

describe('codenames: illegal actions', () => {
  it('rejects a spymaster attempting to guess', () => {
    const { state: s0, ctx, startSpymaster } = deal(12);
    const state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'HI', count: 1 },
      ctx,
    ).state;
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'guess', index: 0 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects a clue from the wrong team (out of turn)', () => {
    const { state, ctx, otherSpymaster } = deal(13);
    expect(() =>
      engine.applyAction(state, otherSpymaster, { type: 'clue', word: 'NOPE', count: 1 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects a second clue while already in the guessing stage', () => {
    const { state: s0, ctx, startSpymaster } = deal(14);
    const state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'FIRST', count: 1 },
      ctx,
    ).state;
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: 'SECOND', count: 1 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects a guess while still in the clue stage', () => {
    const { state, ctx, startOperative } = deal(15);
    expect(() =>
      engine.applyAction(state, startOperative, { type: 'guess', index: 0 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects endGuessing while still in the clue stage', () => {
    const { state, ctx, startOperative } = deal(16);
    expect(() => engine.applyAction(state, startOperative, { type: 'endGuessing' }, ctx)).toThrow(
      IllegalActionError,
    );
  });

  it('rejects guessing a card that has already been revealed', () => {
    const { state: s0, ctx, startSpymaster, startOperative, key } = deal(17);
    const index = indicesOfColor(key, 'bystander')[0]!;
    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'AGAIN', count: 5 },
      ctx,
    ).state;
    state = engine.applyAction(state, startOperative, { type: 'guess', index }, ctx).state;
    expect(() =>
      engine.applyAction(state, startOperative, { type: 'guess', index }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects a guess index out of range', () => {
    const { state: s0, ctx, startSpymaster, startOperative } = deal(18);
    const state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'RANGE', count: 1 },
      ctx,
    ).state;
    expect(() =>
      engine.applyAction(state, startOperative, { type: 'guess', index: 25 }, ctx),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(state, startOperative, { type: 'guess', index: -1 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects a clue word with spaces or bad length, and a count out of 0-9', () => {
    const { state, ctx, startSpymaster } = deal(19);
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: 'TWO WORDS', count: 1 }, ctx),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: '', count: 1 }, ctx),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(
        state,
        startSpymaster,
        { type: 'clue', word: 'A'.repeat(21), count: 1 },
        ctx,
      ),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: 'OK', count: -1 }, ctx),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: 'OK', count: 10 }, ctx),
    ).toThrow(IllegalActionError);
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: 'OK', count: 1.5 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects actions from a player not seated in the game', () => {
    const { state, ctx } = deal(20);
    expect(() =>
      engine.applyAction(state, 'ghost', { type: 'clue', word: 'HI', count: 1 }, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects an unrecognized action type', () => {
    const { state, ctx, startSpymaster } = deal(21);
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'bogus' } as unknown as Action, ctx),
    ).toThrow(IllegalActionError);
  });

  it('rejects any action once the game has been decided, even during the linger', () => {
    const { state: s0, ctx, startSpymaster, startOperative, key } = deal(22);
    const assassinIndex = key.indexOf('assassin');
    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'END', count: 1 },
      ctx,
    ).state;
    state = engine.applyAction(state, startOperative, { type: 'guess', index: assassinIndex }, ctx)
      .state;
    // The room lingers on the win (status still 'active'), but play is over:
    // every further action must be rejected immediately.
    expect(engine.status(state).phase).toBe('active');
    expect(() =>
      engine.applyAction(state, startSpymaster, { type: 'clue', word: 'AFTER', count: 1 }, ctx),
    ).toThrow(IllegalActionError);

    const finished = finishMatch(state, ctx);
    expect(engine.status(finished).phase).toBe('ended');
    expect(() =>
      engine.applyAction(finished, startSpymaster, { type: 'clue', word: 'AFTER', count: 1 }, ctx),
    ).toThrow(IllegalActionError);
  });
});

// -- post-win linger ----------------------------------------------------

describe('codenames: post-win linger', () => {
  function winNow(seed: number) {
    const dealt = deal(seed);
    const { state: s0, ctx, startSpymaster, startOperative, key } = dealt;
    const assassinIndex = key.indexOf('assassin');
    let state = engine.applyAction(
      s0,
      startSpymaster,
      { type: 'clue', word: 'OOPS', count: 1 },
      ctx,
    ).state;
    state = engine.applyAction(state, startOperative, { type: 'guess', index: assassinIndex }, ctx)
      .state;
    return { state, ctx, dealt };
  }

  it('keeps the room active (winner visible) until the linger elapses, then ends it', () => {
    const { state, ctx, dealt } = winNow(30);

    // Decided but not finished: the shell keeps the game mounted, and every
    // viewer's view carries the winner so the banner can render.
    expect(engine.status(state).phase).toBe('active');
    expect(engine.view(state, null).winner).toBe(dealt.otherTeam);

    // Mid-linger ticks are no-ops (server skips re-broadcasting).
    expect(engine.tick!(state, { now: ctx.now + WINNER_LINGER_MS - 1, rng: ctx.rng })).toBeNull();

    // Once the window passes, one tick flips the match to ended.
    const done = engine.tick!(state, { now: ctx.now + WINNER_LINGER_MS, rng: ctx.rng });
    expect(done).not.toBeNull();
    expect(engine.status(done!.state).phase).toBe('ended');

    // Ticking a finished game changes nothing further.
    expect(engine.tick!(done!.state, { now: ctx.now + WINNER_LINGER_MS * 2, rng: ctx.rng })).toBeNull();
  });

  it('never ticks an undecided game', () => {
    const { state, ctx } = deal(31);
    expect(engine.tick!(state, { now: ctx.now + WINNER_LINGER_MS * 10, rng: ctx.rng })).toBeNull();
  });
});
