import { describe, expect, it } from 'vitest';
import { catchUp, firesDue, MOVE_REPEAT, SOFT_DROP_REPEAT } from './das';

describe('firesDue', () => {
  it('does not fire before the key is pressed', () => {
    expect(firesDue(-10, MOVE_REPEAT)).toBe(0);
  });

  it('fires exactly once at press and stays there through the DAS charge', () => {
    expect(firesDue(0, MOVE_REPEAT)).toBe(1);
    expect(firesDue(1, MOVE_REPEAT)).toBe(1);
    expect(firesDue(169, MOVE_REPEAT)).toBe(1);
  });

  it('adds the second fire the instant the charge completes', () => {
    expect(firesDue(170, MOVE_REPEAT)).toBe(2);
  });

  it('streams one fire per ARR step after the charge', () => {
    expect(firesDue(170 + 40, MOVE_REPEAT)).toBe(3);
    expect(firesDue(170 + 40 * 5, MOVE_REPEAT)).toBe(7);
    // Mid-interval does not advance until the next boundary.
    expect(firesDue(170 + 40 * 5 + 39, MOVE_REPEAT)).toBe(7);
  });

  it('drips soft drop evenly with no separate charge', () => {
    expect(firesDue(0, SOFT_DROP_REPEAT)).toBe(1);
    expect(firesDue(50, SOFT_DROP_REPEAT)).toBe(2);
    expect(firesDue(150, SOFT_DROP_REPEAT)).toBe(4);
  });

  it('never repeats when repeatMs is 0', () => {
    const once = { delayMs: 100, repeatMs: 0 };
    expect(firesDue(0, once)).toBe(1);
    expect(firesDue(10_000, once)).toBe(1);
  });
});

describe('catchUp', () => {
  it('emits the immediate press fire', () => {
    expect(catchUp(0, 0, MOVE_REPEAT)).toEqual({ fires: 1, firedCount: 1 });
  });

  it('emits nothing while nothing new is due', () => {
    expect(catchUp(1, 100, MOVE_REPEAT)).toEqual({ fires: 0, firedCount: 1 });
  });

  it('emits the delta accumulated since the last poll', () => {
    // Already fired the press; the charge + one ARR step are now due.
    expect(catchUp(1, 210, MOVE_REPEAT)).toEqual({ fires: 2, firedCount: 3 });
  });

  it('caps a huge gap and resyncs the counter so no burst queues up', () => {
    // A one-second stall would be ~21 fires; the cap clamps the emission…
    const r = catchUp(1, 1000, MOVE_REPEAT, 4);
    expect(r.fires).toBe(4);
    // …but the counter jumps to the true total so the backlog is dropped.
    expect(r.firedCount).toBe(firesDue(1000, MOVE_REPEAT));
    // A subsequent immediate poll then emits nothing.
    expect(catchUp(r.firedCount, 1000, MOVE_REPEAT, 4).fires).toBe(0);
  });
});
