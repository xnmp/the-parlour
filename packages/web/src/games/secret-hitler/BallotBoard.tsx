import type { Ballot, Phase, PublicPlayer } from '@parlour/games/secret-hitler/engine.js';
import { nameOf } from './helpers';

/** The ballot booth (who's voted, not how) during a live election, and the
 * simultaneous ja/nein flip reveal once the most recent election concludes. */

interface BallotBoardProps {
  phase: Phase;
  players: PublicPlayer[];
  waitingOn: string[];
  lastBallots: Ballot[] | null;
  revealKey: number;
}

export function BallotBoard({ phase, players, waitingOn, lastBallots, revealKey }: BallotBoardProps) {
  const voters = players.filter((p) => p.alive);
  const ja = lastBallots?.filter((b) => b.ja).length ?? 0;
  const nein = (lastBallots?.length ?? 0) - ja;

  return (
    <div className="sh-ballots">
      {phase === 'election' && (
        <div className="sh-booth">
          <h4 className="sh-booth__title">The Booth</h4>
          <div className="sh-booth__row">
            {voters.map((p) => {
              const cast = !waitingOn.includes(p.id);
              return (
                <div key={p.id} className={`sh-booth__slip ${cast ? 'sh-booth__slip--cast' : ''}`} title={p.name}>
                  <span className="sh-booth__name">{p.name}</span>
                  <span className="sh-booth__mark" aria-hidden="true">
                    {cast ? '✒' : '…'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {lastBallots && lastBallots.length > 0 && (
        <div className="sh-reveal" key={revealKey}>
          <div className="sh-reveal__head">
            <h4 className="sh-reveal__title">Last Returns</h4>
            <span className="sh-reveal__tally mono">
              Ja {ja} · Nein {nein}
            </span>
          </div>
          <div className="sh-reveal__row">
            {lastBallots.map((b, i) => (
              <div
                key={b.voter}
                className={`sh-flip ${b.ja ? 'sh-flip--ja' : 'sh-flip--nein'}`}
                style={{ animationDelay: `${i * 45}ms` }}
              >
                <div className="sh-flip__card">
                  <span className="sh-flip__glyph" aria-hidden="true">
                    {b.ja ? '✓' : '✗'}
                  </span>
                  <span className="sh-flip__word">{b.ja ? 'Ja' : 'Nein'}</span>
                </div>
                <span className="sh-flip__name">{nameOf(players, b.voter)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
