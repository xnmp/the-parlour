import type { Team } from '@parlour/games/werewolf/types.js';
import { Coaster } from '../../components/Coaster';
import type { RosterEntry } from './logic';
import { ROLE_COPY, RoleGlyph } from './roleCopy';
import './WinScreen.css';

interface WinScreenProps {
  winner: Team;
  roster: RosterEntry[];
  youId: string | null;
}

/** The win state: a banner plus the full role reveal, grouped by team (every
 * role is public once the game has ended — see view.ts). */
export function WinScreen({ winner, roster, youId }: WinScreenProps) {
  const wolvesWon = winner === 'wolves';
  const wolves = roster.filter((r) => r.role === 'wolf');
  const village = roster.filter((r) => r.role !== 'wolf');

  return (
    <div className={`win-screen ${wolvesWon ? 'win-screen--wolves' : 'win-screen--village'}`}>
      <div className="win-screen__banner">
        <RoleGlyph role={wolvesWon ? 'wolf' : 'villager'} size={34} className="win-screen__banner-glyph" />
        <h2 className="win-screen__title" data-testid="werewolf-winner">
          {wolvesWon ? 'The werewolves win.' : 'The village wins.'}
        </h2>
        <p className="win-screen__caption">
          {wolvesWon
            ? 'The pack has overrun the village that remains.'
            : 'Every last wolf has been rooted out.'}
        </p>
      </div>
      <div className="win-screen__teams">
        <TeamGroup label="Werewolves" members={wolves} youId={youId} won={wolvesWon} />
        <TeamGroup label="Village" members={village} youId={youId} won={!wolvesWon} />
      </div>
    </div>
  );
}

function TeamGroup({
  label,
  members,
  youId,
  won,
}: {
  label: string;
  members: RosterEntry[];
  youId: string | null;
  won: boolean;
}) {
  return (
    <div className={`win-screen__team ${won ? 'win-screen__team--won' : ''}`}>
      <h3 className="win-screen__team-label">
        {label}
        {won && <span className="win-screen__team-crown">winner</span>}
      </h3>
      <ul className="win-screen__team-list">
        {members.map((m) => (
          <li key={m.id} className={`win-screen__member ${!m.alive ? 'win-screen__member--dead' : ''}`}>
            <Coaster name={m.name} size={30} />
            <span className="win-screen__member-name">
              {m.name}
              {m.id === youId ? ' (you)' : ''}
            </span>
            {m.role && (
              <span className="win-screen__member-role">
                <RoleGlyph role={m.role} size={14} />
                {ROLE_COPY[m.role].label}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
