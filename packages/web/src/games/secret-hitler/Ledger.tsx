interface LedgerProps {
  log: { text: string }[];
  limit?: number;
}

/** The night's narration — a compact, ever-scrolling record of nominations,
 * elections and enactments. Distinct from table talk (that's the shell's
 * chat panel); this is what the game itself has to say. */
export function Ledger({ log, limit = 8 }: LedgerProps) {
  const recent = log.slice(-limit);
  return (
    <div className="sh-ledger">
      <h3 className="sh-ledger__title">The Record</h3>
      {recent.length === 0 ? (
        <p className="sh-ledger__empty">The record is silent, for now.</p>
      ) : (
        <ul className="sh-ledger__list">
          {recent.map((entry, i) => (
            <li key={log.length - recent.length + i} className="sh-ledger__line">
              {entry.text.replace(/^⁂\s*/, '')}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
