import type { PublicPlayer } from '@parlour/games/secret-hitler/engine.js';
import { Badge } from '../../components/Badge';
import { PlayerChip } from '../../components/PlayerChip';

/** The table roster: president/chancellor plaques, the current candidate's
 * glow, term-limit pills, the public fact of who's been investigated, and
 * dead players grayed out with a struck-through mark. */

interface PlayerStripProps {
  players: PublicPlayer[];
  you: string | null;
  presidentCandidate: string;
  chancellorNominee: string | null;
  government: { president: string; chancellor: string } | null;
  termLimited: string[];
  investigated: string[];
  waitingOn: string[];
  showCandidate: boolean;
}

export function PlayerStrip({
  players,
  you,
  presidentCandidate,
  chancellorNominee,
  government,
  termLimited,
  investigated,
  waitingOn,
  showCandidate,
}: PlayerStripProps) {
  return (
    <div className="sh-strip">
      {players.map((p) => {
        const isPresident = government?.president === p.id;
        const isChancellor = government?.chancellor === p.id;
        const isNominee = !isChancellor && chancellorNominee === p.id;
        const isCandidate = showCandidate && !government && presidentCandidate === p.id;
        const isTermed = termLimited.includes(p.id);
        const isInvestigated = investigated.includes(p.id);
        const trailing =
          isPresident || isChancellor || isNominee || isCandidate || isTermed || isInvestigated ? (
            <span className="sh-strip__badges">
              {isPresident && <Badge tone="brass">President</Badge>}
              {isChancellor && <Badge tone="brass">Chancellor</Badge>}
              {isNominee && <Badge tone="teal">Nominee</Badge>}
              {isCandidate && <Badge tone="brass">Candidate</Badge>}
              {isTermed && <Badge tone="neutral">Termed out</Badge>}
              {isInvestigated && (
                <span className="sh-strip__investigated" title="Publicly known: investigated">
                  ⌕
                </span>
              )}
            </span>
          ) : undefined;
        return (
          <div key={p.id} className={`sh-strip__slot ${!p.alive ? 'sh-strip__slot--dead' : ''}`}>
            <PlayerChip
              name={p.name}
              isYou={p.id === you}
              active={waitingOn.includes(p.id) && p.alive}
              away={!p.alive}
              trailing={trailing}
              note={!p.alive ? 'eliminated' : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}
