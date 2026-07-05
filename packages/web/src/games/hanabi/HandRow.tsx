import type { HandView } from '@parlour/games/hanabi/engine.js';
import { Coaster } from '../../components/Coaster';
import { CardBack, CardFace } from './Card';
import { isOtherCard } from './logic';

interface OtherHandPanelProps {
  hand: HandView;
  isCurrentTurn: boolean;
  isTargeted: boolean;
  canTarget: boolean;
  onSelectTarget: () => void;
  rippleKeyFor: (index: number) => number;
}

/** Someone else's hand (or, for a spectator, literally anyone's): every card face-up. */
export function OtherHandPanel({
  hand,
  isCurrentTurn,
  isTargeted,
  canTarget,
  onSelectTarget,
  rippleKeyFor,
}: OtherHandPanelProps) {
  return (
    <div className={`hb-hand ${isCurrentTurn ? 'hb-hand--current' : ''} ${isTargeted ? 'hb-hand--targeted' : ''}`}>
      <button
        type="button"
        className="hb-hand__header"
        data-testid={`hanabi-clue-target-${hand.playerId}`}
        disabled={!canTarget}
        aria-pressed={isTargeted}
        title={canTarget ? `Give ${hand.playerName} a clue` : undefined}
        onClick={onSelectTarget}
      >
        <Coaster name={hand.playerName} size={26} />
        <span className="hb-hand__name">{hand.playerName}</span>
        {isCurrentTurn && (
          <span className="hb-hand__turn-mark" aria-hidden="true" title="Their turn">
            ●
          </span>
        )}
      </button>
      <div className="hb-hand__cards">
        {hand.cards.filter(isOtherCard).map((card, i) => (
          <CardFace key={i} playerId={hand.playerId} index={i} card={card} rippleKey={rippleKeyFor(i)} />
        ))}
      </div>
    </div>
  );
}

interface OwnHandProps {
  hand: HandView;
  selectedIndex: number | null;
  expanded: ReadonlySet<number>;
  interactive: boolean;
  rippleKeyFor: (index: number) => number;
  onSelect: (index: number) => void;
  onToggleExpand: (index: number) => void;
}

/** Your own hand: card backs only, wearing whatever clues you've pinned to them. */
export function OwnHand({
  hand,
  selectedIndex,
  expanded,
  interactive,
  rippleKeyFor,
  onSelect,
  onToggleExpand,
}: OwnHandProps) {
  return (
    <div className="hb-hand hb-hand--own">
      <div className="hb-hand__header hb-hand__header--own">
        <Coaster name={hand.playerName} size={26} />
        <span className="hb-hand__name">
          {hand.playerName}
          <span className="hb-hand__you">you</span>
        </span>
      </div>
      <div className="hb-hand__cards">
        {hand.cards.map((card, i) => (
          <CardBack
            key={i}
            index={i}
            knowledge={card.knowledge}
            selected={selectedIndex === i}
            expanded={expanded.has(i)}
            interactive={interactive}
            rippleKey={rippleKeyFor(i)}
            onSelect={() => onSelect(i)}
            onToggleExpand={() => onToggleExpand(i)}
          />
        ))}
      </div>
    </div>
  );
}
