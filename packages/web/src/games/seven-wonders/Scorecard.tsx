/**
 * The end-game parchment scorecard. Rows are players ranked by final total;
 * columns are the seven scoring categories plus the total. Categories light up
 * and count up one after another (left to right, staggered), the total landing
 * last — then the winner is crowned. Reduced motion snaps everything final.
 */

import { useEffect, useRef } from 'react';
import type { PublicPlayer, ScoreBreakdown } from '@parlour/games/seven-wonders/engine.js';
import { Coaster } from '../../components/Coaster';
import { playSound } from '../../lib/sound';
import { countUpValue, useElapsed } from './hooks';
import { categoriesRevealedBetween, SCORE_CATEGORIES, rankedScores } from './logic';
import { CrownIcon } from './icons';

interface ScorecardProps {
  scores: readonly ScoreBreakdown[];
  winners: readonly string[];
  summary: string;
  players: readonly PublicPlayer[];
  you: string | null;
}

const STEP_MS = 420;
const COUNT_MS = 650;

export function Scorecard({ scores, winners, summary, players, you }: ScorecardProps) {
  const ranked = rankedScores(scores);
  const nameById = new Map(players.map((p) => [p.id, p.name] as const));
  const totalCol = SCORE_CATEGORIES.length;
  const fullMs = (totalCol + 1) * STEP_MS + COUNT_MS;
  const elapsed = useElapsed(fullMs);
  const winnerSet = new Set(winners);

  // A soft tap as each category *starts* counting up (not per number tick).
  // Pure diff — see logic.categoriesRevealedBetween — silent on the initial
  // render and whenever the clock hasn't crossed a new category's threshold.
  const prevElapsedRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    const started = categoriesRevealedBetween(prevElapsedRef.current, elapsed, SCORE_CATEGORIES.length, STEP_MS);
    started.forEach(() => playSound('tap'));
    prevElapsedRef.current = elapsed;
  }, [elapsed]);

  const cell = (target: number, col: number): number => countUpValue(target, elapsed - col * STEP_MS, COUNT_MS);
  const revealed = (col: number): boolean => elapsed >= col * STEP_MS;

  return (
    <div className="sw-scorecard" data-testid="sw-scorecard">
      <div className="sw-score__banner">
        <CrownIcon size={30} className="sw-score__crown" />
        <h2 className="sw-score__winner" data-testid="sw-winner">
          {summary}
        </h2>
      </div>

      <div className="sw-score__scroll">
        <table className="sw-score__table">
          <thead>
            <tr>
              <th className="sw-score__pcol" scope="col">
                Civilization
              </th>
              {SCORE_CATEGORIES.map((c, i) => (
                <th key={c.key} scope="col" className={revealed(i) ? 'is-lit' : ''}>
                  {c.label}
                </th>
              ))}
              <th scope="col" className={`sw-score__totalcol ${revealed(totalCol) ? 'is-lit' : ''}`}>
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((s, rank) => {
              const isWinner = winnerSet.has(s.player);
              const isYou = s.player === you;
              return (
                <tr key={s.player} className={`${isWinner ? 'is-winner' : ''} ${isYou ? 'is-you' : ''}`}>
                  <th scope="row" className="sw-score__pcol">
                    <span className="sw-score__rank oldstyle">{rank + 1}</span>
                    <Coaster name={nameById.get(s.player) ?? '?'} size={22} />
                    <span className="sw-score__pname">{nameById.get(s.player) ?? s.player}</span>
                    {isWinner && <CrownIcon size={16} className="sw-score__rowcrown" />}
                    {isYou && <span className="sw-tag sw-tag--you">you</span>}
                  </th>
                  {SCORE_CATEGORIES.map((c, i) => (
                    <td key={c.key} className={`oldstyle ${revealed(i) ? 'is-lit' : 'is-dim'}`}>
                      {cell(s[c.key], i)}
                    </td>
                  ))}
                  <td className={`sw-score__total oldstyle ${revealed(totalCol) ? 'is-lit' : 'is-dim'}`}>
                    {cell(s.total, totalCol)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="sw-score__foot">
        Scored in the old order — conflict, coin, wonder, civic, commerce, guilds, and science.
      </p>
    </div>
  );
}
