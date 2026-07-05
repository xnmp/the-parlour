import type { ReactNode } from 'react';
import type { Role } from '@parlour/games/werewolf/types.js';
import { Coaster } from '../../components/Coaster';
import type { DeathCause, RosterEntry } from './logic';
import { ROLE_COPY, RoleGlyph } from './roleCopy';
import './PlayerToken.css';

const EPITAPHS: Record<DeathCause, string> = {
  wolves: 'Torn apart in the night.',
  lynched: 'Hanged by the village.',
  unknown: 'Gone from the village.',
};

interface PlayerTokenProps {
  entry: RosterEntry;
  isYou: boolean;
  /** Fellow wolf, from the wolf viewer's own perspective. */
  isFellowWolf: boolean;
  /** A dead viewer's private knowledge of a still-living player's role —
   * "the dead are bored, let them gossip". */
  secretRole?: Role;
  epitaph?: DeathCause;
  /** Action slot: a night-target or vote button, injected by the panel that
   * knows whose turn/phase this is. Only ever shown for the living. */
  extra?: ReactNode;
}

export function PlayerToken({ entry, isYou, isFellowWolf, secretRole, epitaph, extra }: PlayerTokenProps) {
  const testId = `werewolf-player-${entry.id}`;

  if (!entry.alive) {
    return (
      <div className="ptoken ptoken--dead" data-testid={testId}>
        <div className="tombstone">
          <span className="tombstone__mark" aria-hidden="true">
            ✝
          </span>
          <span className="tombstone__name">{entry.name}</span>
          {entry.role && (
            <span className="tombstone__role">
              <RoleGlyph role={entry.role} size={14} />
              {ROLE_COPY[entry.role].label}
            </span>
          )}
          <span className="tombstone__epitaph">{EPITAPHS[epitaph ?? 'unknown']}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`ptoken ${isYou ? 'ptoken--you' : ''}`} data-testid={testId}>
      <div className="ptoken__avatar-wrap">
        <Coaster name={entry.name} size={46} className="ptoken__avatar" />
        {isYou && <span className="ptoken__you-ring" aria-hidden="true" />}
        {isFellowWolf && (
          <span className="ptoken__badge ptoken__badge--wolf" title={`${entry.name} — fellow wolf`}>
            <RoleGlyph role="wolf" size={12} />
          </span>
        )}
        {secretRole && (
          <span
            className="ptoken__badge ptoken__badge--secret"
            title={`You know: secretly ${ROLE_COPY[secretRole].label}`}
          >
            <RoleGlyph role={secretRole} size={11} />
          </span>
        )}
      </div>
      <span className="ptoken__name">
        {entry.name}
        {isYou ? ' (you)' : ''}
      </span>
      {extra && <div className="ptoken__extra">{extra}</div>}
    </div>
  );
}
