interface Row {
  readonly keys: readonly string[];
  readonly label: string;
}

const ROWS: readonly Row[] = [
  { keys: ['←', '→'], label: 'Move' },
  { keys: ['↓'], label: 'Soft drop' },
  { keys: ['Space'], label: 'Hard drop' },
  { keys: ['↑', 'X'], label: 'Rotate ⟳' },
  { keys: ['Z', 'Ctrl'], label: 'Rotate ⟲' },
  { keys: ['C', 'Shift'], label: 'Hold' },
];

/** Compact, always-visible key map so a first-timer can just start playing. */
export function KeysLegend() {
  return (
    <dl className="tetris-keys" aria-label="Keyboard controls">
      {ROWS.map((r) => (
        <div className="tetris-keys__row" key={r.label}>
          <dt className="tetris-keys__combo">
            {r.keys.map((k, i) => (
              <span key={k}>
                <kbd className="tetris-kbd">{k}</kbd>
                {i < r.keys.length - 1 && <span className="tetris-keys__or">/</span>}
              </span>
            ))}
          </dt>
          <dd className="tetris-keys__label">{r.label}</dd>
        </div>
      ))}
    </dl>
  );
}
