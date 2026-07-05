/**
 * The table furniture: the status strip (age numeral, six turn dots, phase
 * prompt) and the central hub medallion whose ring sweeps once each turn to
 * echo the hands passing around the table.
 */

import type { View } from '@parlour/games/seven-wonders/engine.js';
import { roman } from './logic';
import { PassArrow } from './icons';

type PassDirection = View['passDirection'];

interface StatusBarProps {
  age: number;
  turn: number;
  prompt: string;
}

const TURNS = [1, 2, 3, 4, 5, 6] as const;

export function StatusBar({ age, turn, prompt }: StatusBarProps) {
  return (
    <div className="sw-status">
      <div className="sw-status__age" data-testid="sw-age">
        <span className="sw-status__agelabel">Age</span>
        <span className="sw-status__roman">{roman(age)}</span>
      </div>
      <div className="sw-status__turn" data-testid="sw-turn" aria-label={`Turn ${turn} of 6`}>
        {TURNS.map((t) => (
          <span
            key={t}
            className={`sw-dot ${t < turn ? 'sw-dot--done' : ''} ${t === turn ? 'sw-dot--now' : ''}`}
            aria-hidden="true"
          />
        ))}
        <span className="sw-status__turnnum oldstyle">
          {turn}
          <span className="sw-status__turntot">/6</span>
        </span>
      </div>
      <p className="sw-status__phase" data-testid="sw-phase" aria-live="polite">
        {prompt}
      </p>
    </div>
  );
}

interface TableHubProps {
  passDirection: PassDirection;
  age: number;
  turn: number;
  discardCount: number;
  waitingCount: number;
  seats: number;
}

/**
 * The dealer medallion at the centre of the felt. Its outer ring replays a
 * one-turn sweep animation (keyed on age+turn) in the current pass direction;
 * the arrow points the way the hands travel.
 */
export function TableHub({ passDirection, age, turn, discardCount, waitingCount, seats }: TableHubProps) {
  return (
    <div className="sw-hub" data-dir={passDirection}>
      <div key={`${age}-${turn}`} className="sw-hub__sweep" aria-hidden="true" />
      <div className="sw-hub__disc">
        <div className="sw-hub__pass">
          <PassArrow size={26} className="sw-hub__arrow" />
          <span className="sw-hub__passlabel">pass {passDirection}</span>
        </div>
        <div className="sw-hub__piles">
          <span className="sw-pile" title="Cards in the shared discard pile">
            <span className="sw-pile__stack" aria-hidden="true" />
            <span className="sw-pile__n oldstyle">{discardCount}</span>
            <span className="sw-pile__lbl">discard</span>
          </span>
          <span className="sw-pile" title="Players still to commit this turn">
            <span className="sw-pile__stack sw-pile__stack--wait" aria-hidden="true" />
            <span className="sw-pile__n oldstyle">
              {waitingCount}
              <span className="sw-pile__of">/{seats}</span>
            </span>
            <span className="sw-pile__lbl">deciding</span>
          </span>
        </div>
      </div>
    </div>
  );
}
