import { useEffect, useRef } from 'react';
import type { LogEntry } from '@parlour/games/werewolf/types.js';
import { Panel } from '../../components/Panel';
import './Chronicle.css';

interface ChronicleProps {
  log: LogEntry[];
}

/** The narration log, styled as a chronicle — the game's own telling of the
 * story so far. Pinned to the newest line as it grows. */
export function Chronicle({ log }: ChronicleProps) {
  const scrollRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);

  return (
    <Panel heading="Chronicle" className="chronicle" data-testid="werewolf-log">
      {log.length === 0 ? (
        <p className="chronicle__empty">The tale has not yet begun.</p>
      ) : (
        <ol className="chronicle__list" ref={scrollRef}>
          {log.map((entry, i) => (
            <li key={i} className="chronicle__entry">
              <span className="chronicle__round oldstyle">R{entry.round}</span>
              <span className="chronicle__text">{entry.text}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
