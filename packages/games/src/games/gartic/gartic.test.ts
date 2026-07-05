import { describe, expect, it } from 'vitest';
import type { EngineCtx, GamePlayer } from '@parlour/shared';
import { createRng, IllegalActionError } from '@parlour/shared';
import { DEFAULT_PROMPTS, engine } from './engine.js';
import type { Action, DrawingItem, State, TextItem } from './engine.js';

function players(n: number): GamePlayer[] {
  return Array.from({ length: n }, (_, seat) => ({
    id: `p${seat}`,
    name: `Player ${seat}`,
    seat,
  }));
}

function ctx(now: number, seed = 1): EngineCtx {
  return { now, rng: createRng(seed) };
}

function apply(state: State, player: string, action: Action, now: number): State {
  return engine.applyAction(state, player, action, ctx(now)).state;
}

function submitAll(state: State, now: number, textFor?: (seat: number) => string): State {
  let s = state;
  for (const p of s.players) {
    if (s.phase === 'write' || s.phase === 'describe') {
      s = apply(s, p.id, { type: 'submitText', text: textFor ? textFor(p.seat) : `t${p.seat}` }, now);
    } else if (s.phase === 'draw') {
      s = apply(
        s,
        p.id,
        {
          type: 'submitDrawing',
          strokes: [{ color: 'red', size: 4, points: [{ x: 1, y: 1 }] }],
        },
        now,
      );
    }
  }
  return s;
}

function fullyReveal(state: State, driverId: string): State {
  let s = state;
  const n = s.players.length;
  const totalSteps = n * n;
  for (let i = 0; i < totalSteps; i++) {
    s = apply(s, driverId, { type: 'revealNext' }, 0);
  }
  return s;
}

describe('gartic engine', () => {
  it('rotates albums correctly: for each album, item r is authored by seat (s + r) % N (3 players)', () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));
    expect(state.phase).toBe('write');
    expect(state.round).toBe(0);

    // Round 0: write.
    state = submitAll(state, 0);
    expect(state.phase).toBe('draw');
    expect(state.round).toBe(1);

    // Round 1: draw.
    state = submitAll(state, 1_000);
    expect(state.phase).toBe('describe');
    expect(state.round).toBe(2);

    // Round 2: describe.
    state = submitAll(state, 2_000);
    expect(state.phase).toBe('reveal');
    expect(state.round).toBe(3);

    for (let s = 0; s < 3; s++) {
      const chain = state.albums[s]!;
      expect(chain).toHaveLength(3);

      expect(chain[0]!.kind).toBe('text');
      expect(chain[0]!.author).toBe(`p${(s + 0) % 3}`);

      expect(chain[1]!.kind).toBe('drawing');
      expect(chain[1]!.author).toBe(`p${(s + 1) % 3}`);

      expect(chain[2]!.kind).toBe('text');
      expect(chain[2]!.author).toBe(`p${(s + 2) % 3}`);
    }

    // Chain alternates text/drawing/text within every album.
    for (const chain of state.albums) {
      expect(chain.map((item) => item.kind)).toEqual(['text', 'drawing', 'text']);
    }
  });

  it('advances early once every player has submitted, without waiting for tick', () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));

    state = apply(state, 'p0', { type: 'submitText', text: 'a' }, 0);
    expect(state.phase).toBe('write');
    state = apply(state, 'p1', { type: 'submitText', text: 'b' }, 0);
    expect(state.phase).toBe('write');
    // Last submission flips the phase immediately — no tick() call at all.
    state = apply(state, 'p2', { type: 'submitText', text: 'c' }, 0);
    expect(state.phase).toBe('draw');
    expect(state.round).toBe(1);
    expect(state.submitted).toEqual([]);
  });

  it('auto-fills from the default prompt list on write-phase timeout via tick + fake now', () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));
    // Only two of three players write; p2 lets the clock run out.
    state = apply(state, 'p0', { type: 'submitText', text: 'a' }, 0);
    state = apply(state, 'p1', { type: 'submitText', text: 'b' }, 0);
    expect(state.phase).toBe('write');

    const result = engine.tick!(state, ctx(60_000));
    expect(result).not.toBeNull();
    state = result!.state;

    expect(state.phase).toBe('draw');
    const p2Prompt = state.albums[2]![0] as TextItem;
    expect(p2Prompt.author).toBe('p2');
    expect(DEFAULT_PROMPTS).toContain(p2Prompt.text);
  });

  it('rejects a double submit from the same player in the same round', () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));
    state = apply(state, 'p0', { type: 'submitText', text: 'a' }, 0);
    expect(() => apply(state, 'p0', { type: 'submitText', text: 'again' }, 0)).toThrow(
      IllegalActionError,
    );
  });

  it('rejects revealNext from anyone but seat 0', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write
    state = submitAll(state, 1_000); // draw -> reveal (2 players)
    expect(state.phase).toBe('reveal');

    expect(() => apply(state, 'p1', { type: 'revealNext' }, 0)).toThrow(IllegalActionError);
    // seat 0 is allowed.
    const advanced = apply(state, 'p0', { type: 'revealNext' }, 0);
    expect(advanced.reveal).toEqual({ album: 0, step: 1 });
  });

  it("view hides other players' albums mid-game and reveals only the viewer's own assignment", () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw

    const viewP0 = engine.view(state, 'p0') as Extract<
      ReturnType<typeof engine.view>,
      { phase: 'draw' }
    >;
    expect(viewP0.phase).toBe('draw');
    // p0 draws album 2 (assignedAlbum(1, 0, 3) = 2), whose prior text is 't2'.
    expect(viewP0.assignment).toEqual({ text: 't2' });
    // Nothing about other albums/other players' assignments leaks.
    expect(JSON.stringify(viewP0)).not.toContain('t0');
    expect(JSON.stringify(viewP0)).not.toContain('t1');

    // Spectators get no assignment at all.
    const spectatorView = engine.view(state, null) as Extract<
      ReturnType<typeof engine.view>,
      { phase: 'draw' }
    >;
    expect(spectatorView.assignment).toBeNull();
  });

  it('reveal view exposes only chain items up to the cursor (no spoilers)', () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0);
    state = submitAll(state, 1_000);
    state = submitAll(state, 2_000);
    expect(state.phase).toBe('reveal');

    // Nothing revealed yet.
    let view = engine.view(state, 'p0') as Extract<ReturnType<typeof engine.view>, { phase: 'reveal' }>;
    expect(view.albums.every((chain) => chain.length === 0)).toBe(true);
    expect(view.driver).toBe('p0');

    // One step in: album 0 shows exactly its first item; everything else hidden.
    state = apply(state, 'p0', { type: 'revealNext' }, 0);
    view = engine.view(state, 'p0') as Extract<ReturnType<typeof engine.view>, { phase: 'reveal' }>;
    expect(view.albums[0]).toHaveLength(1);
    expect(view.albums[1]).toHaveLength(0);
    expect(view.albums[2]).toHaveLength(0);

    // Advance through the rest of album 0 (2 more steps) and one step into album 1.
    state = apply(state, 'p0', { type: 'revealNext' }, 0);
    state = apply(state, 'p0', { type: 'revealNext' }, 0);
    state = apply(state, 'p0', { type: 'revealNext' }, 0);
    view = engine.view(state, 'p0') as Extract<ReturnType<typeof engine.view>, { phase: 'reveal' }>;
    expect(view.albums[0]).toHaveLength(3); // fully revealed
    expect(view.albums[1]).toHaveLength(1); // partially revealed
    expect(view.albums[2]).toHaveLength(0); // untouched, still hidden
  });

  it('handles the 2-player edge case: write -> draw -> reveal (no describe phase)', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0);
    expect(state.phase).toBe('draw');

    state = submitAll(state, 1_000);
    expect(state.phase).toBe('reveal');

    for (const chain of state.albums) {
      expect(chain).toHaveLength(2);
      expect(chain.map((item) => item.kind)).toEqual(['text', 'drawing']);
    }
  });

  it('fills "(speechless)" when a describe-phase caption times out', () => {
    const ps = players(3);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw
    state = submitAll(state, 1_000); // draw -> describe
    expect(state.phase).toBe('describe');

    // Only p0 and p1 caption; p2 times out.
    state = apply(state, 'p0', { type: 'submitText', text: 'x' }, 2_000);
    state = apply(state, 'p1', { type: 'submitText', text: 'y' }, 2_000);

    const result = engine.tick!(state, ctx(2_000 + 60_000));
    expect(result).not.toBeNull();
    state = result!.state;
    expect(state.phase).toBe('reveal');

    // p2 was assigned album (2 - 2 + 3) % 3 = 0 at round 2, appended at index 2.
    const item = state.albums[0]![2] as TextItem;
    expect(item.author).toBe('p2');
    expect(item.text).toBe('(speechless)');
  });

  it('rejects malformed drawing submissions and resolves undo/clear sentinels', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw
    expect(state.phase).toBe('draw');

    // Out-of-bounds point.
    expect(() =>
      apply(
        state,
        'p0',
        { type: 'submitDrawing', strokes: [{ color: 'red', size: 4, points: [{ x: 9999, y: 0 }] }] },
        0,
      ),
    ).toThrow(IllegalActionError);

    // Non-integer point.
    expect(() =>
      apply(
        state,
        'p0',
        { type: 'submitDrawing', strokes: [{ color: 'red', size: 4, points: [{ x: 1.5, y: 0 }] }] },
        0,
      ),
    ).toThrow(IllegalActionError);

    // Too many strokes.
    const tooMany = Array.from({ length: 301 }, () => ({
      color: 'red',
      size: 4,
      points: [{ x: 0, y: 0 }],
    }));
    expect(() => apply(state, 'p0', { type: 'submitDrawing', strokes: tooMany }, 0)).toThrow(
      IllegalActionError,
    );

    // undo/clear sentinels are resolved before storage. With 2 players,
    // p0 (seat 0) draws album 1 during round 1 (assignedAlbum(1, 0, 2) = 1).
    const withSentinels = apply(
      state,
      'p0',
      {
        type: 'submitDrawing',
        strokes: [
          { color: 'red', size: 4, points: [{ x: 0, y: 0 }] },
          { color: 'blue', size: 4, points: [{ x: 1, y: 1 }] },
          'undo',
          { color: 'green', size: 10, points: [{ x: 2, y: 2 }] },
          'clear',
          { color: 'black', size: 22, points: [{ x: 3, y: 3 }] },
        ],
      },
      0,
    );
    const drawing = withSentinels.albums[1]![1] as DrawingItem;
    expect(drawing.strokes).toEqual([{ color: 'black', size: 22, points: [{ x: 3, y: 3 }] }]);
  });

  it('accepts a fill op and stores it in sequence alongside ordinary strokes', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw
    expect(state.phase).toBe('draw');

    // p0 (seat 0) draws album 1 during round 1 (assignedAlbum(1, 0, 2) = 1).
    const result = apply(
      state,
      'p0',
      {
        type: 'submitDrawing',
        strokes: [
          { color: 'red', size: 4, points: [{ x: 0, y: 0 }] },
          { kind: 'fill', color: 'blue', size: 0, points: [{ x: 5, y: 5 }] },
          { color: 'green', size: 10, points: [{ x: 1, y: 1 }] },
        ],
      },
      0,
    );
    const drawing = result.albums[1]![1] as DrawingItem;
    expect(drawing.strokes).toEqual([
      { color: 'red', size: 4, points: [{ x: 0, y: 0 }] },
      { kind: 'fill', color: 'blue', size: 0, points: [{ x: 5, y: 5 }] },
      { color: 'green', size: 10, points: [{ x: 1, y: 1 }] },
    ]);
  });

  it('undo pops a fill op just like an ordinary stroke', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw

    const result = apply(
      state,
      'p0',
      {
        type: 'submitDrawing',
        strokes: [
          { color: 'red', size: 4, points: [{ x: 0, y: 0 }] },
          { kind: 'fill', color: 'blue', size: 0, points: [{ x: 5, y: 5 }] },
          'undo',
        ],
      },
      0,
    );
    const drawing = result.albums[1]![1] as DrawingItem;
    expect(drawing.strokes).toEqual([{ color: 'red', size: 4, points: [{ x: 0, y: 0 }] }]);
  });

  it('rejects a fill op with zero or multiple points', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw

    expect(() =>
      apply(state, 'p0', { type: 'submitDrawing', strokes: [{ kind: 'fill', color: 'blue', size: 0, points: [] }] }, 0),
    ).toThrow(IllegalActionError);

    expect(() =>
      apply(
        state,
        'p0',
        {
          type: 'submitDrawing',
          strokes: [
            {
              kind: 'fill',
              color: 'blue',
              size: 0,
              points: [
                { x: 1, y: 1 },
                { x: 2, y: 2 },
              ],
            },
          ],
        },
        0,
      ),
    ).toThrow(IllegalActionError);
  });

  it('rejects an unknown stroke kind', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0); // write -> draw

    expect(() =>
      apply(
        state,
        'p0',
        {
          type: 'submitDrawing',
          strokes: [{ kind: 'bucket', color: 'blue', size: 0, points: [{ x: 1, y: 1 }] } as never],
        },
        0,
      ),
    ).toThrow(IllegalActionError);
  });

  it('rejects empty text and text over 100 chars', () => {
    const ps = players(2);
    const state = engine.init(ps, ctx(0));
    expect(() => apply(state, 'p0', { type: 'submitText', text: '   ' }, 0)).toThrow(
      IllegalActionError,
    );
    expect(() => apply(state, 'p0', { type: 'submitText', text: 'x'.repeat(101) }, 0)).toThrow(
      IllegalActionError,
    );
  });

  it('rejects actions run in the wrong phase', () => {
    const ps = players(2);
    const state = engine.init(ps, ctx(0));
    expect(() =>
      apply(state, 'p0', { type: 'submitDrawing', strokes: [] }, 0),
    ).toThrow(IllegalActionError);
    expect(() => apply(state, 'p0', { type: 'revealNext' }, 0)).toThrow(IllegalActionError);
    expect(() => apply(state, 'p0', { type: 'finish' }, 0)).toThrow(IllegalActionError);
  });

  // BUG FIX coverage: finish used to make status() report 'ended'
  // immediately, so the hub tore the match down before anyone could see the
  // browsable ended view. The 'ended' phase is now a still-active epilogue;
  // the match only ends once seat 0 closes it (second finish) or the browse
  // deadline passes (tick).
  it('rejects finish before the reveal is fully walked through, then opens a browsable epilogue', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0);
    state = submitAll(state, 1_000);
    expect(state.phase).toBe('reveal');

    expect(() => apply(state, 'p0', { type: 'finish' }, 0)).toThrow(IllegalActionError);

    state = fullyReveal(state, 'p0');
    state = apply(state, 'p0', { type: 'finish' }, 5_000);
    expect(state.phase).toBe('ended');

    // Epilogue: everyone can browse — the match is still active, with the
    // full albums exposed in the ended view.
    expect(engine.status(state)).toEqual({ phase: 'active' });
    const view = engine.view(state, 'p0');
    expect(view.phase).toBe('ended');
    if (view.phase === 'ended') {
      expect(view.albums.every((chain) => chain.length === 2)).toBe(true);
    }

    // Only seat 0 may close the browse; a second finish from seat 0 ends it.
    expect(() => apply(state, 'p1', { type: 'finish' }, 6_000)).toThrow(IllegalActionError);
    state = apply(state, 'p0', { type: 'finish' }, 6_000);
    expect(engine.status(state)).toEqual({
      phase: 'ended',
      winners: ['p0', 'p1'],
      summary: 'The telephone is broken beyond repair',
    });

    // Once closed, another finish is meaningless.
    expect(() => apply(state, 'p0', { type: 'finish' }, 7_000)).toThrow(IllegalActionError);
  });

  it('auto-closes the ended-phase album browse via tick once its deadline passes', () => {
    const ps = players(2);
    let state = engine.init(ps, ctx(0));
    state = submitAll(state, 0);
    state = submitAll(state, 1_000);
    state = fullyReveal(state, 'p0');
    state = apply(state, 'p0', { type: 'finish' }, 5_000);
    expect(state.phase).toBe('ended');
    expect(state.deadline).not.toBeNull();

    // Still browsing before the deadline.
    expect(engine.tick!(state, ctx(state.deadline! - 1))).toBeNull();
    expect(engine.status(state)).toEqual({ phase: 'active' });

    const result = engine.tick!(state, ctx(state.deadline!));
    expect(result).not.toBeNull();
    expect(engine.status(result!.state).phase).toBe('ended');
  });

  it('rejects unknown action types', () => {
    const ps = players(2);
    const state = engine.init(ps, ctx(0));
    expect(() =>
      apply(state, 'p0', { type: 'notARealAction' } as unknown as Action, 0),
    ).toThrow(IllegalActionError);
  });

  it('tick() returns null when no deadline has passed', () => {
    const ps = players(2);
    const state = engine.init(ps, ctx(0));
    expect(engine.tick!(state, ctx(1))).toBeNull();
  });
});
