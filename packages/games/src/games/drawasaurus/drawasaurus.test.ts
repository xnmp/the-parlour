import { describe, expect, it } from 'vitest';
import { IllegalActionError, type EngineCtx, type GamePlayer, type Rng } from '@parlour/shared';
import { engine } from './engine.js';
import type { Action, StrokeInput } from './engine.js';

/**
 * Behavioral tests, driven only through the public GameEngine API
 * (init/applyAction/tick/view/status) — see docs/games/drawasaurus.md
 * "Tests" for the checklist these cover.
 */

function players(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Player${i}`, seat: i }));
}

/**
 * A deterministic Rng test double. `pick` returns the next queued value if
 * it's actually present in the candidate pool, otherwise falls back to the
 * pool's first element — so tests can force specific words/hint positions
 * only where they care, and stay fully deterministic everywhere else.
 */
function testRng(pickQueue: readonly unknown[] = []): Rng {
  const queue = [...pickQueue];
  return {
    next: () => 0,
    int: () => 0,
    pick: <T>(items: readonly T[]): T => {
      if (queue.length > 0) {
        const want = queue.shift();
        const found = items.find((item) => item === want);
        if (found !== undefined) return found;
      }
      const first = items[0];
      if (first === undefined) throw new Error('testRng: pick from empty array');
      return first;
    },
    shuffle: <T>(items: readonly T[]): T[] => [...items],
  };
}

function ctx(now: number, pickQueue: readonly unknown[] = []): EngineCtx {
  return { now, rng: testRng(pickQueue) };
}

describe('deadlines', () => {
  it('offers a 10s choose deadline and a 90s draw deadline', () => {
    let state = engine.init(players(2), ctx(1_000));
    const choosing = engine.view(state, null);
    expect(choosing.phase).toBe('choosing');
    expect(choosing.deadline).toBe(11_000);

    const word = engine.view(state, choosing.drawer).wordChoices![0]!;
    state = engine.applyAction(state, choosing.drawer, { type: 'chooseWord', word }, ctx(2_000)).state;

    const drawing = engine.view(state, null);
    expect(drawing.phase).toBe('drawing');
    expect(drawing.deadline).toBe(92_000);
  });
});

describe('view redaction', () => {
  it('hides wordChoices from non-drawers and the word from non-drawers while drawing', () => {
    let state = engine.init(players(3), ctx(0));
    expect(engine.view(state, null).drawer).toBe('p0');

    const drawerChoosing = engine.view(state, 'p0');
    expect(drawerChoosing.wordChoices).toHaveLength(3);
    expect(drawerChoosing.word).toBeNull();
    expect(engine.view(state, 'p1').wordChoices).toBeNull();
    expect(engine.view(state, null).wordChoices).toBeNull();

    const word = drawerChoosing.wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

    expect(engine.view(state, 'p0').word).toBe(word);
    expect(engine.view(state, 'p0').wordChoices).toBeNull();
    expect(engine.view(state, 'p1').word).toBeNull();
    expect(engine.view(state, null).word).toBeNull();
    const guesserMask = engine.view(state, 'p1').hintMask!;
    expect(guesserMask.length).toBe(word.length);
    expect(guesserMask).not.toContain(word[0]);

    state = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(1_000)).state;
    state = engine.applyAction(state, 'p2', { type: 'chat', text: word }, ctx(1_000)).state;
    expect(engine.view(state, null).phase).toBe('reveal');
    expect(engine.view(state, null).word).toBe(word);
    expect(engine.view(state, 'p1').word).toBe(word);
  });

  it('shows the word length as underscores immediately, spaces preserved for multi-word entries', () => {
    let state = engine.init(players(2), ctx(0, ['POST OFFICE']));
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word: 'POST OFFICE' }, ctx(0)).state;
    expect(engine.view(state, 'p1').hintMask).toBe('____ ______');
  });
});

describe('all-guessed early end', () => {
  it('keeps drawing while only some eligible guessers have guessed, and ends once all have', () => {
    let state = engine.init(players(3), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

    state = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(1_000)).state;
    expect(engine.view(state, null).phase).toBe('drawing');

    state = engine.applyAction(state, 'p2', { type: 'chat', text: word }, ctx(2_000)).state;
    expect(engine.view(state, null).phase).toBe('reveal');
  });
});

describe('drawer scoring', () => {
  it('scores -5 when nobody guesses correctly', () => {
    let state = engine.init(players(7), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

    const result = engine.tick!(state, ctx(90_000))!;
    state = result.state;
    expect(engine.view(state, null).phase).toBe('reveal');
    expect(engine.view(state, null).scores.find((s) => s.playerId === 'p0')!.score).toBe(-5);
    expect(engine.view(state, null).turnDeltas!.find((d) => d.playerId === 'p0')!.delta).toBe(-5);
  });

  it('scores +34 when 5 of 6 eligible guessers guess correctly (7-player table)', () => {
    let state = engine.init(players(7), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

    for (const guesser of ['p1', 'p2', 'p3', 'p4', 'p5']) {
      state = engine.applyAction(state, guesser, { type: 'chat', text: word }, ctx(1_000)).state;
    }
    expect(engine.view(state, null).phase).toBe('drawing'); // p6 never guesses

    const result = engine.tick!(state, ctx(90_000))!;
    state = result.state;
    expect(engine.view(state, null).phase).toBe('reveal');
    expect(engine.view(state, null).scores.find((s) => s.playerId === 'p0')!.score).toBe(34);
  });
});

describe('guesser scoring formula', () => {
  const cases: Array<[number, number]> = [
    [90_000, 50], // instant guess
    [67_500, 40],
    [45_000, 30],
    [22_500, 20],
    [0, 10], // buzzer-beater floor
  ];

  for (const [timeLeftMs, expectedPoints] of cases) {
    it(`awards ${expectedPoints} points with ${timeLeftMs}ms left (monotonic decay)`, () => {
      let state = engine.init(players(2), ctx(0));
      const word = engine.view(state, 'p0').wordChoices![0]!;
      state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

      const guessAt = 90_000 - timeLeftMs;
      const result = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(guessAt));
      const guessedEvent = result.events!.find((e) => e.type === 'guessed')!;
      expect(guessedEvent.points).toBe(expectedPoints);
    });
  }
});

describe('skipped turn (choose-timeout)', () => {
  it('is a no-op before the deadline, and skips the turn (no drawer delta) once reached', () => {
    let state = engine.init(players(2), ctx(0));
    expect(engine.view(state, null).deadline).toBe(10_000);

    expect(engine.tick!(state, ctx(9_999))).toBeNull();

    const result = engine.tick!(state, ctx(10_000));
    expect(result).not.toBeNull();
    state = result!.state;

    const skipLine = result!.events!.find((e) => e.type === 'chat')!;
    expect(skipLine).toMatchObject({
      kind: 'system',
      text: 'Player0 was skipped for not choosing a word in time.',
    });

    const after = engine.view(state, null);
    expect(after.phase).toBe('choosing'); // straight to the next drawer, no reveal
    expect(after.drawer).toBe('p1');
    expect(after.scores.find((s) => s.playerId === 'p0')!.score).toBe(0);
  });
});

describe('chat routing while drawing', () => {
  function setup(n = 3) {
    let state = engine.init(players(n), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;
    return { state, word };
  }

  it('suppresses drawer chat containing the word, to the drawer only', () => {
    const { state, word } = setup();
    const result = engine.applyAction(
      state,
      'p0',
      { type: 'chat', text: `it looks like a ${word.toLowerCase()}` },
      ctx(1_000),
    );
    expect(result.events).toEqual([
      { type: 'chat', from: '⁂', kind: 'system', text: 'no spoilers from the artist', to: ['p0'], ts: 1_000 },
    ]);
  });

  it('broadcasts drawer chat that does not contain the word', () => {
    const { state } = setup();
    const result = engine.applyAction(state, 'p0', { type: 'chat', text: 'good luck!' }, ctx(1_000));
    expect(result.events).toEqual([
      { type: 'chat', from: 'Player0', kind: 'player', text: 'good luck!', ts: 1_000 },
    ]);
  });

  it('never broadcasts the guessed word text; only the guesser gets a private reveal', () => {
    const { state, word } = setup();
    const result = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(1_000));

    const broadcastLine = result.events!.find((e) => e.type === 'chat' && e.to === undefined)!;
    expect(broadcastLine.text).not.toContain(word);
    expect(broadcastLine).toMatchObject({ from: '⁂', kind: 'system', text: 'Player1 guessed the word! (+50)' });

    const privateLine = result.events!.find((e) => e.type === 'chat' && Array.isArray(e.to))!;
    expect(privateLine).toMatchObject({ text: `You got it: ${word} (+50)`, to: ['p1'] });

    const guessedEvent = result.events!.find((e) => e.type === 'guessed')!;
    expect(guessedEvent).toMatchObject({ player: 'p1', points: 50 });

    expect(engine.view(result.state, null).guessedBy).toEqual(['Player1']);
    expect(engine.view(result.state, 'p1').youGuessedIt).toBe(true);
    expect(engine.view(result.state, 'p1').yourPoints).toBe(50);
  });

  it('suppresses a post-guess leak from someone who already guessed', () => {
    const { state, word } = setup(3);
    const afterGuess = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(1_000)).state;
    const result = engine.applyAction(
      afterGuess,
      'p1',
      { type: 'chat', text: `yes it was ${word.toLowerCase()}` },
      ctx(2_000),
    );
    expect(result.events).toEqual([
      { type: 'chat', from: '⁂', kind: 'system', text: 'shh — some are still guessing', to: ['p1'], ts: 2_000 },
    ]);
  });

  it('still broadcasts chat from someone who already guessed, if it does not leak the word', () => {
    const { state, word } = setup(3);
    const afterGuess = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(1_000)).state;
    const result = engine.applyAction(afterGuess, 'p1', { type: 'chat', text: 'nice drawing' }, ctx(2_000));
    expect(result.events).toEqual([
      { type: 'chat', from: 'Player1', kind: 'player', text: 'nice drawing', ts: 2_000 },
    ]);
  });

  it('broadcasts an incorrect guess normally — one shared stream', () => {
    const { state } = setup(3);
    const result = engine.applyAction(state, 'p1', { type: 'chat', text: 'not sure what this is' }, ctx(1_000));
    expect(result.events).toEqual([
      { type: 'chat', from: 'Player1', kind: 'player', text: 'not sure what this is', ts: 1_000 },
    ]);
  });

  it('treats drawer chat outside the drawing phase as plain chat, not an error', () => {
    const state = engine.init(players(2), ctx(0));
    const drawer = engine.view(state, null).drawer;
    const drawerName = state.players.find((p) => p.id === drawer)!.name;
    const result = engine.applyAction(state, drawer, { type: 'chat', text: 'thinking...' }, ctx(500));
    expect(result.events).toEqual([
      { type: 'chat', from: drawerName, kind: 'player', text: 'thinking...', ts: 500 },
    ]);
  });

  it('broadcasts chat to everyone during the reveal interstitial — one shared stream', () => {
    let state = engine.init(players(2), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;
    state = engine.applyAction(state, 'p1', { type: 'chat', text: word }, ctx(0)).state; // all-guessed -> reveal
    expect(engine.view(state, null).phase).toBe('reveal');

    const result = engine.applyAction(state, 'p0', { type: 'chat', text: 'gg' }, ctx(1_000));
    expect(result.events).toEqual([{ type: 'chat', from: 'Player0', kind: 'player', text: 'gg', ts: 1_000 }]);
  });
});

describe('hint schedule', () => {
  it('reveals one letter at 45s remaining, a second at 18s only for 8+ letter words, preserving spacing', () => {
    let state = engine.init(players(2), ctx(0, ['ICE CREAM']));
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word: 'ICE CREAM' }, ctx(0)).state;

    // ICE CREAM: I(0) C(1) E(2) ' '(3) C(4) R(5) E(6) A(7) M(8) — 8 letters, qualifies for a 2nd hint.
    expect(engine.tick!(state, ctx(44_000))).toBeNull(); // 46s left: too early

    let result = engine.tick!(state, ctx(45_000, [5]))!; // 45s left: reveal index 5 ('R')
    expect(result).not.toBeNull();
    state = result.state;
    let mask = engine.view(state, 'p1').hintMask!;
    expect(mask).toHaveLength(9);
    expect(mask[3]).toBe(' ');
    expect(mask[5]).toBe('R');
    expect(mask.split('').filter((c) => c === '_').length).toBe(7);

    expect(engine.tick!(state, ctx(71_999))).toBeNull(); // 18.001s left: too early for 2nd hint

    result = engine.tick!(state, ctx(72_000, [7]))!; // 18s left: reveal index 7 ('A')
    expect(result).not.toBeNull();
    state = result.state;
    mask = engine.view(state, 'p1').hintMask!;
    expect(mask[5]).toBe('R');
    expect(mask[7]).toBe('A');
    expect(mask.split('').filter((c) => c === '_').length).toBe(6);
  });

  it('does not reveal a second hint for words under 8 letters', () => {
    let state = engine.init(players(2), ctx(0)); // default offer includes 'DOG' (3 letters)
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word: 'DOG' }, ctx(0)).state;

    const first = engine.tick!(state, ctx(45_000, [1]))!;
    state = first.state;
    expect(engine.view(state, 'p1').hintMask!.split('').filter((c) => c === '_').length).toBe(2);

    expect(engine.tick!(state, ctx(72_000))).toBeNull(); // no 2nd hint scheduled for a 3-letter word
  });
});

describe('drawing ops: stroke, fill, undo, clear', () => {
  it('resolves strokes, fills, undo, and clear in sequence', () => {
    let state = engine.init(players(2), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

    const strokeA = { color: '#16130f', size: 4, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] };
    let result = engine.applyAction(state, 'p0', { type: 'stroke', stroke: strokeA }, ctx(1_000));
    state = result.state;
    expect(result.events).toEqual([{ type: 'stroke', stroke: strokeA, ts: 1_000 }]);
    expect(engine.view(state, null).ops).toEqual([
      { kind: 'stroke', color: '#16130f', size: 4, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
    ]);

    const fillB: StrokeInput = { color: '#f2e8d5', points: [{ x: 5, y: 5 }] };
    state = engine.applyAction(state, 'p0', { type: 'stroke', stroke: fillB }, ctx(1_100)).state;
    expect(engine.view(state, null).ops).toEqual([
      { kind: 'stroke', color: '#16130f', size: 4, points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
      { kind: 'fill', color: '#f2e8d5', points: [{ x: 5, y: 5 }] },
    ]);

    state = engine.applyAction(state, 'p0', { type: 'stroke', stroke: { color: 'undo' } }, ctx(1_200)).state;
    expect(engine.view(state, null).ops).toHaveLength(1); // fill undone

    const strokeC = { color: '#e2634f', size: 10, points: [{ x: 1, y: 1 }] };
    state = engine.applyAction(state, 'p0', { type: 'stroke', stroke: strokeC }, ctx(1_300)).state;
    expect(engine.view(state, null).ops).toHaveLength(2);

    state = engine.applyAction(state, 'p0', { type: 'stroke', stroke: { color: 'clear' } }, ctx(1_400)).state;
    expect(engine.view(state, null).ops).toEqual([]);
  });

  it('rejects invalid strokes and unauthorized drawing', () => {
    let state = engine.init(players(2), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;

    expect(() =>
      engine.applyAction(
        state,
        'p1',
        { type: 'stroke', stroke: { color: '#16130f', size: 4, points: [{ x: 0, y: 0 }] } },
        ctx(0),
      ),
    ).toThrow(IllegalActionError); // non-drawer

    expect(() =>
      engine.applyAction(
        state,
        'p0',
        { type: 'stroke', stroke: { color: '#ffffff', size: 4, points: [{ x: 0, y: 0 }] } },
        ctx(0),
      ),
    ).toThrow(IllegalActionError); // color not in the palette

    expect(() =>
      engine.applyAction(
        state,
        'p0',
        { type: 'stroke', stroke: { color: '#16130f', size: 99, points: [{ x: 0, y: 0 }] } },
        ctx(0),
      ),
    ).toThrow(IllegalActionError); // invalid brush size

    expect(() =>
      engine.applyAction(
        state,
        'p0',
        { type: 'stroke', stroke: { color: '#16130f', size: 4, points: [{ x: -1, y: 0 }] } },
        ctx(0),
      ),
    ).toThrow(IllegalActionError); // out of canvas bounds

    const tooManyPoints = Array.from({ length: 2_001 }, () => ({ x: 0, y: 0 }));
    expect(() =>
      engine.applyAction(
        state,
        'p0',
        { type: 'stroke', stroke: { color: '#16130f', size: 4, points: tooManyPoints } },
        ctx(0),
      ),
    ).toThrow(IllegalActionError); // exceeds 2000 points

    const notChoosingYet = engine.init(players(2), ctx(0));
    const drawer = engine.view(notChoosingYet, null).drawer;
    expect(() =>
      engine.applyAction(
        notChoosingYet,
        drawer,
        { type: 'stroke', stroke: { color: '#16130f', size: 4, points: [{ x: 0, y: 0 }] } },
        ctx(0),
      ),
    ).toThrow(IllegalActionError); // not the drawing phase yet
  });
});

describe('illegal actions', () => {
  it('rejects choosing a word that was not offered', () => {
    const state = engine.init(players(2), ctx(0));
    expect(() =>
      engine.applyAction(state, 'p0', { type: 'chooseWord', word: 'NOT-AN-OFFERED-WORD' }, ctx(0)),
    ).toThrow(IllegalActionError);
  });

  it('rejects a non-drawer choosing the word', () => {
    const state = engine.init(players(2), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    expect(() => engine.applyAction(state, 'p1', { type: 'chooseWord', word }, ctx(0))).toThrow(
      IllegalActionError,
    );
  });

  it('rejects chooseWord outside the choosing phase', () => {
    let state = engine.init(players(2), ctx(0));
    const word = engine.view(state, 'p0').wordChoices![0]!;
    state = engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0)).state;
    expect(() => engine.applyAction(state, 'p0', { type: 'chooseWord', word }, ctx(0))).toThrow(
      IllegalActionError,
    );
  });

  it('rejects an unknown action type', () => {
    const state = engine.init(players(2), ctx(0));
    expect(() =>
      engine.applyAction(state, 'p0', { type: 'nonsense' } as unknown as Action, ctx(0)),
    ).toThrow(IllegalActionError);
  });

  it('rejects chat from an unseated player', () => {
    const state = engine.init(players(2), ctx(0));
    expect(() => engine.applyAction(state, 'ghost', { type: 'chat', text: 'hi' }, ctx(0))).toThrow(
      IllegalActionError,
    );
  });
});

describe('full match', () => {
  it('plays a scripted 2-player game to completion, 3 rounds, ties sharing the win', () => {
    let state = engine.init(players(2), ctx(0));
    let now = 0;

    for (let round = 1; round <= 3; round++) {
      for (let turnInRound = 0; turnInRound < 2; turnInRound++) {
        const choosing = engine.view(state, null);
        expect(choosing.phase).toBe('choosing');
        expect(choosing.round).toBe(round);
        const drawerId = choosing.drawer;
        const guesserId = drawerId === 'p0' ? 'p1' : 'p0';

        const word = engine.view(state, drawerId).wordChoices![0]!;
        state = engine.applyAction(state, drawerId, { type: 'chooseWord', word }, ctx(now)).state;
        expect(engine.view(state, null).phase).toBe('drawing');

        state = engine.applyAction(state, guesserId, { type: 'chat', text: word }, ctx(now)).state;
        expect(engine.view(state, null).phase).toBe('reveal'); // sole eligible guesser guessed instantly

        now += 3_000;
        const advanced = engine.tick!(state, ctx(now));
        expect(advanced).not.toBeNull();
        state = advanced!.state;
      }
    }

    const finalView = engine.view(state, null);
    expect(finalView.phase).toBe('ended');
    // Each player: 3 turns drawing at ratio 1 (+42 each) + 3 turns guessing instantly (+50 each).
    for (const score of finalView.scores) {
      expect(score.score).toBe(3 * 42 + 3 * 50);
    }

    // Podium linger: the match stays 'active' (podium on screen) until the
    // linger window elapses — otherwise the shell tears the game UI down on
    // the very frame the final tally first renders.
    expect(engine.status(state).phase).toBe('active');
    expect(engine.tick!(state, ctx(now + 5_999))).toBeNull();
    const closed = engine.tick!(state, ctx(now + 6_000));
    expect(closed).not.toBeNull();
    state = closed!.state;

    const status = engine.status(state);
    expect(status.phase).toBe('ended');
    if (status.phase === 'ended') {
      expect([...status.winners].sort()).toEqual(['p0', 'p1']);
      expect(status.summary).toContain('tie');
    }
  });
});
