import { useState } from 'react';
import type { Action, View } from '@parlour/games/gartic/engine.js';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { playSound } from '../../lib/sound';
import { ENDED_CLOSE_LABEL, ENDED_CLOSE_NOTE, ENDED_SUBTITLE, ENDED_TITLE, PROJECTIONIST_BADGE } from './copy';
import { RevealItemCard } from './RevealItemCard';

type EndedView = Extract<View, { phase: 'ended' }>;
type Roster = readonly { id: string; name: string; seat: number }[];

interface EndedPhaseProps {
  view: EndedView;
  send: (action: Action) => void;
  you: string | null;
  players: Roster;
}

const ownerName = (players: Roster, seat: number): string =>
  players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`;

const authorName = (players: Roster, id: string): string =>
  players.find((p) => p.id === id)?.name ?? 'someone';

export function EndedPhase({ view, send, you, players }: EndedPhaseProps) {
  const albums = view.albums;
  const [selected, setSelected] = useState(0);
  const activeIndex = Math.min(selected, Math.max(albums.length - 1, 0));

  // The 'ended' phase is a still-active album-browse epilogue; the match
  // ends when the projectionist (seat 0) closes it with a second `finish`
  // (or the engine's browse deadline auto-closes it).
  const driver = players.find((p) => p.seat === 0) ?? null;
  const isProjectionist = you !== null && driver !== null && you === driver.id;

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

        <div className="gartic-reveal-controls">
          {isProjectionist ? (
            <Button
              variant="brass"
              data-testid="gartic-finish"
              onClick={() => {
                playSound('tap');
                send({ type: 'finish' });
              }}
            >
              {ENDED_CLOSE_LABEL}
            </Button>
          ) : (
            <p className="gartic-reveal-controls__note">
              {ENDED_CLOSE_NOTE(driver?.name ?? PROJECTIONIST_BADGE)}
            </p>
          )}
        </div>
      </Panel>
    </div>
  );
}
