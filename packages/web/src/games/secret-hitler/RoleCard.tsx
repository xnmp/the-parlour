import type { PublicPlayer, Role } from '@parlour/games/secret-hitler/engine.js';
import type { PlayerId } from '@parlour/shared';
import { nameOf, ROLE_LABEL } from './helpers';

/** Your secret identity card — the one thing spectators never see. Fascists
 * additionally learn their cell (and Hitler); Hitler learns the cell too,
 * but only at 5–6 players, per the official knowledge rules. */

interface RoleCardProps {
  yourRole: Role | null;
  fascists: PlayerId[];
  hitler: PlayerId | null;
  players: PublicPlayer[];
}

function knowledgeLine(role: Role, fascists: PlayerId[], hitler: PlayerId | null, players: PublicPlayer[]): string {
  if (role === 'liberal') {
    return 'You have no special knowledge. Read the room — trust is earned one vote at a time.';
  }
  const names = (ids: PlayerId[]) => ids.map((id) => nameOf(players, id)).join(', ');
  if (role === 'fascist') {
    const hitlerName = hitler ? nameOf(players, hitler) : '—';
    return fascists.length > 0
      ? `Your fellow Fascists: ${names(fascists)}. Hitler is ${hitlerName}. Guard the secret.`
      : `Hitler is ${hitlerName}. You are the only Fascist at this table — guard the secret alone.`;
  }
  // hitler
  return fascists.length > 0
    ? `Your Fascists: ${names(fascists)}. At this table size, they know you too.`
    : 'At this table size your identity is hidden even from your own Fascists. Wait for your moment.';
}

export function RoleCard({ yourRole, fascists, hitler, players }: RoleCardProps) {
  if (!yourRole) {
    return (
      <div className="sh-role sh-role--spectator">
        <h3 className="sh-role__title">On the rail</h3>
        <p className="sh-role__line">You&rsquo;re watching from the bench. No secret to keep — yet.</p>
      </div>
    );
  }
  return (
    <div className={`sh-role sh-role--${yourRole}`}>
      <h3 className="sh-role__eyebrow">Your identity</h3>
      <div
        className="sh-role__badge"
        data-testid="sh-role"
        data-role={yourRole}
        data-known-hitler={hitler ?? undefined}
      >
        {ROLE_LABEL[yourRole]}
      </div>
      <p className="sh-role__line">{knowledgeLine(yourRole, fascists, hitler, players)}</p>
    </div>
  );
}
