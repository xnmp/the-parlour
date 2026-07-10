import type {
  Card,
  Clue,
  Color,
  Knowledge,
  OtherViewCard,
  Rank,
  ViewCard,
} from '@parlour/games/hanabi/engine.js';
import type { PlayerId } from '@parlour/shared';

/**
 * What the player currently has picked, mid-turn:
 * - a card of their own, about to be played or discarded, or
 * - another seated player, about to be given a clue (with the clue itself
 *   picked in a second step, since it's color XOR rank).
 * `null` means nothing selected yet.
 */
export type Selection =
  | { kind: 'card'; index: number }
  | { kind: 'target'; playerId: PlayerId; playerName: string; clue: Clue | null }
  | null;

/**
 * Pure UI-side helpers for Hanabi: display ordering, client-side clue
 * legality (a prediction of the server's rule, used only to disable dead-end
 * buttons before the player wastes a turn), and small formatting utilities.
 * No React, no DOM — kept separate so it's trivially unit-testable.
 */

/** Fixed display order for colors — mirrors the engine's own ordering. */
export const COLORS: readonly Color[] = ['red', 'yellow', 'green', 'blue', 'white'];

export const RANKS: readonly Rank[] = [1, 2, 3, 4, 5];

/** Single-letter tags so color is never the only signal (colorblind-safe). */
export const COLOR_LABEL: Record<Color, string> = {
  red: 'R',
  yellow: 'Y',
  green: 'G',
  blue: 'B',
  white: 'W',
};

export const COLOR_NAME: Record<Color, string> = {
  red: 'Red',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
  white: 'White',
};

/**
 * Concrete hex per color — canvas fireworks need a real color, not a CSS var.
 * Mapped onto the confetti-party candy set: red→coral, yellow→brass,
 * green→teal, blue→cobalt. White has no theme token (the app has no "light"
 * surface color left to borrow now that --paper is dark ink) — it's a
 * standalone pearl/moonstone tone, picked with real lightness separation from
 * the cream page and white cards so the suit doesn't vanish into the shell.
 * MUST stay equal to the --hb-* mirrors in Hanabi.css.
 */
export const COLOR_HEX: Record<Color, string> = {
  red: '#ff5d73', // --coral
  yellow: '#ffb938', // --brass
  green: '#3ecfa2', // --teal
  blue: '#5b8cff', // --cobalt
  white: '#c9d3ea', // pearl — deliberately cool/muted against the warm cream shell
};

/**
 * Text color that reads clearly against each stack/card fill above. Every
 * candy hue above is light/bright, so dark ink text clears 4.5:1 against
 * all five (verified: 5.7:1–15.7:1).
 */
export const COLOR_INK: Record<Color, string> = {
  red: '#1a1226',
  yellow: '#1a1226',
  green: '#1a1226',
  blue: '#1a1226',
  white: '#1a1226',
};

/** Hanabi's maximum possible score: all five stacks complete at rank 5. */
export const MAX_SCORE = 25;

/** One scheduled shot in the end-screen finale volley. */
export interface FireworkShot {
  /** Milliseconds after mount to launch this shot. Strictly increasing across a volley. */
  delayMs: number;
  /** Horizontal position as a fraction of the stage width (0 = left edge, 1 = right edge). */
  x: number;
  color: Color;
}

const VOLLEY_SPAN_MS = 1800;
/** Golden-ratio-conjugate step spreads shots across the stage without periodic clumping. */
const X_JITTER_STEP = 0.618_034;

/**
 * Pure schedule for the end-screen finale: how many fireworks, when, where,
 * and in what colors, for a given final score. No randomness — same score
 * always produces the same volley, which is what makes this unit-testable
 * and keeps a spectator's and a player's shows in sync.
 *
 * Roughly one shot per 5 points (min 1 once score > 0, capped at 6); a
 * perfect score gets a denser, bigger show cycling through every suit color.
 * A score of 0 fires nothing — a quiet ending is honest.
 */
export function fireworkVolley(score: number): FireworkShot[] {
  const clamped = Math.max(0, Math.min(MAX_SCORE, Math.round(score)));
  if (clamped === 0) return [];

  const count = clamped >= MAX_SCORE ? 12 : Math.min(6, Math.max(1, Math.ceil(clamped / 5)));

  return Array.from({ length: count }, (_, i) => ({
    delayMs: Math.round((i * VOLLEY_SPAN_MS) / count),
    x: 0.12 + 0.76 * ((i * X_JITTER_STEP) % 1),
    color: COLORS[i % COLORS.length]!,
  }));
}

export function isOtherCard(card: ViewCard): card is OtherViewCard {
  return 'color' in card;
}

/** Mirrors the engine's clue-matching rule — client-side prediction only. */
export function matchesClue(card: Card, clue: Clue): boolean {
  return clue.kind === 'color' ? card.color === clue.color : card.rank === clue.rank;
}

/** Colors that would touch at least one card in `hand` (empty clues are illegal). */
export function legalColorClues(hand: readonly OtherViewCard[]): ReadonlySet<Color> {
  const set = new Set<Color>();
  for (const c of hand) set.add(c.color);
  return set;
}

/** Ranks that would touch at least one card in `hand` (empty clues are illegal). */
export function legalRankClues(hand: readonly OtherViewCard[]): ReadonlySet<Rank> {
  const set = new Set<Rank>();
  for (const c of hand) set.add(c.rank);
  return set;
}

export interface DiscardGroup {
  color: Color;
  cards: Card[];
}

/** Discard pile grouped by color (fixed order), each group ascending by rank. */
export function groupDiscardByColor(discard: readonly Card[]): DiscardGroup[] {
  return COLORS.map((color) => ({
    color,
    cards: discard.filter((c) => c.color === color).sort((a, b) => a.rank - b.rank),
  }));
}

/** In-voice one-liner for a knowledge popover: what's known, what's ruled out. */
export function knowledgeSummary(k: Knowledge): string {
  const bits: string[] = [];
  if (k.color) bits.push(`told: ${k.color}`);
  if (k.rank) bits.push(`told: rank ${k.rank}`);
  if (k.notColors.length > 0) bits.push(`not ${k.notColors.join(', ')}`);
  if (k.notRanks.length > 0) bits.push(`not rank ${k.notRanks.join(', ')}`);
  return bits.length > 0 ? bits.join(' · ') : 'no clues yet';
}

/** True if `k` carries any information at all — used to dim the "empty" state. */
export function hasAnyKnowledge(k: Knowledge): boolean {
  return k.color !== null || k.rank !== null || k.notColors.length > 0 || k.notRanks.length > 0;
}
