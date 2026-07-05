/**
 * 7 Wonders card database — base game, transcribed VERBATIM from
 * docs/games/seven-wonders.md (cross-checked against four open-source
 * implementations). Copy counts per player-count and chain links are exact.
 *
 * Gray (manufactured) cards appear in both Age I and Age II with identical
 * effects but different copy counts, so their EFFECT definition lives once in
 * {@link CARDS} while each age's deck table lists them separately with the
 * right counts. A card's NAME is its structure identity (used for the
 * no-duplicate rule), so a name may legitimately appear in two age decks.
 */

export type Resource = 'wood' | 'stone' | 'ore' | 'clay' | 'glass' | 'papyrus' | 'loom';
export type CardColor = 'brown' | 'gray' | 'blue' | 'green' | 'red' | 'yellow' | 'purple';
export type Science = 'compass' | 'gear' | 'tablet';
/** A trading direction relative to a player: their left or right neighbour. */
export type Side = 'left' | 'right';

export const RAW_RESOURCES: readonly Resource[] = ['wood', 'stone', 'ore', 'clay'];
export const MANUFACTURED_RESOURCES: readonly Resource[] = ['glass', 'papyrus', 'loom'];

export function isRaw(r: Resource): boolean {
  return r === 'wood' || r === 'stone' || r === 'ore' || r === 'clay';
}

/** Per-player-count copy counts, indexed `[N-3]` for N in 3..7. */
export type Counts = readonly [number, number, number, number, number];

/** A yellow "commercial" card that pays coins on build and/or VP at scoring. */
export interface Commercial {
  /** Which card colour (or wonder stages) to tally. */
  target: 'brown' | 'gray' | 'yellow' | 'wonderStage';
  /** Count only your own city, or your city plus both neighbours'. */
  scope: 'self' | 'selfAndNeighbors';
  /** Coins granted immediately at build, per counted item. */
  coinsPer: number;
  /** Victory points granted at final scoring, per counted item. */
  vpPer: number;
}

/** A purple guild's end-game scoring rule. */
export type GuildEffect =
  | { kind: 'perColor'; color: CardColor; scope: 'neighbors' | 'selfAndNeighbors' | 'self'; vpPer: number }
  | { kind: 'perWonderStage'; scope: 'selfAndNeighbors'; vpPer: number }
  | { kind: 'perDefeatToken'; scope: 'neighbors'; vpPer: number }
  | { kind: 'shipowners' }
  | { kind: 'scienceWildcard' };

/** Static definition of one card type. Copy counts are held in the deck tables. */
export interface CardDef {
  name: string;
  color: CardColor;
  cost: { coins: number; resources: readonly Resource[] };
  /** Names of cards this card, once built, lets you build for free (chain). */
  chainTo: readonly string[];
  /** Fixed production (brown fixed cards, gray cards). */
  produces?: readonly Resource[];
  /** Choice production: pick one per turn (choice brown, Caravansery, Forum). */
  choiceProduces?: readonly Resource[];
  science?: Science;
  shields?: number;
  /** Flat victory points (blue civilian cards). */
  vp?: number;
  /** Coins granted immediately on build (Tavern). */
  coins?: number;
  /** Trading discounts this card grants the owner. */
  tradeDiscount?: { raw?: readonly Side[]; manufactured?: readonly Side[] };
  commercial?: Commercial;
  guild?: GuildEffect;
}

const R = {
  W: 'wood' as const,
  S: 'stone' as const,
  O: 'ore' as const,
  C: 'clay' as const,
  G: 'glass' as const,
  P: 'papyrus' as const,
  L: 'loom' as const,
};

const cost = (coins: number, ...resources: Resource[]): CardDef['cost'] => ({ coins, resources });
const free: CardDef['cost'] = { coins: 0, resources: [] };

const ALL_CARDS: CardDef[] = [
  // ── Age I brown (raw, sellable) ─────────────────────────────────────────
  { name: 'Clay Pit', color: 'brown', cost: cost(1), chainTo: [], choiceProduces: [R.C, R.O] },
  { name: 'Clay Pool', color: 'brown', cost: free, chainTo: [], produces: [R.C] },
  { name: 'Excavation', color: 'brown', cost: cost(1), chainTo: [], choiceProduces: [R.S, R.C] },
  { name: 'Forest Cave', color: 'brown', cost: cost(1), chainTo: [], choiceProduces: [R.W, R.O] },
  { name: 'Lumber Yard', color: 'brown', cost: free, chainTo: [], produces: [R.W] },
  { name: 'Mine', color: 'brown', cost: cost(1), chainTo: [], choiceProduces: [R.S, R.O] },
  { name: 'Ore Vein', color: 'brown', cost: free, chainTo: [], produces: [R.O] },
  { name: 'Stone Pit', color: 'brown', cost: free, chainTo: [], produces: [R.S] },
  { name: 'Timber Yard', color: 'brown', cost: cost(1), chainTo: [], choiceProduces: [R.S, R.W] },
  { name: 'Tree Farm', color: 'brown', cost: cost(1), chainTo: [], choiceProduces: [R.W, R.C] },

  // ── Gray (manufactured, sellable) — shared across Age I & II ────────────
  { name: 'Glassworks', color: 'gray', cost: free, chainTo: [], produces: [R.G] },
  { name: 'Loom', color: 'gray', cost: free, chainTo: [], produces: [R.L] },
  { name: 'Press', color: 'gray', cost: free, chainTo: [], produces: [R.P] },

  // ── Age I yellow ────────────────────────────────────────────────────────
  { name: 'East Trading Post', color: 'yellow', cost: free, chainTo: ['Forum'], tradeDiscount: { raw: ['right'] } },
  { name: 'West Trading Post', color: 'yellow', cost: free, chainTo: ['Forum'], tradeDiscount: { raw: ['left'] } },
  { name: 'Marketplace', color: 'yellow', cost: free, chainTo: ['Caravansery'], tradeDiscount: { manufactured: ['left', 'right'] } },
  { name: 'Tavern', color: 'yellow', cost: free, chainTo: [], coins: 5 },

  // ── Age I blue ──────────────────────────────────────────────────────────
  { name: 'Altar', color: 'blue', cost: free, chainTo: ['Temple'], vp: 2 },
  { name: 'Theater', color: 'blue', cost: free, chainTo: ['Statue'], vp: 2 },
  { name: 'Baths', color: 'blue', cost: cost(0, R.S), chainTo: ['Aqueduct'], vp: 3 },
  { name: 'Pawnshop', color: 'blue', cost: free, chainTo: [], vp: 3 },

  // ── Age I green ─────────────────────────────────────────────────────────
  { name: 'Apothecary', color: 'green', cost: cost(0, R.L), chainTo: ['Stables', 'Dispensary'], science: 'compass' },
  { name: 'Workshop', color: 'green', cost: cost(0, R.G), chainTo: ['Archery Range', 'Laboratory'], science: 'gear' },
  { name: 'Scriptorium', color: 'green', cost: cost(0, R.P), chainTo: ['Courthouse', 'Library'], science: 'tablet' },

  // ── Age I red ───────────────────────────────────────────────────────────
  { name: 'Stockade', color: 'red', cost: cost(0, R.W), chainTo: [], shields: 1 },
  { name: 'Barracks', color: 'red', cost: cost(0, R.O), chainTo: [], shields: 1 },
  { name: 'Guard Tower', color: 'red', cost: cost(0, R.C), chainTo: [], shields: 1 },

  // ── Age II brown ────────────────────────────────────────────────────────
  { name: 'Sawmill', color: 'brown', cost: cost(1), chainTo: [], produces: [R.W, R.W] },
  { name: 'Quarry', color: 'brown', cost: cost(1), chainTo: [], produces: [R.S, R.S] },
  { name: 'Brickyard', color: 'brown', cost: cost(1), chainTo: [], produces: [R.C, R.C] },
  { name: 'Foundry', color: 'brown', cost: cost(1), chainTo: [], produces: [R.O, R.O] },

  // ── Age II yellow ───────────────────────────────────────────────────────
  { name: 'Caravansery', color: 'yellow', cost: cost(0, R.W, R.W), chainTo: ['Lighthouse'], choiceProduces: [R.W, R.S, R.O, R.C] },
  { name: 'Forum', color: 'yellow', cost: cost(0, R.C, R.C), chainTo: ['Haven'], choiceProduces: [R.L, R.G, R.P] },
  { name: 'Vineyard', color: 'yellow', cost: free, chainTo: [], commercial: { target: 'brown', scope: 'selfAndNeighbors', coinsPer: 1, vpPer: 0 } },
  { name: 'Bazar', color: 'yellow', cost: free, chainTo: [], commercial: { target: 'gray', scope: 'selfAndNeighbors', coinsPer: 2, vpPer: 0 } },

  // ── Age II blue ─────────────────────────────────────────────────────────
  { name: 'Aqueduct', color: 'blue', cost: cost(0, R.S, R.S, R.S), chainTo: [], vp: 5 },
  { name: 'Temple', color: 'blue', cost: cost(0, R.W, R.C, R.G), chainTo: ['Pantheon'], vp: 3 },
  { name: 'Statue', color: 'blue', cost: cost(0, R.W, R.O, R.O), chainTo: ['Gardens'], vp: 4 },
  { name: 'Courthouse', color: 'blue', cost: cost(0, R.C, R.C, R.L), chainTo: [], vp: 4 },

  // ── Age II green ────────────────────────────────────────────────────────
  { name: 'Dispensary', color: 'green', cost: cost(0, R.O, R.O, R.G), chainTo: ['Arena', 'Lodge'], science: 'compass' },
  { name: 'Laboratory', color: 'green', cost: cost(0, R.C, R.C, R.P), chainTo: ['Siege Workshop', 'Observatory'], science: 'gear' },
  { name: 'Library', color: 'green', cost: cost(0, R.S, R.S, R.L), chainTo: ['Senate', 'University'], science: 'tablet' },
  { name: 'School', color: 'green', cost: cost(0, R.W, R.P), chainTo: ['Academy', 'Study'], science: 'tablet' },

  // ── Age II red ──────────────────────────────────────────────────────────
  { name: 'Archery Range', color: 'red', cost: cost(0, R.W, R.W, R.O), chainTo: [], shields: 2 },
  { name: 'Stables', color: 'red', cost: cost(0, R.W, R.O, R.C), chainTo: [], shields: 2 },
  { name: 'Training Ground', color: 'red', cost: cost(0, R.W, R.O, R.O), chainTo: ['Circus'], shields: 2 },
  { name: 'Walls', color: 'red', cost: cost(0, R.S, R.S, R.S), chainTo: ['Fortifications'], shields: 2 },

  // ── Age III yellow ──────────────────────────────────────────────────────
  { name: 'Haven', color: 'yellow', cost: cost(0, R.W, R.O, R.L), chainTo: [], commercial: { target: 'brown', scope: 'self', coinsPer: 1, vpPer: 1 } },
  { name: 'Lighthouse', color: 'yellow', cost: cost(0, R.S, R.G), chainTo: [], commercial: { target: 'yellow', scope: 'self', coinsPer: 1, vpPer: 1 } },
  { name: 'Chamber of Commerce', color: 'yellow', cost: cost(0, R.C, R.C, R.P), chainTo: [], commercial: { target: 'gray', scope: 'self', coinsPer: 2, vpPer: 2 } },
  { name: 'Arena', color: 'yellow', cost: cost(0, R.S, R.S, R.O), chainTo: [], commercial: { target: 'wonderStage', scope: 'self', coinsPer: 3, vpPer: 1 } },

  // ── Age III blue ────────────────────────────────────────────────────────
  { name: 'Gardens', color: 'blue', cost: cost(0, R.W, R.C, R.C), chainTo: [], vp: 5 },
  { name: 'Senate', color: 'blue', cost: cost(0, R.W, R.W, R.S, R.O), chainTo: [], vp: 6 },
  { name: 'Town Hall', color: 'blue', cost: cost(0, R.S, R.S, R.O, R.G), chainTo: [], vp: 6 },
  { name: 'Pantheon', color: 'blue', cost: cost(0, R.C, R.C, R.O, R.G, R.P, R.L), chainTo: [], vp: 7 },
  { name: 'Palace', color: 'blue', cost: cost(0, R.W, R.S, R.O, R.C, R.G, R.P, R.L), chainTo: [], vp: 8 },

  // ── Age III green ───────────────────────────────────────────────────────
  { name: 'Academy', color: 'green', cost: cost(0, R.S, R.S, R.S, R.G), chainTo: [], science: 'compass' },
  { name: 'Lodge', color: 'green', cost: cost(0, R.C, R.C, R.P, R.L), chainTo: [], science: 'compass' },
  { name: 'Observatory', color: 'green', cost: cost(0, R.O, R.O, R.G, R.L), chainTo: [], science: 'gear' },
  { name: 'Study', color: 'green', cost: cost(0, R.W, R.P, R.L), chainTo: [], science: 'gear' },
  { name: 'University', color: 'green', cost: cost(0, R.W, R.W, R.G, R.P), chainTo: [], science: 'tablet' },

  // ── Age III red ─────────────────────────────────────────────────────────
  { name: 'Arsenal', color: 'red', cost: cost(0, R.W, R.W, R.O, R.L), chainTo: [], shields: 3 },
  { name: 'Fortifications', color: 'red', cost: cost(0, R.O, R.O, R.O, R.S), chainTo: [], shields: 3 },
  { name: 'Circus', color: 'red', cost: cost(0, R.S, R.S, R.S, R.O), chainTo: [], shields: 3 },
  { name: 'Siege Workshop', color: 'red', cost: cost(0, R.W, R.C, R.C, R.C), chainTo: [], shields: 3 },

  // ── Purple guilds (1 copy each; N+2 dealt into Age III) ─────────────────
  { name: "Builders' Guild", color: 'purple', cost: cost(0, R.S, R.S, R.C, R.C, R.G), chainTo: [], guild: { kind: 'perWonderStage', scope: 'selfAndNeighbors', vpPer: 1 } },
  { name: "Craftsmen's Guild", color: 'purple', cost: cost(0, R.S, R.S, R.O, R.O), chainTo: [], guild: { kind: 'perColor', color: 'gray', scope: 'neighbors', vpPer: 2 } },
  { name: "Magistrates' Guild", color: 'purple', cost: cost(0, R.W, R.W, R.W, R.S, R.L), chainTo: [], guild: { kind: 'perColor', color: 'blue', scope: 'neighbors', vpPer: 1 } },
  { name: "Philosophers' Guild", color: 'purple', cost: cost(0, R.C, R.C, R.C, R.P, R.L), chainTo: [], guild: { kind: 'perColor', color: 'green', scope: 'neighbors', vpPer: 1 } },
  { name: "Scientists' Guild", color: 'purple', cost: cost(0, R.W, R.W, R.O, R.O, R.P), chainTo: [], guild: { kind: 'scienceWildcard' } },
  { name: "Shipowners' Guild", color: 'purple', cost: cost(0, R.W, R.W, R.W, R.G, R.P), chainTo: [], guild: { kind: 'shipowners' } },
  { name: "Spies' Guild", color: 'purple', cost: cost(0, R.C, R.C, R.C, R.G), chainTo: [], guild: { kind: 'perColor', color: 'red', scope: 'neighbors', vpPer: 1 } },
  { name: "Strategists' Guild", color: 'purple', cost: cost(0, R.S, R.O, R.O, R.L), chainTo: [], guild: { kind: 'perDefeatToken', scope: 'neighbors', vpPer: 1 } },
  { name: "Traders' Guild", color: 'purple', cost: cost(0, R.G, R.P, R.L), chainTo: [], guild: { kind: 'perColor', color: 'yellow', scope: 'neighbors', vpPer: 1 } },
  { name: "Workers' Guild", color: 'purple', cost: cost(0, R.W, R.S, R.O, R.O, R.C), chainTo: [], guild: { kind: 'perColor', color: 'brown', scope: 'neighbors', vpPer: 1 } },
];

/** Registry keyed by card name. Unique across the whole game (gray shared once). */
export const CARDS: Readonly<Record<string, CardDef>> = Object.freeze(
  Object.fromEntries(ALL_CARDS.map((c) => [c.name, c])),
);

export function cardDef(name: string): CardDef {
  const def = CARDS[name];
  if (!def) throw new Error(`unknown card: ${name}`);
  return def;
}

/** One line of a per-age deck-composition table. */
export interface DeckEntry {
  name: string;
  counts: Counts;
}

export const AGE_I: readonly DeckEntry[] = [
  { name: 'Clay Pit', counts: [1, 1, 1, 1, 1] },
  { name: 'Clay Pool', counts: [1, 1, 2, 2, 2] },
  { name: 'Excavation', counts: [0, 1, 1, 1, 1] },
  { name: 'Forest Cave', counts: [0, 0, 1, 1, 1] },
  { name: 'Lumber Yard', counts: [1, 2, 2, 2, 2] },
  { name: 'Mine', counts: [0, 0, 0, 1, 1] },
  { name: 'Ore Vein', counts: [1, 2, 2, 2, 2] },
  { name: 'Stone Pit', counts: [1, 1, 2, 2, 2] },
  { name: 'Timber Yard', counts: [1, 1, 1, 1, 1] },
  { name: 'Tree Farm', counts: [0, 0, 0, 1, 1] },
  { name: 'Glassworks', counts: [1, 1, 1, 2, 2] },
  { name: 'Loom', counts: [1, 1, 1, 2, 2] },
  { name: 'Press', counts: [1, 1, 1, 2, 2] },
  { name: 'East Trading Post', counts: [1, 1, 1, 1, 2] },
  { name: 'West Trading Post', counts: [1, 1, 1, 1, 2] },
  { name: 'Marketplace', counts: [1, 1, 1, 2, 2] },
  { name: 'Tavern', counts: [0, 1, 2, 2, 3] },
  { name: 'Altar', counts: [1, 1, 2, 2, 2] },
  { name: 'Theater', counts: [1, 1, 1, 2, 2] },
  { name: 'Baths', counts: [1, 1, 1, 1, 2] },
  { name: 'Pawnshop', counts: [0, 1, 1, 1, 2] },
  { name: 'Apothecary', counts: [1, 1, 2, 2, 2] },
  { name: 'Workshop', counts: [1, 1, 1, 1, 2] },
  { name: 'Scriptorium', counts: [1, 2, 2, 2, 2] },
  { name: 'Stockade', counts: [1, 1, 1, 1, 2] },
  { name: 'Barracks', counts: [1, 1, 2, 2, 2] },
  { name: 'Guard Tower', counts: [1, 2, 2, 2, 2] },
];

export const AGE_II: readonly DeckEntry[] = [
  { name: 'Sawmill', counts: [1, 2, 2, 2, 2] },
  { name: 'Quarry', counts: [1, 2, 2, 2, 2] },
  { name: 'Brickyard', counts: [1, 2, 2, 2, 2] },
  { name: 'Foundry', counts: [1, 2, 2, 2, 2] },
  { name: 'Loom', counts: [1, 1, 2, 2, 2] },
  { name: 'Glassworks', counts: [1, 1, 2, 2, 2] },
  { name: 'Press', counts: [1, 1, 2, 2, 2] },
  { name: 'Caravansery', counts: [1, 1, 2, 3, 3] },
  { name: 'Forum', counts: [1, 1, 1, 2, 3] },
  { name: 'Vineyard', counts: [1, 1, 1, 2, 2] },
  { name: 'Bazar', counts: [0, 1, 1, 1, 2] },
  { name: 'Aqueduct', counts: [1, 1, 1, 1, 2] },
  { name: 'Temple', counts: [1, 1, 1, 2, 2] },
  { name: 'Statue', counts: [1, 1, 1, 1, 2] },
  { name: 'Courthouse', counts: [1, 1, 2, 2, 2] },
  { name: 'Dispensary', counts: [1, 2, 2, 2, 2] },
  { name: 'Laboratory', counts: [1, 1, 2, 2, 2] },
  { name: 'Library', counts: [1, 1, 1, 2, 2] },
  { name: 'School', counts: [1, 1, 1, 1, 2] },
  { name: 'Archery Range', counts: [1, 1, 1, 2, 2] },
  { name: 'Stables', counts: [1, 1, 2, 2, 2] },
  { name: 'Training Ground', counts: [0, 1, 1, 2, 3] },
  { name: 'Walls', counts: [1, 1, 1, 1, 2] },
];

export const AGE_III_BASE: readonly DeckEntry[] = [
  { name: 'Haven', counts: [1, 2, 2, 2, 2] },
  { name: 'Lighthouse', counts: [1, 1, 1, 2, 2] },
  { name: 'Chamber of Commerce', counts: [0, 1, 1, 2, 2] },
  { name: 'Arena', counts: [1, 1, 2, 2, 3] },
  { name: 'Gardens', counts: [1, 2, 2, 2, 2] },
  { name: 'Senate', counts: [1, 1, 2, 2, 2] },
  { name: 'Town Hall', counts: [1, 1, 2, 3, 3] },
  { name: 'Pantheon', counts: [1, 1, 1, 2, 2] },
  { name: 'Palace', counts: [1, 1, 1, 1, 2] },
  { name: 'Academy', counts: [1, 1, 1, 1, 2] },
  { name: 'Lodge', counts: [1, 1, 1, 2, 2] },
  { name: 'Observatory', counts: [1, 1, 1, 1, 2] },
  { name: 'Study', counts: [1, 1, 2, 2, 2] },
  { name: 'University', counts: [1, 2, 2, 2, 2] },
  { name: 'Arsenal', counts: [1, 2, 2, 2, 3] },
  { name: 'Fortifications', counts: [1, 1, 1, 1, 2] },
  { name: 'Circus', counts: [0, 1, 2, 3, 3] },
  { name: 'Siege Workshop', counts: [1, 1, 2, 2, 2] },
];

/** The ten purple guilds; N+2 are dealt at random into the Age III deck. */
export const GUILD_NAMES: readonly string[] = [
  "Builders' Guild",
  "Craftsmen's Guild",
  "Magistrates' Guild",
  "Philosophers' Guild",
  "Scientists' Guild",
  "Shipowners' Guild",
  "Spies' Guild",
  "Strategists' Guild",
  "Traders' Guild",
  "Workers' Guild",
];

/** Copy count for a deck entry at player count N (3..7). */
export function countFor(entry: DeckEntry, playerCount: number): number {
  const idx = playerCount - 3;
  const c = entry.counts[idx];
  if (c === undefined) throw new Error(`player count out of range: ${playerCount}`);
  return c;
}

function expand(entries: readonly DeckEntry[], playerCount: number): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    const n = countFor(entry, playerCount);
    for (let i = 0; i < n; i++) out.push(entry.name);
  }
  return out;
}

/**
 * Build an age's face-up deck (with copies, unshuffled). For Age III, the
 * caller supplies the N+2 guild names already chosen via rng at setup.
 */
export function buildAgeDeck(age: 1 | 2 | 3, playerCount: number, guilds: readonly string[] = []): string[] {
  if (age === 1) return expand(AGE_I, playerCount);
  if (age === 2) return expand(AGE_II, playerCount);
  return [...expand(AGE_III_BASE, playerCount), ...guilds];
}
