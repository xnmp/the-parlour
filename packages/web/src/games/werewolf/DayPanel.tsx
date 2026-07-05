import type { ReactNode } from 'react';
import type { PlayerId } from '@parlour/shared';
import type { Action, LogEntry, Role } from '@parlour/games/werewolf/types.js';
import { tallyVotes, type RosterEntry } from './logic';
import { Village } from './Village';
import './DayPanel.css';

interface DayPanelProps {
  roster: RosterEntry[];
  youId: string | null;
  /** True only for a living, seated player — dead/spectators watch only. */
  canVote: boolean;
  /** view.votes[youId]: undefined = hasn't voted, null = abstained, id = target. */
  myVote: PlayerId | null | undefined;
  votes: Record<PlayerId, PlayerId | null>;
  fellowWolves?: PlayerId[];
  secretRoles?: Partial<Record<PlayerId, Role>>;
  log: LogEntry[];
  send: (action: Action) => void;
}

/**
 * Day-phase voting: a live tally bar + vote button on every living player's
 * token, plus a standalone abstain button. Bars animate their width as
 * `votes` updates (CSS transition — see DayPanel.css).
 */
export function DayPanel({
  roster,
  youId,
  canVote,
  myVote,
  votes,
  fellowWolves,
  secretRoles,
  log,
  send,
}: DayPanelProps) {
  const { tallies, abstain, maxCount, totalVoters } = tallyVotes(votes);
  const countFor = (id: PlayerId): number => tallies.find((t) => t.target === id)?.count ?? 0;
  const aliveCount = roster.filter((r) => r.alive).length;

  const renderExtra = (entry: RosterEntry): ReactNode => {
    const count = countFor(entry.id);
    const pct = maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;
    const mine = myVote === entry.id;
    return (
      <div className="day-panel__extra">
        <div className="day-panel__bar-track" aria-hidden="true">
          <div className="day-panel__bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="day-panel__count mono">{count}</span>
        {canVote && (
          <button
            type="button"
            className={`day-panel__vote-btn ${mine ? 'day-panel__vote-btn--mine' : ''}`}
            data-testid={`werewolf-vote-${entry.id}`}
            aria-pressed={mine}
            onClick={() => send({ type: 'vote', target: entry.id })}
          >
            {mine ? 'Voted' : 'Vote'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="day-panel">
      <p className="day-panel__prompt">
        {canVote
          ? 'Cast your vote. Change your mind as often as you like before the sun sets.'
          : 'The village votes. You can only watch.'}
      </p>
      <Village
        roster={roster}
        youId={youId}
        fellowWolves={fellowWolves}
        secretRoles={secretRoles}
        log={log}
        renderExtra={renderExtra}
      />
      <div className="day-panel__abstain-row">
        <span className="day-panel__tally-summary mono">
          {totalVoters}/{aliveCount} voted · {abstain} abstaining
        </span>
        {canVote && (
          <button
            type="button"
            className={`day-panel__abstain-btn ${myVote === null ? 'day-panel__abstain-btn--mine' : ''}`}
            data-testid="werewolf-abstain"
            aria-pressed={myVote === null}
            onClick={() => send({ type: 'vote', target: null })}
          >
            Abstain
          </button>
        )}
      </div>
    </div>
  );
}
