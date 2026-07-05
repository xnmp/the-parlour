import type { AlbumItem } from '@parlour/games/gartic/engine.js';
import { AnimatedDrawing } from './AnimatedDrawing';
import { Typewriter } from './Typewriter';

interface RevealItemCardProps {
  item: AlbumItem;
  authorName: string;
  /** True for the single most-recently-revealed item; plays its flourish. */
  isFresh: boolean;
}

/** One page of an album's flipbook: a text card or a drawing card. */
export function RevealItemCard({ item, authorName, isFresh }: RevealItemCardProps) {
  return (
    <div className={`gartic-item gartic-item--${item.kind} ${isFresh ? 'gartic-item--fresh' : ''}`}>
      <div className="gartic-item__by">{item.kind === 'text' ? `${authorName} wrote` : `${authorName} drew`}</div>
      {item.kind === 'text' ? (
        <Typewriter text={item.text} active={isFresh} />
      ) : (
        <AnimatedDrawing strokes={item.strokes} active={isFresh} className="gartic-item__canvas" />
      )}
    </div>
  );
}
