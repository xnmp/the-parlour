import type { PublicPlayer } from '@parlour/games/secret-hitler/engine.js';
import { nameOf } from './helpers';

interface ElectionPanelProps {
  canAct: boolean;
  myVote: boolean | null;
  candidate: string;
  nominee: string | null;
  players: PublicPlayer[];
  onVote: (ja: boolean) => void;
}

/** Ja/Nein — cast in secret. The booth (who's voted) and the simultaneous
 * flip once everyone has live in BallotBoard, rendered alongside this. */
export function ElectionPanel({ canAct, myVote, candidate, nominee, players, onVote }: ElectionPanelProps) {
  const presName = nameOf(players, candidate);
  const chanName = nominee ? nameOf(players, nominee) : '';

  return (
    <div className="sh-panel sh-panel--election">
      <p className="sh-panel__prompt">
        President {presName} nominates {chanName} for Chancellor. Ja to elect them; Nein to reject.
      </p>
      {canAct ? (
        <div className="sh-vote-row">
          <button type="button" className="sh-vote sh-vote--ja" data-testid="sh-vote-ja" onClick={() => onVote(true)}>
            <span className="sh-vote__glyph" aria-hidden="true">
              ✓
            </span>
            Ja
          </button>
          <button type="button" className="sh-vote sh-vote--nein" data-testid="sh-vote-nein" onClick={() => onVote(false)}>
            <span className="sh-vote__glyph" aria-hidden="true">
              ✗
            </span>
            Nein
          </button>
        </div>
      ) : (
        <p className="sh-panel__waiting">
          {myVote === null ? 'Awaiting your ballot elsewhere.' : `You voted ${myVote ? 'Ja' : 'Nein'}. Awaiting the count…`}
        </p>
      )}
    </div>
  );
}
