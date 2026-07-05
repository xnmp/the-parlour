import { useState } from 'react';
import type { View } from '@parlour/games/gartic/engine.js';
import { Panel } from '../../components/Panel';
import { ENDED_SUBTITLE, ENDED_TITLE } from './copy';
import { RevealItemCard } from './RevealItemCard';

type EndedView = Extract<View, { phase: 'ended' }>;
type Roster = readonly { id: string; name: string; seat: number }[];

interface EndedPhaseProps {
  view: EndedView;
  players: Roster;
}

const ownerName = (players: Roster, seat: number): string =>
  players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`;

const authorName = (players: Roster, id: string): string =>
  players.find((p) => p.id === id)?.name ?? 'someone';

export function EndedPhase({ view, players }: EndedPhaseProps) {
  const albums = view.albums;
  const [selected, setSelected] = useState(0);
  const activeIndex = Math.min(selected, Math.max(albums.length - 1, 0));

  return (
    <div className="gartic-phase-panel view-enter">
      <Panel heading="Curtain">
        <h2 className="gartic-ended__title">{ENDED_TITLE}</h2>
        <p className="gartic-tagline">{ENDED_SUBTITLE}</p>

        <div className="gartic-ended__tabs" role="tablist" aria-label="Albums">
          {albums.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === activeIndex}
              data-testid={`gartic-album-item-${i}`}
              className={`gartic-ended__tab ${i === activeIndex ? 'is-selected' : ''}`}
              onClick={() => setSelected(i)}
            >
              {ownerName(players, i)}
            </button>
          ))}
        </div>

        <div className="gartic-stage" role="tabpanel">
          <h3 className="gartic-stage__title">{ownerName(players, activeIndex)}'s telephone</h3>
          <div className="gartic-stage__chain">
            {(albums[activeIndex] ?? []).map((item, i) => (
              <RevealItemCard key={i} item={item} authorName={authorName(players, item.author)} isFresh={false} />
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
