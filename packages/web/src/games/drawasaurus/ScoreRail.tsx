import { useEffect, useState } from 'react';
import type { ScoreEntry } from '@parlour/games/drawasaurus/engine.js';
import { Coaster } from '../../components/Coaster';

interface ScoreRailProps {
  scores: readonly ScoreEntry[];
  you: string | null;
  onEvent: (cb: (e: { type: string; [k: string]: unknown }) => void) => () => void;
}

interface Flash {
  id: number;
  playerId: string;
  points: number;
}

let flashSeq = 0;

/**
 * The live, sorted scoreboard. Each `guessed` game event lands a transient
 * "+N" flash pill next to the guesser's row; the pill removes itself via
 * its own `onAnimationEnd` rather than a timer.
 */
export function ScoreRail({ scores, you, onEvent }: ScoreRailProps) {
  const [flashes, setFlashes] = useState<Flash[]>([]);

  useEffect(
    () =>
      onEvent((e) => {
        if (e.type !== 'guessed') return;
        const playerId = typeof e.player === 'string' ? e.player : null;
        const points = typeof e.points === 'number' ? e.points : null;
        if (playerId === null || points === null) return;
        flashSeq += 1;
        setFlashes((fs) => [...fs, { id: flashSeq, playerId, points }]);
      }),
    [onEvent],
  );

  return (
    <div className="dz-scores" data-testid="draw-scores">
      <div className="dz-scores__title">Scoreboard</div>
      <ol className="dz-scores__list">
        {scores.map((s) => {
          const isYou = s.playerId === you;
          const rowFlashes = flashes.filter((f) => f.playerId === s.playerId);
          return (
            <li key={s.playerId} className={`dz-scores__row ${isYou ? 'dz-scores__row--you' : ''}`}>
              <Coaster name={s.name} size={22} className="dz-scores__coaster" />
              <span className="dz-scores__name">
                {s.name}
                {isYou && <span className="dz-scores__you">you</span>}
              </span>
              <span className="dz-scores__value mono oldstyle">{s.score}</span>
              {rowFlashes.map((f) => (
                <span
                  key={f.id}
                  className={`dz-scores__flash ${f.points < 0 ? 'dz-scores__flash--neg' : ''}`}
                  onAnimationEnd={() => setFlashes((fs) => fs.filter((x) => x.id !== f.id))}
                >
                  {f.points >= 0 ? `+${f.points}` : f.points}
                </span>
              ))}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
