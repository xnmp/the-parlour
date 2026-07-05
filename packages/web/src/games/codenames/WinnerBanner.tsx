import type { Team } from '@parlour/games/codenames/types.js';
import { otherTeamOf, TEAM_LABEL } from './lib';
import './WinnerBanner.css';

interface WinnerBannerProps {
  winner: Team;
  /** Unrevealed-card counts, so the banner can tell its own ending apart —
   *  the View has no narration text (that only reaches clients via chat). */
  score: { red: number; blue: number };
  you: string | null;
  yourTeam: Team | null;
}

export function WinnerBanner({ winner, score, you, yourTeam }: WinnerBannerProps) {
  const seated = you !== null;
  const won = seated && yourTeam === winner;
  const lost = seated && yourTeam !== null && yourTeam !== winner;

  const heading = won
    ? 'Victory is yours.'
    : lost
      ? 'The hand goes the other way.'
      : 'The hand is played.';

  // A team can only win outright by clearing its own board, or by the other
  // team touching the assassin. If the winner still has cards unrevealed,
  // the game couldn't have ended any other way (see codenames.md).
  const winnerRemaining = winner === 'red' ? score.red : score.blue;
  const summary =
    winnerRemaining > 0
      ? `${TEAM_LABEL[otherTeamOf(winner)]} touched the assassin — ${TEAM_LABEL[winner]} takes the hand.`
      : `${TEAM_LABEL[winner]} team finds their last agent.`;

  return (
    <div className={`cn-winner cn-winner--${winner}`} data-testid="codenames-winner" role="status">
      <div className="cn-winner__crest" aria-hidden="true">
        {winner === 'red' ? '♦' : '♣'}
      </div>
      <h2 className="cn-winner__heading">{heading}</h2>
      <p className="cn-winner__summary">{summary}</p>
      <p className="cn-winner__note">Tallying the final score…</p>
    </div>
  );
}
