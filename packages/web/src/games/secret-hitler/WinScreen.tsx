import type { PublicPlayer, Role, Team } from '@parlour/games/secret-hitler/engine.js';
import { Coaster } from '../../components/Coaster';
import { ROLE_LABEL } from './helpers';

/** The full reveal: who won, why, and every identity at the table — the one
 * moment the fascists' faces finally come off. */

interface WinScreenProps {
  winner: Team;
  winReason: string;
  roles: { player: string; role: Role }[];
  players: PublicPlayer[];
  you: string | null;
}

export function WinScreen({ winner, winReason, roles, players, you }: WinScreenProps) {
  const roleOf = (id: string) => roles.find((r) => r.player === id)?.role ?? null;
  const liberals = players.filter((p) => roleOf(p.id) === 'liberal');
  const fascists = players.filter((p) => roleOf(p.id) === 'fascist' || roleOf(p.id) === 'hitler');

  return (
    <div className={`sh-win sh-win--${winner}`}>
      <h2 className="sh-win__banner" data-testid="sh-winner">
        {winner === 'liberal' ? 'The Liberals Win' : 'The Fascists Win'}
      </h2>
      <p className="sh-win__reason">{winReason}</p>

      <div className="sh-win__reveal">
        <div className="sh-win__team">
          <h3 className="sh-win__team-title sh-win__team-title--liberal">Liberals</h3>
          <ul className="sh-win__list">
            {liberals.map((p) => (
              <li key={p.id} className={`sh-win__row ${p.id === you ? 'sh-win__row--you' : ''}`}>
                <Coaster name={p.name} size={26} />
                <span className="sh-win__name">{p.name}</span>
                <span className="sh-win__role">{ROLE_LABEL.liberal}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="sh-win__team">
          <h3 className="sh-win__team-title sh-win__team-title--fascist">Fascists</h3>
          <ul className="sh-win__list">
            {fascists.map((p) => {
              const role = roleOf(p.id) as 'fascist' | 'hitler';
              return (
                <li key={p.id} className={`sh-win__row ${p.id === you ? 'sh-win__row--you' : ''}`}>
                  <Coaster name={p.name} size={26} />
                  <span className="sh-win__name">{p.name}</span>
                  <span className={`sh-win__role ${role === 'hitler' ? 'sh-win__role--hitler' : ''}`}>
                    {ROLE_LABEL[role]}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
