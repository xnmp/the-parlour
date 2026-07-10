import { afterEach, describe, expect, it } from 'vitest';
import { installTitleNudge, nudgeTitle, shouldNudge } from './titleNudge';

describe('nudgeTitle', () => {
  it('prefixes the base title in-voice', () => {
    expect(nudgeTitle('Parlour')).toBe("▲ The table's ready — Parlour");
  });

  it('is idempotent — nudging an already-nudged title does not double the prefix', () => {
    const once = nudgeTitle('Parlour');
    expect(nudgeTitle(once)).toBe(once);
  });

  it('handles an empty base title', () => {
    expect(nudgeTitle('')).toBe("▲ The table's ready — ");
  });
});

describe('shouldNudge', () => {
  it('nudges when the tab is hidden', () => {
    expect(shouldNudge(true)).toBe(true);
  });

  it('does not nudge when the tab is visible', () => {
    expect(shouldNudge(false)).toBe(false);
  });
});

/**
 * A minimal fake `document` so the effectful installer can run under the node
 * test environment. Tracks the title, a mutable `hidden` flag, and a single
 * visibilitychange listener set (as the real DOM does).
 */
function fakeDocument(initialTitle: string, hidden: boolean) {
  const listeners = new Set<() => void>();
  const doc = {
    title: initialTitle,
    hidden,
    addEventListener: (type: string, cb: () => void) => {
      if (type === 'visibilitychange') listeners.add(cb);
    },
    removeEventListener: (type: string, cb: () => void) => {
      if (type === 'visibilitychange') listeners.delete(cb);
    },
    /** Simulate the tab being brought to the foreground. */
    show() {
      doc.hidden = false;
      for (const cb of [...listeners]) cb();
    },
    listenerCount: () => listeners.size,
  };
  return doc;
}

describe('installTitleNudge (effect)', () => {
  const realDoc = (globalThis as { document?: unknown }).document;
  afterEach(() => {
    (globalThis as { document?: unknown }).document = realDoc;
  });

  it('nudges a hidden tab and restores the exact original when shown', () => {
    const doc = fakeDocument('Parlour', true);
    (globalThis as { document?: unknown }).document = doc;
    installTitleNudge();
    expect(doc.title).toBe("▲ The table's ready — Parlour");
    doc.show();
    expect(doc.title).toBe('Parlour');
    expect(doc.listenerCount()).toBe(0); // listener removed itself
  });

  it('does nothing when the tab is already visible', () => {
    const doc = fakeDocument('Parlour', false);
    (globalThis as { document?: unknown }).document = doc;
    installTitleNudge();
    expect(doc.title).toBe('Parlour');
  });

  // Regression: a second gameStarted while still backgrounded must NOT capture
  // the already-nudged title as its "original" and strand the prefix forever.
  it('restores cleanly even if called twice while still hidden', () => {
    const doc = fakeDocument('Parlour', true);
    (globalThis as { document?: unknown }).document = doc;
    installTitleNudge();
    installTitleNudge(); // second call must be a no-op while a nudge is pending
    expect(doc.title).toBe("▲ The table's ready — Parlour");
    expect(doc.listenerCount()).toBe(1); // not two competing listeners
    doc.show();
    expect(doc.title).toBe('Parlour'); // NOT the nudged string
  });

  it('can nudge again on a later game after being restored', () => {
    const doc = fakeDocument('Parlour', true);
    (globalThis as { document?: unknown }).document = doc;
    installTitleNudge();
    doc.show();
    doc.hidden = true;
    installTitleNudge();
    expect(doc.title).toBe("▲ The table's ready — Parlour");
    doc.show();
    expect(doc.title).toBe('Parlour');
  });
});
