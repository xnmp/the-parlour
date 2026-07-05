import type { CSSProperties } from 'react';
import type { CardColor } from '@parlour/games/codenames/types.js';
import { colorLabel } from './lib';
import './Card.css';

interface CardProps {
  index: number;
  word: string;
  /** Non-null once this card has been flipped for everyone. */
  color: CardColor | null;
  /** The true color, visible only to spymasters, before it's revealed. */
  keyColor?: CardColor | null;
  /** Whether the viewer may legally guess this card right now. */
  canGuess: boolean;
  /** Stagger offset for the flip transition, in ms. */
  revealDelayMs: number;
  onGuess: (index: number) => void;
}

const KEY_MARK: Record<CardColor, string> = {
  red: 'R',
  blue: 'B',
  bystander: '·',
  assassin: '☠',
};

export function Card({ index, word, color, keyColor, canGuess, revealDelayMs, onGuess }: CardProps) {
  const revealed = color !== null;
  const disabled = revealed || !canGuess;
  const hint = !revealed && keyColor ? keyColor : null;

  const cls = [
    'cn-card',
    revealed && 'cn-card--revealed',
    revealed && color === 'assassin' && 'cn-card--assassin',
    !revealed && canGuess && 'cn-card--guessable',
    hint && `cn-card--hint-${hint}`,
  ]
    .filter(Boolean)
    .join(' ');

  const label = color !== null
    ? `${word}, revealed — ${colorLabel(color)}`
    : hint
      ? `${word}, unrevealed. Your key says ${colorLabel(hint).toLowerCase()}.`
      : canGuess
        ? `${word} — tap to guess`
        : `${word}, unrevealed`;

  const style = { '--reveal-delay': `${revealDelayMs}ms` } as CSSProperties;

  return (
    <button
      type="button"
      className={cls}
      style={style}
      disabled={disabled}
      aria-label={label}
      data-testid={`codenames-card-${index}`}
      data-key={hint ?? undefined}
      onClick={() => {
        if (canGuess && !revealed) onGuess(index);
      }}
    >
      <span className="cn-card__inner">
        <span className="cn-card__front">
          <span className="cn-card__word">{word}</span>
          {hint && (
            <span className="cn-card__hint-mark" aria-hidden="true">
              {KEY_MARK[hint]}
            </span>
          )}
        </span>
        <span className={`cn-card__back cn-card__back--${color ?? 'bystander'}`}>
          <span className="cn-card__word">{word}</span>
          {color && (
            <span className="cn-card__caption">
              {color === 'assassin' ? '☠ assassin' : colorLabel(color)}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
