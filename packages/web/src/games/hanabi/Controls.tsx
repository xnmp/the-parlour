import type { Clue, OtherViewCard } from '@parlour/games/hanabi/engine.js';
import { Button } from '../../components/Button';
import { COLOR_LABEL, COLOR_NAME, COLORS, RANKS, legalColorClues, legalRankClues, type Selection } from './logic';

interface ControlsProps {
  selection: Selection;
  canDiscard: boolean;
  targetHand: OtherViewCard[];
  onPlay: () => void;
  onDiscard: () => void;
  onPickClue: (clue: Clue) => void;
  onGiveClue: () => void;
  onCancel: () => void;
}

const clueEquals = (a: Clue | null, b: Clue): boolean =>
  a !== null && a.kind === b.kind && (a.kind === 'color' && b.kind === 'color' ? a.color === b.color : a.kind === 'rank' && b.kind === 'rank' && a.rank === b.rank);

/** The action bar for your turn: play/discard once a card is picked, or a clue chooser once a player is picked. */
export function Controls({
  selection,
  canDiscard,
  targetHand,
  onPlay,
  onDiscard,
  onPickClue,
  onGiveClue,
  onCancel,
}: ControlsProps) {
  if (!selection) {
    return (
      <p className="hb-controls__hint">
        Select one of your own cards to play or discard it, or select another player to give them a clue.
      </p>
    );
  }

  if (selection.kind === 'card') {
    return (
      <div className="hb-controls hb-controls--card">
        <p className="hb-controls__hint">Card {selection.index + 1} selected — what'll it be?</p>
        <div className="hb-controls__actions">
          <Button variant="brass" data-testid="hanabi-play" onClick={onPlay}>
            Play it
          </Button>
          <Button
            variant="danger"
            data-testid="hanabi-discard"
            disabled={!canDiscard}
            title={canDiscard ? 'Discard it for a clue token' : 'Clue tokens are full at 8/8 — nothing to make room for'}
            onClick={onDiscard}
          >
            Discard it
          </Button>
          <Button variant="quiet" onClick={onCancel}>
            Never mind
          </Button>
        </div>
      </div>
    );
  }

  const legalColors = legalColorClues(targetHand);
  const legalRanks = legalRankClues(targetHand);

  return (
    <div className="hb-controls hb-controls--clue">
      <p className="hb-controls__hint">Clueing {selection.playerName} — pick a color or a rank to point at.</p>
      <div className="hb-clue-row" role="group" aria-label="Color clues">
        {COLORS.map((color) => (
          <button
            key={color}
            type="button"
            className={`hb-clue-chip hb-clue-chip--${color} ${clueEquals(selection.clue, { kind: 'color', color }) ? 'is-picked' : ''}`}
            data-testid={`hanabi-clue-color-${color}`}
            disabled={!legalColors.has(color)}
            title={legalColors.has(color) ? `Clue ${COLOR_NAME[color]}` : `No ${COLOR_NAME[color]} cards in that hand`}
            onClick={() => onPickClue({ kind: 'color', color })}
          >
            {COLOR_LABEL[color]}
          </button>
        ))}
      </div>
      <div className="hb-clue-row" role="group" aria-label="Rank clues">
        {RANKS.map((rank) => (
          <button
            key={rank}
            type="button"
            className={`hb-clue-chip hb-clue-chip--rank ${clueEquals(selection.clue, { kind: 'rank', rank }) ? 'is-picked' : ''}`}
            data-testid={`hanabi-clue-rank-${rank}`}
            disabled={!legalRanks.has(rank)}
            title={legalRanks.has(rank) ? `Clue rank ${rank}` : `No rank ${rank} cards in that hand`}
            onClick={() => onPickClue({ kind: 'rank', rank })}
          >
            {rank}
          </button>
        ))}
      </div>
      <div className="hb-controls__actions">
        <Button variant="brass" data-testid="hanabi-clue-give" disabled={!selection.clue} onClick={onGiveClue}>
          Give the clue
        </Button>
        <Button variant="quiet" onClick={onCancel}>
          Never mind
        </Button>
      </div>
    </div>
  );
}
