import type { Action, View } from '@parlour/games/gartic/engine.js';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { playSound } from '../../lib/sound';
import {
  PHASE_TAGLINE,
  PROJECTIONIST_BADGE,
  REVEAL_ALBUM_TITLE,
  REVEAL_CURTAIN_UP,
  REVEAL_FINISH_LABEL,
  REVEAL_NEXT_LABEL,
  WAITING_ON_PROJECTIONIST,
} from './copy';
import { computeRevealStage } from './revealStage';
import { RevealItemCard } from './RevealItemCard';

type RevealView = Extract<View, { phase: 'reveal' }>;
type Roster = readonly { id: string; name: string; seat: number }[];

interface RevealPhaseProps {
  view: RevealView;
  send: (action: Action) => void;
  you: string | null;
  players: Roster;
}

const ownerName = (players: Roster, seat: number): string =>
  players.find((p) => p.seat === seat)?.name ?? `Seat ${seat + 1}`;

const authorName = (players: Roster, id: string): string =>
  players.find((p) => p.id === id)?.name ?? 'someone';

export function RevealPhase({ view, send, you, players }: RevealPhaseProps) {
  const n = players.length;
  const stage = computeRevealStage(view.cursor, view.albums, n);
  const isProjectionist = you !== null && you === view.driver;
  const driverName = players.find((p) => p.id === view.driver)?.name ?? PROJECTIONIST_BADGE;

  return (
    <div className="gartic-phase-panel view-enter">
      <Panel heading="Reveal">
        <p className="gartic-tagline">{PHASE_TAGLINE.reveal}</p>

        <div className="gartic-reveal-header">
          <Badge tone="brass">
            Album {Math.min(stage.albumIndex + 1, n)} of {n}
          </Badge>
          <Badge tone="teal">{driverName} — {PROJECTIONIST_BADGE}</Badge>
        </div>

        <ol className="gartic-filmstrip" aria-label="Albums">
          {players
            .map((p) => p.seat)
            .sort((a, b) => a - b)
            .map((seat) => {
              const status = seat < stage.albumIndex ? 'done' : seat === stage.albumIndex ? 'now' : 'next';
              return (
                <li key={seat} className={`gartic-filmstrip__item gartic-filmstrip__item--${status}`}>
                  {ownerName(players, seat)}
                </li>
              );
            })}
        </ol>

        <div className="gartic-stage" key={stage.albumIndex}>
          <h3 className="gartic-stage__title">{REVEAL_ALBUM_TITLE(ownerName(players, stage.albumIndex))}</h3>
          {stage.chain.length === 0 ? (
            <p className="gartic-stage__empty">{REVEAL_CURTAIN_UP(ownerName(players, stage.albumIndex))}</p>
          ) : (
            <div className="gartic-stage__chain">
              {stage.chain.map((item, i) => (
                <RevealItemCard
                  key={i}
                  item={item}
                  authorName={authorName(players, item.author)}
                  isFresh={i === stage.freshIndex}
                />
              ))}
            </div>
          )}
        </div>

        <div className="gartic-reveal-controls">
          {isProjectionist ? (
            stage.done ? (
              <Button
                variant="brass"
                data-testid="gartic-finish"
                onClick={() => {
                  playSound('fanfare');
                  send({ type: 'finish' });
                }}
              >
                {REVEAL_FINISH_LABEL}
              </Button>
            ) : (
              <Button
                variant="brass"
                data-testid="gartic-reveal-next"
                onClick={() => {
                  playSound('tap');
                  send({ type: 'revealNext' });
                }}
              >
                {REVEAL_NEXT_LABEL}
              </Button>
            )
          ) : (
            <p className="gartic-reveal-controls__note">{WAITING_ON_PROJECTIONIST(driverName)}</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
