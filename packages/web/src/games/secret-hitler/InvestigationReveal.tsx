import type { Party } from '@parlour/games/secret-hitler/engine.js';
import { Button } from '../../components/Button';

interface InvestigationRevealProps {
  targetName: string;
  party: Party;
  onAck: () => void;
}

/** The president's private dossier on one player, shown the instant an
 * Investigate power resolves. Blocks the board until acknowledged — this is
 * secret knowledge; it deserves a beat before play continues. */
export function InvestigationReveal({ targetName, party, onAck }: InvestigationRevealProps) {
  return (
    <div className="sh-panel sh-panel--dossier">
      <h4 className="sh-dossier__title">Confidential</h4>
      <p className="sh-dossier__line">
        Your investigation of <strong>{targetName}</strong> reveals their party membership:
      </p>
      <div className={`sh-dossier__party sh-dossier__party--${party}`}>
        {party === 'liberal' ? 'Liberal' : 'Fascist'}
      </div>
      <p className="sh-dossier__caveat">
        (Their true role stays hidden — this is party only, and Hitler always reads Fascist.)
      </p>
      <Button variant="brass" data-testid="sh-power-ack" onClick={onAck}>
        Close the file
      </Button>
    </div>
  );
}
