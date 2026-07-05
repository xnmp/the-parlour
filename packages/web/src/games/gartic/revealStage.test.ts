import { describe, expect, it } from 'vitest';
import type { AlbumItem } from '@parlour/games/gartic/engine.js';
import { computeRevealStage } from './revealStage';

// 3-player game: every album ends up with 3 items once revealed in full.
const albumsAt = (
  step0: number,
  step1: number,
  step2: number,
): readonly (readonly AlbumItem[])[] => {
  const full: AlbumItem[] = [
    { kind: 'text', author: 'a', text: 'prompt' },
    { kind: 'drawing', author: 'b', strokes: [] },
    { kind: 'text', author: 'c', text: 'caption' },
  ];
  return [full.slice(0, step0), full.slice(0, step1), full.slice(0, step2)];
};

describe('computeRevealStage (3 players)', () => {
  it('shows nothing before the first reveal click', () => {
    const stage = computeRevealStage({ album: 0, step: 0 }, albumsAt(0, 0, 0), 3);
    expect(stage).toEqual({ albumIndex: 0, chain: [], freshIndex: -1, done: false });
  });

  it('reveals album 0 item 0 on the first click', () => {
    const stage = computeRevealStage({ album: 0, step: 1 }, albumsAt(1, 0, 0), 3);
    expect(stage.albumIndex).toBe(0);
    expect(stage.chain).toHaveLength(1);
    expect(stage.freshIndex).toBe(0);
    expect(stage.done).toBe(false);
  });

  it('reveals album 0 item 1 on the second click', () => {
    const stage = computeRevealStage({ album: 0, step: 2 }, albumsAt(2, 0, 0), 3);
    expect(stage.albumIndex).toBe(0);
    expect(stage.chain).toHaveLength(2);
    expect(stage.freshIndex).toBe(1);
  });

  it('on the third click, still stages album 0 but with its full (3-item) chain', () => {
    // Server cursor after completing album 0: {album: 1, step: 0}.
    const stage = computeRevealStage({ album: 1, step: 0 }, albumsAt(3, 0, 0), 3);
    expect(stage.albumIndex).toBe(0);
    expect(stage.chain).toHaveLength(3);
    expect(stage.freshIndex).toBe(2);
    expect(stage.done).toBe(false);
  });

  it('the fourth click flips the stage to album 1, item 0', () => {
    const stage = computeRevealStage({ album: 1, step: 1 }, albumsAt(3, 1, 0), 3);
    expect(stage.albumIndex).toBe(1);
    expect(stage.chain).toHaveLength(1);
    expect(stage.freshIndex).toBe(0);
  });

  it('marks done once the cursor rolls past the last album', () => {
    const stage = computeRevealStage({ album: 3, step: 0 }, albumsAt(3, 3, 3), 3);
    expect(stage.albumIndex).toBe(2);
    expect(stage.chain).toHaveLength(3);
    expect(stage.freshIndex).toBe(2);
    expect(stage.done).toBe(true);
  });
});

describe('computeRevealStage (2-player edge case)', () => {
  const albumsAt2 = (s0: number, s1: number): readonly (readonly AlbumItem[])[] => {
    const full: AlbumItem[] = [
      { kind: 'text', author: 'a', text: 'prompt' },
      { kind: 'drawing', author: 'b', strokes: [] },
    ];
    return [full.slice(0, s0), full.slice(0, s1)];
  };

  it('walks prompt -> drawing -> prompt -> drawing across 4 clicks then completes', () => {
    let stage = computeRevealStage({ album: 0, step: 1 }, albumsAt2(1, 0), 2);
    expect(stage).toMatchObject({ albumIndex: 0, freshIndex: 0 });
    expect(stage.chain).toHaveLength(1);

    stage = computeRevealStage({ album: 1, step: 0 }, albumsAt2(2, 0), 2);
    expect(stage).toMatchObject({ albumIndex: 0, freshIndex: 1, done: false });
    expect(stage.chain).toHaveLength(2);

    stage = computeRevealStage({ album: 1, step: 1 }, albumsAt2(2, 1), 2);
    expect(stage).toMatchObject({ albumIndex: 1, freshIndex: 0 });
    expect(stage.chain).toHaveLength(1);

    stage = computeRevealStage({ album: 2, step: 0 }, albumsAt2(2, 2), 2);
    expect(stage).toMatchObject({ albumIndex: 1, freshIndex: 1, done: true });
    expect(stage.chain).toHaveLength(2);
  });
});
