/**
 * Pure, React-free helpers for the 7 Wonders UI. Everything here is a plain
 * data-in / data-out function so it can be unit-tested without a DOM. The one
 * external dependency is the engine's card database (`cardDef`), a static data
 * module we read to colour-group cities and describe card effects — the view
 * hands us card *names* for built cities, not full definitions.
 */

import { cardDef } from '@parlour/games/seven-wonders/cards.js';
import type { CardColor, Resource, Science } from '@parlour/games/seven-wonders/cards.js';
import type {
  Commercial,
  GuildEffect,
  CardDef,
} from '@parlour/games/seven-wonders/cards.js';
import type { HandCardView, PublicPlayer, ScoreBreakdown, View } from '@parlour/games/seven-wonders/engine.js';

// ── Ages / roman numerals ───────────────────────────────────────────────────

const ROMAN = ['', 'I', 'II', 'III'] as const;

/** Roman numeral for an age (1..3); falls back to the plain number. */
export function roman(age: number): string {
  return ROMAN[age] ?? String(age);
}

// ── Resources ───────────────────────────────────────────────────────────────

export const RESOURCE_ORDER: readonly Resource[] = [
  'wood',
  'stone',
  'ore',
  'clay',
  'glass',
  'papyrus',
  'loom',
];

export const RESOURCE_LABEL: Record<Resource, string> = {
  wood: 'Wood',
  stone: 'Stone',
  ore: 'Ore',
  clay: 'Clay',
  glass: 'Glass',
  papyrus: 'Papyrus',
  loom: 'Loom',
};

/** Single-letter tag so resource is never signalled by colour alone. */
export const RESOURCE_TAG: Record<Resource, string> = {
  wood: 'W',
  stone: 'S',
  ore: 'O',
  clay: 'C',
  glass: 'G',
  papyrus: 'P',
  loom: 'L',
};

export const SCIENCE_LABEL: Record<Science, string> = {
  compass: 'Compass',
  gear: 'Gear',
  tablet: 'Tablet',
};

// ── Card colours ────────────────────────────────────────────────────────────

/** Display order for grouping a city; mirrors how the rulebook lists them. */
export const CARD_COLOR_ORDER: readonly CardColor[] = [
  'brown',
  'gray',
  'red',
  'yellow',
  'blue',
  'green',
  'purple',
];

/** In-voice name for each card colour (used as city-group headings). */
export const CARD_COLOR_LABEL: Record<CardColor, string> = {
  brown: 'Raw goods',
  gray: 'Workshops',
  red: 'Military',
  yellow: 'Commerce',
  blue: 'Civic',
  green: 'Science',
  purple: 'Guilds',
};

// ── Seating / neighbours ────────────────────────────────────────────────────

export interface Neighbors {
  /** Seat index of the left neighbour — the engine's `leftIndex` (i + 1). */
  left: number;
  /** Seat index of the right neighbour — the engine's `rightIndex` (i - 1). */
  right: number;
}

/**
 * Left/right neighbour seat indices, matching the engine exactly: coins in a
 * build's `toLeft` are paid to `left` (seat i+1), `toRight` to `right` (i-1).
 */
export function neighbors(i: number, n: number): Neighbors {
  return { left: (i + 1) % n, right: (i - 1 + n) % n };
}

/** Players sorted into stable seating order (ascending seat). */
export function seatedOrder(players: readonly PublicPlayer[]): PublicPlayer[] {
  return [...players].sort((a, b) => a.seat - b.seat);
}

/** A player's display name, or a graceful fallback. */
export function nameOf(view: View, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? 'Someone';
}

// ── Affordability ───────────────────────────────────────────────────────────

export type Afford = 'chain' | 'buildable' | 'trade' | 'unaffordable' | 'duplicate';

/**
 * Collapse a hand card's affordability annotations into one display state:
 * - `duplicate`   you already own this structure (unbuildable),
 * - `chain`       free via a chain link,
 * - `unaffordable` no legal payment,
 * - `trade`       affordable but only by buying from a neighbour,
 * - `buildable`   affordable from your own resources (bank coins aside).
 */
export function affordOf(hc: HandCardView): Afford {
  if (hc.isDuplicate) return 'duplicate';
  if (hc.canChain) return 'chain';
  if (!hc.canBuild || hc.buildCost === null) return 'unaffordable';
  const { toLeft, toRight } = hc.buildCost;
  return toLeft > 0 || toRight > 0 ? 'trade' : 'buildable';
}

// ── Card effect descriptions ────────────────────────────────────────────────

function joinResources(rs: readonly Resource[], sep: string): string {
  return rs.map((r) => RESOURCE_LABEL[r]).join(sep);
}

function tradeDiscountText(td: NonNullable<CardDef['tradeDiscount']>): string {
  const bits: string[] = [];
  if (td.raw && td.raw.length > 0) bits.push(`raw from ${td.raw.join(' & ')}`);
  if (td.manufactured && td.manufactured.length > 0) bits.push('manufactured from both');
  return `Buy ${bits.join(' and ')} for 1 coin`;
}

function scopeText(scope: 'self' | 'selfAndNeighbors' | 'neighbors'): string {
  if (scope === 'self') return 'your city';
  if (scope === 'neighbors') return 'each neighbour';
  return 'you & both neighbours';
}

function commercialText(c: Commercial): string {
  const per =
    c.target === 'wonderStage' ? 'wonder stage' : `${CARD_COLOR_LABEL[c.target].toLowerCase()} card`;
  const gains: string[] = [];
  if (c.coinsPer > 0) gains.push(`${c.coinsPer} coin${c.coinsPer > 1 ? 's' : ''}`);
  if (c.vpPer > 0) gains.push(`${c.vpPer} VP`);
  return `${gains.join(' & ')} per ${per} in ${scopeText(c.scope)}`;
}

function guildText(g: GuildEffect): string {
  switch (g.kind) {
    case 'perColor':
      return `${g.vpPer} VP per ${CARD_COLOR_LABEL[g.color].toLowerCase()} card among ${scopeText(g.scope)}`;
    case 'perWonderStage':
      return `${g.vpPer} VP per wonder stage among ${scopeText(g.scope)}`;
    case 'perDefeatToken':
      return `${g.vpPer} VP per defeat token among ${scopeText(g.scope)}`;
    case 'shipowners':
      return '1 VP per raw, manufactured & guild card in your city';
    case 'scienceWildcard':
      return 'Counts as any one science symbol';
  }
}

/** One-line, in-voice summary of a card's effect, by name (uses the card DB). */
export function describeCard(name: string): string {
  const d = cardDef(name);
  const parts: string[] = [];
  if (d.produces) parts.push(`Yields ${joinResources(d.produces, ' + ')}`);
  if (d.choiceProduces) parts.push(`Yields ${joinResources(d.choiceProduces, ' / ')}`);
  if (d.science) parts.push(`${SCIENCE_LABEL[d.science]} symbol`);
  if (d.shields) parts.push(`${d.shields} shield${d.shields > 1 ? 's' : ''}`);
  if (d.vp) parts.push(`${d.vp} victory point${d.vp > 1 ? 's' : ''}`);
  if (d.coins) parts.push(`+${d.coins} coins now`);
  if (d.tradeDiscount) parts.push(tradeDiscountText(d.tradeDiscount));
  if (d.commercial) parts.push(commercialText(d.commercial));
  if (d.guild) parts.push(guildText(d.guild));
  return parts.length > 0 ? parts.join(' · ') : 'A humble structure.';
}

/** Look up a card's colour (for grouping / banding). */
export function colorOf(name: string): CardColor {
  return cardDef(name).color;
}

/** Names this card, once built, chains into for free. */
export function chainsInto(name: string): readonly string[] {
  return cardDef(name).chainTo;
}

// ── City grouping ───────────────────────────────────────────────────────────

export interface CityGroup {
  color: CardColor;
  cards: string[];
}

/** Group a built city's cards by colour, in canonical order, dropping empties. */
export function groupCity(city: readonly string[]): CityGroup[] {
  return CARD_COLOR_ORDER.map((color) => ({
    color,
    cards: city.filter((name) => cardDef(name).color === color),
  })).filter((g) => g.cards.length > 0);
}

// ── Halikarnassos: which discard cards may be built ─────────────────────────

/**
 * Which discard-pile cards the chooser may legally build: any non-duplicate,
 * or — if every card duplicates their city — all of them (official FAQ forces
 * a pick). Returns a boolean mask aligned to `discardPile`.
 */
export function buildableDiscards(discardPile: readonly string[], city: readonly string[]): boolean[] {
  const owned = new Set(city);
  const anyNonDuplicate = discardPile.some((c) => !owned.has(c));
  return discardPile.map((c) => (anyNonDuplicate ? !owned.has(c) : true));
}

// ── Military tug-of-war ─────────────────────────────────────────────────────

export interface MilitaryLine {
  player: string;
  neighbor: string;
  outcome: 'win' | 'loss' | 'tie';
  delta: number;
}

/** Runtime-narrow a raw event payload into typed military results. */
export function parseMilitaryResults(raw: unknown): MilitaryLine[] {
  if (!Array.isArray(raw)) return [];
  const out: MilitaryLine[] = [];
  for (const r of raw) {
    if (r === null || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (
      typeof o.player === 'string' &&
      typeof o.neighbor === 'string' &&
      (o.outcome === 'win' || o.outcome === 'loss' || o.outcome === 'tie') &&
      typeof o.delta === 'number'
    ) {
      out.push({ player: o.player, neighbor: o.neighbor, outcome: o.outcome, delta: o.delta });
    }
  }
  return out;
}

/**
 * The viewer's own two comparisons (left neighbour first, then right), pulled
 * from a flat military result list. The engine emits, per player, `[vs left,
 * vs right]`, so the first match is always the left duel.
 */
export function viewerMilitary(results: readonly MilitaryLine[], you: string | null): {
  left: MilitaryLine | null;
  right: MilitaryLine | null;
} {
  if (you === null) return { left: null, right: null };
  const mine = results.filter((r) => r.player === you);
  return { left: mine[0] ?? null, right: mine[1] ?? null };
}

/** Position (0..1) of the tug-of-war knob: your share of the two shield totals. */
export function tugFraction(mine: number, theirs: number): number {
  const total = mine + theirs;
  return total === 0 ? 0.5 : mine / total;
}

// ── Scorecard ───────────────────────────────────────────────────────────────

/** A scored column, in official scoring order (coins→treasury, etc.). */
export interface ScoreCategory {
  key: 'military' | 'treasury' | 'wonders' | 'civilian' | 'commercial' | 'guilds' | 'scientific';
  label: string;
}

export const SCORE_CATEGORIES: readonly ScoreCategory[] = [
  { key: 'military', label: 'Conflict' },
  { key: 'treasury', label: 'Coins' },
  { key: 'wonders', label: 'Wonder' },
  { key: 'civilian', label: 'Civic' },
  { key: 'commercial', label: 'Commerce' },
  { key: 'guilds', label: 'Guilds' },
  { key: 'scientific', label: 'Science' },
];

/**
 * Scores ranked for the podium: highest total first, coins as the tie-break —
 * exactly the engine's own winner ordering.
 */
export function rankedScores(scores: readonly ScoreBreakdown[]): ScoreBreakdown[] {
  return [...scores].sort((a, b) => b.total - a.total || b.coins - a.coins);
}

/**
 * Which category columns (0-based, out of `categoryCount`) newly start
 * counting up as the scorecard's elapsed clock advances from `prevElapsedMs`
 * to `nextElapsedMs` — a column "starts" the instant its `col * stepMs`
 * threshold is crossed, matching `Scorecard`'s own `revealed(col)` check.
 * Pure and DOM-free so it's unit-testable: silent on the initial render
 * (`prevElapsedMs` undefined), silent when the clock hasn't moved, fires
 * once per column per crossing — never per intermediate count-up tick.
 */
export function categoriesRevealedBetween(
  prevElapsedMs: number | undefined,
  nextElapsedMs: number,
  categoryCount: number,
  stepMs: number,
): number[] {
  if (prevElapsedMs === undefined || nextElapsedMs <= prevElapsedMs) return [];
  const out: number[] = [];
  for (let col = 0; col < categoryCount; col++) {
    const threshold = col * stepMs;
    if (threshold > prevElapsedMs && threshold <= nextElapsedMs) out.push(col);
  }
  return out;
}

// ── Log narration ───────────────────────────────────────────────────────────

/** Format the structured engine log into in-voice narration lines. */
export function formatLog(view: View): string[] {
  const name = (id: string): string => nameOf(view, id);
  const lines: string[] = [];
  for (const entry of view.log) {
    switch (entry.kind) {
      case 'age-start':
        lines.push(`— Age ${roman(entry.age)} dawns —`);
        break;
      case 'reveal': {
        const built = entry.plays.filter((p) => p.use === 'build').length;
        const wonders = entry.plays.filter((p) => p.use === 'wonder').length;
        const discards = entry.plays.filter((p) => p.use === 'discard').length;
        const bits: string[] = [];
        if (built > 0) bits.push(`${built} built`);
        if (wonders > 0) bits.push(`${wonders} raised a wonder`);
        if (discards > 0) bits.push(`${discards} sold for coin`);
        lines.push(`Turn ${entry.turn}: ${bits.join(', ') || 'the hands passed'}.`);
        break;
      }
      case 'military': {
        const wins = entry.results.filter((r) => r.outcome === 'win').length;
        lines.push(`Age ${roman(entry.age)} conflicts settled — ${wins} victories claimed.`);
        break;
      }
      case 'halikarnassos':
        lines.push(`${name(entry.player)} recovered ${entry.card} from the discard pile.`);
        break;
      case 'end':
        lines.push(entry.summary);
        break;
    }
  }
  return lines;
}
