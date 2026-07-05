import { useEffect, useRef } from 'react';

interface HistoryPanelProps {
  /** SAN moves played so far, in order. */
  history: readonly string[];
}

interface MovePair {
  num: number;
  white: string;
  whiteIdx: number;
  black: string | null;
  blackIdx: number;
}

function pairUp(history: readonly string[]): MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < history.length; i += 2) {
    pairs.push({
      num: i / 2 + 1,
      white: history[i]!,
      whiteIdx: i,
      black: history[i + 1] ?? null,
      blackIdx: i + 1,
    });
  }
  return pairs;
}

/** Scrollable SAN move list, paired by move number, newest move always visible. */
export function HistoryPanel({ history }: HistoryPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the transcript pinned to the newest move (a real DOM side effect, not
  // derived render state — same pattern as the shell's Chat log).
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [history.length]);

  const pairs = pairUp(history);
  const lastIdx = history.length - 1;

  return (
    <div className="history" data-testid="chess-history" ref={scrollRef}>
      {pairs.length === 0 ? (
        <p className="history__empty">Not a move played yet.</p>
      ) : (
        <ol className="history__list">
          {pairs.map((pair) => (
            <li className="history__row" key={pair.num}>
              <span className="history__num oldstyle">{pair.num}.</span>
              <span className={`history__move ${pair.whiteIdx === lastIdx ? 'history__move--last' : ''}`}>
                {pair.white}
              </span>
              <span className={`history__move ${pair.blackIdx === lastIdx ? 'history__move--last' : ''}`}>
                {pair.black ?? ''}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
