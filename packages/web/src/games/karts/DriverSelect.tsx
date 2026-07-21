import { DRIVERS } from '@parlour/games/karts/drivers.js';

/** Grid-walk driver pick, open while the start lights count down. */
export function DriverSelect({
  picked,
  onPick,
}: {
  picked: number;
  onPick: (driver: number) => void;
}) {
  return (
    <div className="karts__drivers" data-testid="karts-driver-select" role="listbox" aria-label="Pick your driver">
      {DRIVERS.map((d, i) => (
        <button
          key={d.name}
          type="button"
          role="option"
          aria-selected={picked === i}
          data-testid={`karts-driver-${i}`}
          className={`karts__driver${picked === i ? ' karts__driver--picked' : ''}`}
          onClick={() => onPick(i)}
        >
          <span className="karts__driver-name">{d.name}</span>
          <span className={`karts__driver-class karts__driver-class--${d.cls}`}>{d.cls}</span>
          <span className="karts__driver-stats" aria-hidden="true">
            {(
              [
                ['spd', d.top],
                ['acc', d.accel],
                ['trn', d.turn],
              ] as const
            ).map(([label, v]) => (
              <span key={label} className="karts__driver-stat">
                <i>{label}</i>
                <b style={{ width: `${Math.round(((v - 0.82) / 0.36) * 100)}%` }} />
              </span>
            ))}
          </span>
          <span className="karts__driver-blurb">{d.blurb}</span>
        </button>
      ))}
    </div>
  );
}
