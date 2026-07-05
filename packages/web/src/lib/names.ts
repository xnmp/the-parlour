/**
 * Parlour name generator — adjective + noun, in-voice.
 * Pure: pass a `rand` for deterministic results in tests.
 */

export const ADJECTIVES: readonly string[] = [
  'Velvet',
  'Improbable',
  'Midnight',
  'Gilded',
  'Restless',
  'Crimson',
  'Wayward',
  'Dapper',
  'Peculiar',
  'Smoky',
  'Marbled',
  'Reckless',
  'Genteel',
  'Nocturnal',
  'Brazen',
  'Wistful',
  'Ivory',
  'Sly',
  'Copper',
  'Errant',
  'Plush',
  'Furtive',
  'Amber',
  'Cordial',
  'Roguish',
  'Sable',
  'Winsome',
  'Ashen',
  'Jaunty',
  'Opulent',
  'Feral',
  'Candlelit',
  'Ruinous',
  'Silken',
  'Grave',
  'Lucky',
  'Hushed',
  'Vagrant',
  'Burnished',
  'Twilit',
];

export const NOUNS: readonly string[] = [
  'Badger',
  'Duchess',
  'Kettle',
  'Magpie',
  'Baron',
  'Lantern',
  'Fox',
  'Marquis',
  'Otter',
  'Crow',
  'Countess',
  'Heron',
  'Vicar',
  'Moth',
  'Gambler',
  'Sparrow',
  'Weasel',
  'Cellist',
  'Raven',
  'Tinker',
  'Stoat',
  'Diplomat',
  'Hare',
  'Usher',
  'Marten',
  'Pilgrim',
  'Wren',
  'Croupier',
  'Ferret',
  'Dowager',
  'Owl',
  'Jester',
  'Lynx',
  'Curator',
  'Beetle',
  'Nomad',
  'Pheasant',
  'Rook',
  'Vagabond',
  'Kingfisher',
];

const pick = <T>(items: readonly T[], rand: () => number): T => {
  const i = Math.floor(rand() * items.length);
  // Guard against rand() === 1 (out of the [0,1) contract) or NaN.
  const safe = Number.isFinite(i) ? Math.min(Math.max(i, 0), items.length - 1) : 0;
  return items[safe]!;
};

/** "Velvet Badger" — an adjective + noun drawn from the parlour lists. */
export function generateName(rand: () => number = Math.random): string {
  return `${pick(ADJECTIVES, rand)} ${pick(NOUNS, rand)}`;
}

/** Total distinct pairs the generator can produce. */
export const NAME_SPACE = ADJECTIVES.length * NOUNS.length;
