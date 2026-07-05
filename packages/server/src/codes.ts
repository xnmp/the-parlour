/**
 * Lobby codes: `WORD-WORD-NN` from two small curated word lists with a
 * cozy-parlour flavor. Codes are canonically uppercase; joins are
 * case-insensitive. Collisions against live lobbies are retried.
 */

const ADJECTIVES = [
  'AMBER', 'VELVET', 'GILDED', 'PLUSH', 'RUSTIC', 'MISTY', 'HUSHED', 'DUSKY',
  'MELLOW', 'GOLDEN', 'IVORY', 'SABLE', 'SILKEN', 'FADED', 'QUIET', 'SNUG',
  'BRASS', 'COPPER', 'HAZEL', 'MAUVE', 'SEPIA', 'TAWNY', 'WOVEN', 'SUNLIT',
  'FROSTED', 'DAPPER', 'OAKEN', 'PEWTER', 'DUSTY', 'ROSY', 'TENDER', 'COZY',
  'WARM', 'SOFT', 'LACED', 'DAINTY', 'HOMELY', 'GENTLE', 'DREAMY', 'WINTRY',
] as const;

const NOUNS = [
  'FOX', 'LANTERN', 'CLOVER', 'HEARTH', 'KETTLE', 'QUILL', 'EMBER', 'ROBIN',
  'BADGER', 'MAPLE', 'ACORN', 'THISTLE', 'WILLOW', 'SPARROW', 'OTTER', 'HOLLY',
  'BRAMBLE', 'FERN', 'MOSS', 'PEBBLE', 'CINDER', 'TEAPOT', 'SCONCE', 'ARMCHAIR',
  'MANTEL', 'ATTIC', 'PARLOUR', 'SATCHEL', 'MITTEN', 'LEDGER', 'DOMINO', 'MARBLE',
  'RIBBON', 'BUTTON', 'THIMBLE', 'LOCKET', 'WALNUT', 'HAZELNUT', 'COTTAGE', 'HAMLET',
] as const;

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

/** Generate a fresh code, retrying until `isTaken` rejects it. */
export function generateCode(isTaken: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const num = Math.floor(Math.random() * 100).toString().padStart(2, '0');
    const code = `${pick(ADJECTIVES)}-${pick(NOUNS)}-${num}`;
    if (!isTaken(code)) return code;
  }
  // Astronomically unlikely fallback.
  return `PARLOUR-ROOM-${Date.now().toString().slice(-6)}`;
}

/** Canonicalize a user-supplied code for lookup. */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}
