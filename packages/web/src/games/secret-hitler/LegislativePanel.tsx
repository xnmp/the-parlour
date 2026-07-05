import type { Action, Phase, Policy, PublicPlayer } from '@parlour/games/secret-hitler/engine.js';
import { Button } from '../../components/Button';
import { nameOf } from './helpers';
import { PolicyCard } from './PolicyCard';

/** President's 3-card discard, Chancellor's 2-card enact, and the veto
 * propose/response exchange once the fascist track reaches five. */

interface LegislativePanelProps {
  phase: Phase;
  canAct: boolean;
  yourHand: Policy[] | null;
  government: { president: string; chancellor: string } | null;
  players: PublicPlayer[];
  vetoAvailable: boolean;
  vetoRefusedThisRound: boolean;
  send: (action: Action) => void;
}

export function LegislativePanel({
  phase,
  canAct,
  yourHand,
  government,
  players,
  vetoAvailable,
  vetoRefusedThisRound,
  send,
}: LegislativePanelProps) {
  const presName = government ? nameOf(players, government.president) : '';
  const chanName = government ? nameOf(players, government.chancellor) : '';

  if (phase === 'legislative-president') {
    if (canAct && yourHand) {
      return (
        <div className="sh-panel sh-panel--legislative">
          <p className="sh-panel__prompt">
            Three policies, drawn from the top of the deck. Choose one to discard — the other two go to your
            Chancellor.
          </p>
          <div className="sh-hand">
            {yourHand.map((policy, i) => (
              <PolicyCard
                key={i}
                policy={policy}
                size="lg"
                interactive
                testId={`sh-policy-${i}`}
                onClick={() => send({ type: 'discardPolicy', index: i })}
              />
            ))}
          </div>
        </div>
      );
    }
    return (
      <div className="sh-panel sh-panel--legislative sh-panel--watch">
        <div className="sh-hand sh-hand--back">
          {[0, 1, 2].map((i) => (
            <PolicyCard key={i} policy="back" size="lg" />
          ))}
        </div>
        <p className="sh-panel__prompt">President {presName} is reviewing three policies in private.</p>
      </div>
    );
  }

  if (phase === 'legislative-chancellor') {
    if (canAct && yourHand) {
      return (
        <div className="sh-panel sh-panel--legislative">
          <p className="sh-panel__prompt">Two policies remain. Choose one to enact into law.</p>
          <div className="sh-hand">
            {yourHand.map((policy, i) => (
              <PolicyCard
                key={i}
                policy={policy}
                size="lg"
                interactive
                testId={`sh-policy-${i}`}
                onClick={() => send({ type: 'enactPolicy', index: i })}
              />
            ))}
          </div>
          {vetoAvailable && (
            <div className="sh-veto-offer">
              <p className="sh-veto-offer__text">
                Five Fascist policies are down — the cabinet may veto this agenda instead of enacting.
              </p>
              <Button
                variant="danger"
                data-testid="sh-veto"
                disabled={vetoRefusedThisRound}
                onClick={() => send({ type: 'proposeVeto' })}
              >
                Propose Veto
              </Button>
              {vetoRefusedThisRound && (
                <p className="sh-veto-offer__refused">The President already refused a veto this round.</p>
              )}
            </div>
          )}
        </div>
      );
    }
    return (
      <div className="sh-panel sh-panel--legislative sh-panel--watch">
        <div className="sh-hand sh-hand--back">
          {[0, 1].map((i) => (
            <PolicyCard key={i} policy="back" size="lg" />
          ))}
        </div>
        <p className="sh-panel__prompt">Chancellor {chanName} is deciding which policy to enact.</p>
      </div>
    );
  }

  // veto-pending
  if (canAct) {
    return (
      <div className="sh-panel sh-panel--veto">
        <p className="sh-panel__prompt">
          Chancellor {chanName} proposes vetoing this agenda. Agree, and both policies are discarded (the tracker
          advances one). Refuse, and the Chancellor must enact.
        </p>
        <div className="sh-veto-response">
          <Button variant="brass" data-testid="sh-veto-agree" onClick={() => send({ type: 'vetoResponse', agree: true })}>
            Agree to Veto
          </Button>
          <Button variant="quiet" data-testid="sh-veto-refuse" onClick={() => send({ type: 'vetoResponse', agree: false })}>
            Refuse
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="sh-panel sh-panel--veto sh-panel--watch">
      <p className="sh-panel__prompt">
        Chancellor {chanName} has proposed a veto. President {presName} is weighing it.
      </p>
    </div>
  );
}
