/**
 * Wonder boards, side A only. Transcribed VERBATIM from the spec. Each board
 * has one starting resource (always available and sellable to neighbours) and
 * three stages built in order.
 */

import type { Resource } from './cards.js';

export type WonderId =
  | 'alexandria'
  | 'babylon'
  | 'ephesos'
  | 'gizah'
  | 'halikarnassos'
  | 'olympia'
  | 'rhodos';

/** What building a wonder stage grants. */
export type StageEffect =
  | { kind: 'vp'; vp: number }
  | { kind: 'coins'; coins: number }
  | { kind: 'shields'; shields: number }
  /** Alexandria: adds an own-use choice of one raw resource per turn. */
  | { kind: 'choiceRaw' }
  /** Babylon: one science wildcard at scoring. */
  | { kind: 'scienceWildcard' }
  /** Halikarnassos: build one card from the discard pile for free, now. */
  | { kind: 'discardBuild' }
  /** Olympia: build one card for free, once per age. */
  | { kind: 'freeBuildPerAge' };

export interface WonderStage {
  cost: readonly Resource[];
  effect: StageEffect;
}

export interface Wonder {
  id: WonderId;
  name: string;
  start: Resource;
  stages: readonly [WonderStage, WonderStage, WonderStage];
}

const W: Resource = 'wood';
const S: Resource = 'stone';
const O: Resource = 'ore';
const C: Resource = 'clay';
const G: Resource = 'glass';
const P: Resource = 'papyrus';
const L: Resource = 'loom';

export const WONDERS: Readonly<Record<WonderId, Wonder>> = Object.freeze({
  alexandria: {
    id: 'alexandria',
    name: 'Alexandria',
    start: G,
    stages: [
      { cost: [S, S], effect: { kind: 'vp', vp: 3 } },
      { cost: [O, O], effect: { kind: 'choiceRaw' } },
      { cost: [G, G], effect: { kind: 'vp', vp: 7 } },
    ],
  },
  babylon: {
    id: 'babylon',
    name: 'Babylon',
    start: C,
    stages: [
      { cost: [C, C], effect: { kind: 'vp', vp: 3 } },
      { cost: [W, W, W], effect: { kind: 'scienceWildcard' } },
      { cost: [C, C, C, C], effect: { kind: 'vp', vp: 7 } },
    ],
  },
  ephesos: {
    id: 'ephesos',
    name: 'Ephesos',
    start: P,
    stages: [
      { cost: [S, S], effect: { kind: 'vp', vp: 3 } },
      { cost: [W, W], effect: { kind: 'coins', coins: 9 } },
      { cost: [P, P], effect: { kind: 'vp', vp: 7 } },
    ],
  },
  gizah: {
    id: 'gizah',
    name: 'Gizah',
    start: S,
    stages: [
      { cost: [S, S], effect: { kind: 'vp', vp: 3 } },
      { cost: [W, W, W], effect: { kind: 'vp', vp: 5 } },
      { cost: [S, S, S, S], effect: { kind: 'vp', vp: 7 } },
    ],
  },
  halikarnassos: {
    id: 'halikarnassos',
    name: 'Halikarnassos',
    start: L,
    stages: [
      { cost: [C, C], effect: { kind: 'vp', vp: 3 } },
      { cost: [O, O, O], effect: { kind: 'discardBuild' } },
      { cost: [L, L], effect: { kind: 'vp', vp: 7 } },
    ],
  },
  olympia: {
    id: 'olympia',
    name: 'Olympia',
    start: W,
    stages: [
      { cost: [W, W], effect: { kind: 'vp', vp: 3 } },
      { cost: [S, S], effect: { kind: 'freeBuildPerAge' } },
      { cost: [O, O], effect: { kind: 'vp', vp: 7 } },
    ],
  },
  rhodos: {
    id: 'rhodos',
    name: 'Rhodos',
    start: O,
    stages: [
      { cost: [W, W], effect: { kind: 'vp', vp: 3 } },
      { cost: [C, C, C], effect: { kind: 'shields', shields: 2 } },
      { cost: [O, O, O, O], effect: { kind: 'vp', vp: 7 } },
    ],
  },
});

export const WONDER_IDS: readonly WonderId[] = Object.keys(WONDERS) as WonderId[];

export function wonder(id: WonderId): Wonder {
  return WONDERS[id];
}
