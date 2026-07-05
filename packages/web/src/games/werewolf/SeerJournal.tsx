import type { SeerFinding } from '@parlour/games/werewolf/types.js';
import { Panel } from '../../components/Panel';
import type { RosterEntry } from './logic';
import './SeerJournal.css';

interface SeerJournalProps {
  findings: SeerFinding[];
  roster: RosterEntry[];
}

/** The seer's private, ever-growing record of who they've looked at. Visible
 * only to the seer themself — persists across phases so they can reference
 * it while accusing people during the day. */
export function SeerJournal({ findings, roster }: SeerJournalProps) {
  const nameFor = (id: string): string => roster.find((r) => r.id === id)?.name ?? id;
  const newest = findings.length > 0 ? findings[findings.length - 1] : undefined;

  return (
    <Panel heading="Your findings" className="seer-journal">
      {findings.length === 0 ? (
        <p className="seer-journal__empty">No visions yet. Look into someone tonight.</p>
      ) : (
        <ul className="seer-journal__list">
          {[...findings].reverse().map((f) => (
            <li
              key={`${f.round}-${f.target}`}
              className={`seer-journal__entry ${f.isWolf ? 'seer-journal__entry--wolf' : ''} ${
                f === newest ? 'seer-journal__entry--new' : ''
              }`}
            >
              <span className="seer-journal__round oldstyle">R{f.round}</span>
              <span className="seer-journal__text">
                <strong>{nameFor(f.target)}</strong> is {f.isWolf ? '' : 'not '}a werewolf.
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
