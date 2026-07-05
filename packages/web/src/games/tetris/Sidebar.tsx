import type { SelfField, Standing } from '@parlour/games/tetris/engine.js';
import { formatClock } from './hooks';

interface Props {
  readonly standings: readonly Standing[];
  readonly speedLevel: number;
  readonly elapsedMs: number;
  readonly self: SelfField | null;
  readonly you: string | null;
  readonly ended: boolean;
}

/**
 * The rail: a stat block (speed / clock / your lines & KOs) over a live
 * standings ladder. Placement is authoritative from the view — alive players
 * ranked by lines, out players in reverse-elimination order.
 */
export function Sidebar({ standings, speedLevel, elapsedMs, self, you, ended }: Props) {
  const aliveCount = standings.filter((s) => s.alive).length;
  return (
    <aside className="tetris-rail">
      <div className="tetris-stats">
        <div className="tetris-stat">
          <span className="tetris-stat__k">Speed</span>
          <span className="tetris-stat__v mono">Lv {speedLevel}</span>
        </div>
        <div className="tetris-stat">
          <span className="tetris-stat__k">Time</span>
          <span className="tetris-stat__v mono">{formatClock(elapsedMs)}</span>
        </div>
        {self && (
          <>
            <div className="tetris-stat">
              <span className="tetris-stat__k">Lines</span>
              <span className="tetris-stat__v mono">{self.lines}</span>
            </div>
            <div className="tetris-stat">
              <span className="tetris-stat__k">KOs</span>
              <span className="tetris-stat__v mono">{self.kos}</span>
            </div>
          </>
        )}
      </div>

      <div className="tetris-standings">
        <div className="tetris-standings__title">
          <span>Standings</span>
          <span className="tetris-standings__alive mono">{aliveCount} in</span>
        </div>
        <ol className="tetris-standings__list" data-testid="tetris-standings">
          {standings.map((s) => {
            const isYou = s.id === you;
            const champ = ended && s.place === 1;
            return (
              <li
                key={s.id}
                className={[
                  'tetris-rank',
                  isYou ? 'tetris-rank--you' : '',
                  s.alive ? '' : 'tetris-rank--out',
                  champ ? 'tetris-rank--champ' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className="tetris-rank__place oldstyle">{s.place}</span>
                <span className="tetris-rank__name">
                  {s.name}
                  {isYou && <span className="tetris-rank__tag"> you</span>}
                </span>
                <span className="tetris-rank__state">
                  {champ ? '♛' : s.alive ? <span className="tetris-rank__live" /> : 'out'}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </aside>
  );
}
