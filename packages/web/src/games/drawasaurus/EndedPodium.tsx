import type { ScoreEntry } from '@parlour/games/drawasaurus/engine.js';
import { Coaster } from '../../components/Coaster';
import { ENDED_SUBTITLE, podiumOrdinal } from './copy';

interface EndedPodiumProps {
  scores: readonly ScoreEntry[];
  you: string | null;
}

interface Slot {
  entry: ScoreEntry;
  place: number;
}

/** Final standings: a top-3 podium (tallest center) plus the full table below. */
export function EndedPodium({ scores, you }: EndedPodiumProps) {
  const podium: Slot[] = scores.slice(0, 3).map((entry, i) => ({ entry, place: i + 1 }));
  const visualOrder = [podium[1], podium[0], podium[2]].filter((s): s is Slot => s !== undefined);

  return (
    <div className="dz-ended view-enter" data-testid="draw-result">
      <h2 className="dz-ended__title">Final tally</h2>
      <p className="dz-ended__subtitle">{ENDED_SUBTITLE}</p>

      <div className="dz-podium">
        {visualOrder.map(({ entry, place }) => (
          <div key={entry.playerId} className={`dz-podium__slot dz-podium__slot--${place}`}>
            <span className="dz-podium__place">{podiumOrdinal(place)}</span>
            <Coaster name={entry.name} size={40} className="dz-podium__coaster" />
            <span className="dz-podium__name">
              {entry.name}
              {entry.playerId === you && <span className="dz-podium__you">you</span>}
            </span>
            <span className="dz-podium__score mono oldstyle">{entry.score}</span>
          </div>
        ))}
      </div>

      <table className="dz-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Player</th>
            <th>Score</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((s, i) => (
            <tr key={s.playerId} className={s.playerId === you ? 'dz-table__row--you' : ''}>
              <td className="oldstyle">{podiumOrdinal(i + 1)}</td>
              <td className="dz-table__player">
                <Coaster name={s.name} size={20} className="dz-table__coaster" />
                {s.name}
                {s.playerId === you && <span className="dz-table__you">you</span>}
              </td>
              <td className="mono oldstyle">{s.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
