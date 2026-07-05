import type { Color } from '@parlour/games/chess4/board.js';
import { SEATS } from '@parlour/games/chess4/board.js';
import type { View } from '@parlour/games/chess4/engine.js';
import { Badge } from '../../components/Badge';
import { ARMY_NAME } from './pieces';

export interface EliminationFlash {
  color: Color;
  tok: number;
}

interface PlayersRailProps {
  view: View;
  players: { id: string; name: string; seat: number }[];
  flash: EliminationFlash | null;
}

function Tombstone() {
  return (
    <svg className="chess4-tomb" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 21V11a6 6 0 0 1 12 0v10" />
      <path d="M12 13v4M9.5 15h5" />
    </svg>
  );
}

/**
 * The turn carousel: all four armies, always in R→B→Y→G order regardless of
 * who's viewing (only the board itself rotates). Shows whose turn it is,
 * who's in check, who's out, and which chip is you.
 */
export function PlayersRail({ view, players, flash }: PlayersRailProps) {
  const nameByColor = (color: Color): string =>
    players.find((p) => p.seat === SEATS.indexOf(color))?.name ?? ARMY_NAME[color];

  return (
    <div className="chess4-rail" role="list" aria-label="Players, in turn order">
      {SEATS.map((color) => {
        const alive = view.alive.includes(color);
        const isTurn = view.status === 'active' && view.turn === color;
        const isYou = view.yourColor === color;
        const inCheck = alive && view.inCheck[color];
        const isFlashing = flash?.color === color;
        const cls = [
          'chess4-player',
          `chess4-player--${color}`,
          !alive && 'chess4-player--out',
          isTurn && 'chess4-player--turn',
          isYou && 'chess4-player--you',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={isFlashing ? `${color}-${flash.tok}` : color}
            className={cls}
            data-testid={`chess4-player-${color}`}
            role="listitem"
          >
            <span className="chess4-player__crest" aria-hidden="true">
              {alive ? <span className="chess4-player__dot" /> : <Tombstone />}
            </span>
            <span className="chess4-player__body">
              <span className="chess4-player__name">
                {nameByColor(color)}
                {isYou && <span className="chess4-player__you">you</span>}
              </span>
              <span className="chess4-player__tags">
                {!alive && <Badge tone="neutral">eliminated</Badge>}
                {alive && isTurn && <Badge tone="brass">to move</Badge>}
                {alive && inCheck && <Badge tone="coral">in check</Badge>}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
