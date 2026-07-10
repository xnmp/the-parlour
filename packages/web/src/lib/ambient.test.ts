import { afterEach, describe, expect, it } from 'vitest';
import { currentAmbient, setAmbient, setAmbientBase } from './ambient';

// The store is a module singleton; reset both layers after each case.
afterEach(() => {
  setAmbient(null);
  setAmbientBase(null);
});

describe('ambient two-layer store', () => {
  it('shows nothing when neither layer is set', () => {
    expect(currentAmbient()).toBeNull();
  });

  it('shows the base when only the base is set', () => {
    setAmbientBase('room');
    expect(currentAmbient()).toBe('room');
  });

  it('lets a game override win over the base', () => {
    setAmbientBase('room');
    setAmbient('night');
    expect(currentAmbient()).toBe('night');
  });

  it('reveals the base again when the override clears — not nothing', () => {
    setAmbientBase('room');
    setAmbient('assassin');
    expect(currentAmbient()).toBe('assassin');
    setAmbient(null);
    expect(currentAmbient()).toBe('room'); // base persists, no clobber
  });

  it('shows the override even with no base (e.g. a screen outside the room)', () => {
    setAmbient('nightsky');
    expect(currentAmbient()).toBe('nightsky');
  });

  it('clears entirely when both layers are released', () => {
    setAmbientBase('room');
    setAmbient('danger');
    setAmbient(null);
    setAmbientBase(null);
    expect(currentAmbient()).toBeNull();
  });
});
