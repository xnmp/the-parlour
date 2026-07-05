import { VISIBLE_ROWS } from './render';

interface Props {
  /** Rows of garbage queued to land on the next lock. */
  readonly incoming: number;
}

/**
 * The incoming-garbage gauge that hugs the board's edge. Fills bottom-up, one
 * segment per queued row, and throbs while loaded — red-alert when a tetris'
 * worth (4+) is inbound. Under reduced motion the throb is stilled by CSS.
 */
export function GarbageMeter({ incoming }: Props) {
  const filled = Math.min(incoming, VISIBLE_ROWS);
  const loaded = filled > 0;
  const heavy = filled >= 4;
  return (
    <div
      className={`tetris-meter${loaded ? ' tetris-meter--on' : ''}${heavy ? ' tetris-meter--heavy' : ''}`}
      data-testid="tetris-garbage-meter"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={VISIBLE_ROWS}
      aria-valuenow={filled}
      aria-label={`Incoming garbage: ${filled} ${filled === 1 ? 'row' : 'rows'}`}
    >
      {Array.from({ length: VISIBLE_ROWS }, (_, i) => (
        <span
          key={i}
          className={`tetris-meter__seg${i < filled ? ' tetris-meter__seg--fill' : ''}`}
          aria-hidden="true"
        />
      ))}
      {loaded && (
        <span className="tetris-meter__count mono" aria-hidden="true">
          {filled}
        </span>
      )}
    </div>
  );
}
