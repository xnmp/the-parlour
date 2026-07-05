import { PIECE_NAMES, PieceGlyph } from './pieces';
import { PROMOTION_PIECES, type PieceColor, type PromotionPiece } from './moves';

interface PromotionPickerProps {
  color: PieceColor;
  onPick: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

/** Overlay shown when a pawn reaches the last rank: pick queen/rook/bishop/knight. */
export function PromotionPicker({ color, onPick, onCancel }: PromotionPickerProps) {
  return (
    <div className="promo-scrim" onClick={onCancel}>
      <div
        className="promo-picker"
        role="dialog"
        aria-label="Choose a promotion"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="promo-picker__title">Crown it —</p>
        <div className="promo-picker__options">
          {PROMOTION_PIECES.map((piece, i) => (
            <button
              key={piece}
              type="button"
              className="promo-picker__option"
              data-testid={`chess-promotion-${piece}`}
              aria-label={`Promote to ${PIECE_NAMES[piece]}`}
              autoFocus={i === 0}
              onClick={() => onPick(piece)}
            >
              <PieceGlyph type={piece} color={color} />
            </button>
          ))}
        </div>
        <button type="button" className="promo-picker__cancel" onClick={onCancel}>
          Never mind
        </button>
      </div>
    </div>
  );
}
