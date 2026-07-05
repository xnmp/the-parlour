/**
 * Parlour name generator — adjective + noun, in-voice.
 * Pure: pass a `rand` for deterministic results in tests.
 */
export declare const ADJECTIVES: readonly string[];
export declare const NOUNS: readonly string[];
/** "Velvet Badger" — an adjective + noun drawn from the parlour lists. */
export declare function generateName(rand?: () => number): string;
/** Total distinct pairs the generator can produce. */
export declare const NAME_SPACE: number;
//# sourceMappingURL=names.d.ts.map