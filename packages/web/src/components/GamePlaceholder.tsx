import type { GameId } from '@parlour/shared';
import { gameMetas, playerRange } from '../lib/metas';
import { GameIcon } from './GameIcon';
import { PlayerChip } from './PlayerChip';
import './GamePlaceholder.css';

interface GamePlaceholderProps {
  gameId: GameId;
  players?: { id: string; name: string; seat: number }[];
  you?: string | null;
}

/**
 * Shared "the table's being set…" stand-in shown until a game agent replaces
 * a game's real UI. Each game module wraps this so the registry stays stable.
 */
export function GamePlaceholder({ gameId, players = [], you = null }: GamePlaceholderProps) {
  const meta = gameMetas[gameId];
  const seated = [...players].sort((a, b) => a.seat - b.seat);
  return (
    <div className="setting view-enter">
      <div className="setting__mark">
        <GameIcon gameId={gameId} size={72} />
      </div>
      <h2 className="setting__name">{meta.name}</h2>
      <p className="setting__tag">{meta.tagline}</p>
      <p className="setting__status">The table's being set…</p>
      <p className="setting__meta oldstyle">
        {playerRange(meta)} players
        {meta.supportsSpectators ? ' · benches welcome' : ''}
      </p>
      {seated.length > 0 && (
        <div className="setting__players">
          {seated.map((p) => (
            <PlayerChip key={p.id} name={p.name} isYou={p.id === you} size={28} />
          ))}
        </div>
      )}
    </div>
  );
}
