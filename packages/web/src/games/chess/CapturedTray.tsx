import { PieceGlyph } from './pieces';
import type { PieceColor, PieceType } from './moves';

const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const DISPLAY_ORDER: readonly PieceType[] = ['q', 'r', 'b', 'n', 'p'];

/** Total point value of a captured-pieces list — used for the material-lead badge. */
export function materialValue(pieces: readonly PieceType[]): number {
  return pieces.reduce((sum, p) => sum + VALUE[p], 0);
}

interface CapturedTrayProps {
  /** Piece types this side has taken from the opponent, in capture order. */
  captured: readonly PieceType[];
  /** The opponent's color — captured pieces are drawn in the color they were lost as. */
  opponentColor: PieceColor;
  /** This side's net material lead; only shown when positive. */
  materialLead: number;
}

/** A player's row of captured enemy pieces, oldest first, plus a material-lead badge. */
export function CapturedTray({ captured, opponentColor, materialLead }: CapturedTrayProps) {
  const sorted = [...captured].sort(
    (a, b) => DISPLAY_ORDER.indexOf(a) - DISPLAY_ORDER.indexOf(b),
  );
  return (
    <div className="tray">
      {sorted.map((type, i) => (
        <span className="tray__piece" key={i}>
          <PieceGlyph type={type} color={opponentColor} />
        </span>
      ))}
      {materialLead > 0 && <span className="tray__lead oldstyle">+{materialLead}</span>}
    </div>
  );
}
