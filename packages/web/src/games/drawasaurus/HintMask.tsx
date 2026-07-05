import { parseHintMask } from './hintTiles';

interface HintMaskProps {
  mask: string;
}

/**
 * The word-shape mask as letter tiles: underscores render as empty tiles,
 * spaces as a plain gap (not a tile), and revealed letters flip in. Each
 * revealed tile is keyed by its revealed-ness so React mounts a fresh node
 * the instant a letter reveals — which is what makes the flip-in keyframe
 * (a plain CSS "enter" animation) fire, with no extra JS state needed.
 */
export function HintMask({ mask }: HintMaskProps) {
  const tiles = parseHintMask(mask);
  return (
    <div className="dz-hint" data-testid="draw-hint" aria-label={`Word shape: ${mask.replace(/_/g, '–')}`}>
      {tiles.map((tile, i) => {
        if (tile.kind === 'space') {
          return <span key={`${i}-space`} className="dz-hint__gap" aria-hidden="true" />;
        }
        if (tile.kind === 'revealed') {
          return (
            <span key={`${i}-${tile.char}`} className="dz-hint__tile dz-hint__tile--revealed">
              {tile.char}
            </span>
          );
        }
        return <span key={`${i}-blank`} className="dz-hint__tile" aria-hidden="true" />;
      })}
    </div>
  );
}
