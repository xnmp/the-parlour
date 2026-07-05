/**
 * Parses the engine's `hintMask` string (revealed letters in place,
 * underscores for hidden letters, spaces preserved as gaps — see
 * docs/games/drawasaurus.md "Hints") into tile descriptors `HintMask.tsx`
 * renders as letter tiles.
 */

export type HintTile =
  | { readonly kind: 'space' }
  | { readonly kind: 'blank' }
  | { readonly kind: 'revealed'; readonly char: string };

export function parseHintMask(mask: string): HintTile[] {
  return Array.from(mask).map((ch) => {
    if (ch === ' ') return { kind: 'space' } as const;
    if (ch === '_') return { kind: 'blank' } as const;
    return { kind: 'revealed', char: ch } as const;
  });
}
