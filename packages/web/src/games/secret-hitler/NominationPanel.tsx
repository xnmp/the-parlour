import type { Action, PublicPlayer } from '@parlour/games/secret-hitler/engine.js';
import { eligibleNominees, nameOf } from './helpers';

interface NominationPanelProps {
  canAct: boolean;
  players: PublicPlayer[];
  candidate: string;
  termLimited: string[];
  send: (action: Action) => void;
}

/** The presidential candidate names a Chancellor from the eligible field —
 * everyone alive, save themselves and anyone still term-limited. */
export function NominationPanel({ canAct, players, candidate, termLimited, send }: NominationPanelProps) {
  const eligible = eligibleNominees(players, candidate, termLimited);
  const candidateName = nameOf(players, candidate);

  return (
    <div className={`sh-panel sh-panel--nomination ${canAct ? '' : 'sh-panel--watch'}`}>
      <p className="sh-panel__prompt">
        {canAct
          ? 'Choose your Chancellor.'
          : `${candidateName} is choosing a Chancellor.`}
      </p>
      <div className="sh-targets">
        {eligible.map((p) => (
          <button
            key={p.id}
            type="button"
            className="sh-target"
            disabled={!canAct}
            data-testid={`sh-nominate-${p.id}`}
            onClick={() => send({ type: 'nominate', target: p.id })}
          >
            {p.name}
          </button>
        ))}
        {eligible.length === 0 && <p className="sh-panel__empty">No eligible players remain.</p>}
      </div>
    </div>
  );
}
