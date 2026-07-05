import { useRef } from 'react';
import type { CardColor, ViewCard } from '@parlour/games/codenames/types.js';
import { Card } from './Card';
import './Board.css';

const STAGGER_MS = 40;

/**
 * Cards that flip to a revealed color in the same render batch (e.g. a
 * reconnect that skipped several turns) should fan open in board order
 * rather than snap in unison. Diffing against the previous render's cards
 * gives each newly-revealed card its place in that batch; this is derived
 * during render (React's documented "previous render" ref pattern), not an
 * effect, since it depends only on this render's props vs. the last.
 */
function useRevealStagger(cards: readonly ViewCard[]): number[] {
  const prevCardsRef = useRef<readonly ViewCard[]>(cards);
  const delaysRef = useRef<number[]>(cards.map(() => 0));

  if (prevCardsRef.current !== cards) {
    const prev = prevCardsRef.current;
    let order = 0;
    const delays = cards.map((card, i) => {
      const wasHidden = (prev[i]?.color ?? null) === null;
      if (card.color !== null && wasHidden) {
        return (order++) * STAGGER_MS;
      }
      return 0;
    });
    delaysRef.current = delays;
    prevCardsRef.current = cards;
  }

  return delaysRef.current;
}

interface BoardProps {
  cards: readonly ViewCard[];
  /** Full key, present only when the viewer is a spymaster. */
  keyColors?: readonly CardColor[];
  canGuess: boolean;
  onGuess: (index: number) => void;
}

export function Board({ cards, keyColors, canGuess, onGuess }: BoardProps) {
  const delays = useRevealStagger(cards);

  return (
    <div className="cn-board" data-testid="codenames-board">
      {cards.map((card, i) => (
        <Card
          key={i}
          index={i}
          word={card.word}
          color={card.color}
          keyColor={keyColors?.[i] ?? null}
          canGuess={canGuess}
          revealDelayMs={delays[i] ?? 0}
          onGuess={onGuess}
        />
      ))}
    </div>
  );
}
