import type { Color, PieceKind } from '@parlour/games/chess4/board.js';
import { PIECE_NAME, PieceSvg } from './pieces';

const CHOICES: readonly PieceKind[] = ['q', 'r', 'b', 'n'];

interface PromotionPickerProps {
  color: Color;
  onChoose: (kind: PieceKind) => void;
  onCancel: () => void;
}

/** Modal promotion picker. Nothing has been sent to the server yet — cancel is free. */
export function PromotionPicker({ color, onChoose, onCancel }: PromotionPickerProps) {
  return (
    <div className="chess4-modal-backdrop" onClick={onCancel}>
      <div
        className="chess4-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Choose a promotion"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel();
        }}
      >
        <p className="chess4-modal__title">Promote to…</p>
        <div className="chess4-modal__choices">
          {CHOICES.map((kind) => (
            <button
              key={kind}
              type="button"
              className="chess4-promo-btn"
              data-testid={`chess4-promotion-${kind}`}
              aria-label={PIECE_NAME[kind]}
              autoFocus={kind === 'q'}
              onClick={() => onChoose(kind)}
            >
              <span className="chess4-piece" data-color={color}>
                <PieceSvg kind={kind} />
              </span>
              <span className="chess4-promo-btn__label">{PIECE_NAME[kind]}</span>
            </button>
          ))}
        </div>
        <button type="button" className="chess4-modal__cancel" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
