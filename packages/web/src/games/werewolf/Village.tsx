import type { CSSProperties, ReactNode } from 'react';
import type { PlayerId } from '@parlour/shared';
import type { LogEntry, Role } from '@parlour/games/werewolf/types.js';
import { deathCause, type RosterEntry } from './logic';
import { PlayerToken } from './PlayerToken';
import './Village.css';

interface VillageProps {
  roster: RosterEntry[];
  youId: string | null;
  /** Present only for a wolf viewer. */
  fellowWolves?: PlayerId[];
  /** Present only for a dead viewer — every role, including the living's. */
  secretRoles?: Partial<Record<PlayerId, Role>>;
  log: LogEntry[];
  /** Action slot per living player: a night-target button, a vote button +
   * tally, or nothing when the viewer can only watch. */
  renderExtra?: (entry: RosterEntry) => ReactNode;
}

/**
 * The village: every seated player arranged in a circle (a wrapped grid
 * under 768px so nothing overflows a narrow viewport). Alive players get an
 * avatar token; the dead get a tombstone with their revealed role.
 */
export function Village({ roster, youId, fellowWolves, secretRoles, log, renderExtra }: VillageProps) {
  const wolfSet = new Set(fellowWolves ?? []);
  const n = roster.length;

  return (
    <div className="village" role="list" aria-label="The village">
      {roster.map((entry, i) => (
        <div
          key={entry.id}
          className="village__slot"
          role="listitem"
          style={{ '--i': i, '--n': Math.max(n, 1) } as CSSProperties}
        >
          <PlayerToken
            entry={entry}
            isYou={entry.id === youId}
            isFellowWolf={wolfSet.has(entry.id)}
            secretRole={entry.alive ? secretRoles?.[entry.id] : undefined}
            epitaph={!entry.alive ? deathCause(log, entry.name) : undefined}
            extra={entry.alive ? renderExtra?.(entry) : undefined}
          />
        </div>
      ))}
    </div>
  );
}
