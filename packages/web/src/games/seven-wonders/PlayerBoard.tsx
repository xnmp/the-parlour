/**
 * One player's public board: their wonder (stages filled), treasury, shields,
 * military standing and science, plus their city rendered as compact
 * colour-grouped rows that expand to the full card list.
 */

import type { PublicPlayer } from '@parlour/games/seven-wonders/engine.js';
import { Coaster } from '../../components/Coaster';
import { CARD_COLOR_LABEL, RESOURCE_TAG, describeCard, groupCity } from './logic';
import { CoinIcon, ResourceIcon, ScienceIcon, ShieldIcon, VpIcon } from './icons';

interface PlayerBoardProps {
  player: PublicPlayer;
  isYou: boolean;
  neighbor: 'left' | 'right' | null;
  waiting: boolean;
  expanded: boolean;
  onToggleExpand: (id: string) => void;
}

/** The wonder board strip: start resource + three ordered stage slots. */
function WonderStrip({ wonder }: { wonder: PublicPlayer['wonder'] }) {
  return (
    <div className="sw-wonder" data-wonder={wonder.id}>
      <div className="sw-wonder__label">
        <span className="sw-wonder__name">{wonder.name}</span>
        <span className="sw-wonder__start" title={`Starts with ${wonder.start}`}>
          <ResourceIcon resource={wonder.start} size={13} />
          <span className="sw-res__tag mono">{RESOURCE_TAG[wonder.start]}</span>
        </span>
      </div>
      <div className="sw-wonder__stages">
        {wonder.stages.map((stage, i) => (
          <span
            key={i}
            className={`sw-stage ${stage.built ? 'sw-stage--built' : ''}`}
            title={stage.built ? `Stage ${i + 1}: ${stage.effect}` : `Stage ${i + 1} — unbuilt (${stage.effect})`}
          >
            <span className="sw-stage__dot" aria-hidden="true" />
            <span className="sw-stage__eff">{stage.effect}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Coins / shields / military / science summary strip. */
function StatStrip({ player }: { player: PublicPlayer }) {
  const s = player.science;
  const hasScience = s.compass + s.gear + s.tablet + s.wildcards > 0;
  return (
    <div className="sw-stats">
      <span className="sw-stat" title="Coins">
        <CoinIcon size={16} />
        <span className="oldstyle">{player.coins}</span>
      </span>
      <span className="sw-stat" title="Shields">
        <ShieldIcon size={16} />
        <span className="oldstyle">{player.shields}</span>
      </span>
      <span
        className={`sw-stat ${player.militaryVP < 0 ? 'sw-stat--loss' : player.militaryVP > 0 ? 'sw-stat--win' : ''}`}
        title="Military victory points (wins minus defeats)"
      >
        <VpIcon size={16} />
        <span className="oldstyle">
          {player.militaryVP > 0 ? '+' : ''}
          {player.militaryVP}
        </span>
      </span>
      {hasScience && (
        <span className="sw-stat sw-stat--sci" title="Science symbols">
          {s.compass > 0 && (
            <span className="sw-sci">
              <ScienceIcon science="compass" size={15} />
              <span className="oldstyle">{s.compass}</span>
            </span>
          )}
          {s.gear > 0 && (
            <span className="sw-sci">
              <ScienceIcon science="gear" size={15} />
              <span className="oldstyle">{s.gear}</span>
            </span>
          )}
          {s.tablet > 0 && (
            <span className="sw-sci">
              <ScienceIcon science="tablet" size={15} />
              <span className="oldstyle">{s.tablet}</span>
            </span>
          )}
          {s.wildcards > 0 && <span className="sw-sci sw-sci--wild">+{s.wildcards} wild</span>}
        </span>
      )}
    </div>
  );
}

export function PlayerBoard({ player, isYou, neighbor, waiting, expanded, onToggleExpand }: PlayerBoardProps) {
  const groups = groupCity(player.city);
  const cardCount = player.city.length;
  const cls = ['sw-board', isYou && 'sw-board--you', waiting && 'sw-board--waiting'].filter(Boolean).join(' ');

  return (
    <div className={cls} data-testid={`sw-player-${player.id}`}>
      <div className="sw-board__head">
        <Coaster name={player.name} size={30} />
        <div className="sw-board__id">
          <span className="sw-board__name">
            {player.name}
            {isYou && <span className="sw-tag sw-tag--you">you</span>}
          </span>
          {neighbor && <span className={`sw-tag sw-tag--${neighbor}`}>{neighbor === 'left' ? '← west' : 'east →'}</span>}
        </div>
        <span
          className={`sw-board__ready ${player.hasSubmitted ? 'sw-board__ready--in' : ''}`}
          title={player.hasSubmitted ? 'Committed this turn' : 'Still deciding'}
        >
          {player.hasSubmitted ? '✓' : '…'}
        </span>
      </div>

      <WonderStrip wonder={player.wonder} />
      <StatStrip player={player} />

      <div className="sw-city">
        <button
          type="button"
          className="sw-city__toggle"
          aria-expanded={expanded}
          disabled={cardCount === 0}
          onClick={() => onToggleExpand(player.id)}
        >
          <span className="sw-city__chips">
            {groups.length === 0 ? (
              <span className="sw-city__empty">No structures yet</span>
            ) : (
              groups.map((g) => (
                <span key={g.color} className="sw-citychip" data-color={g.color} title={CARD_COLOR_LABEL[g.color]}>
                  <span className="oldstyle">{g.cards.length}</span>
                </span>
              ))
            )}
          </span>
          {cardCount > 0 && <span className="sw-city__caret" aria-hidden="true">{expanded ? '▾' : '▸'}</span>}
        </button>

        {expanded && (
          <div className="sw-city__detail">
            {groups.map((g) => (
              <div key={g.color} className="sw-citygroup">
                <div className="sw-citygroup__head" data-color={g.color}>
                  {CARD_COLOR_LABEL[g.color]}
                </div>
                <ul className="sw-citygroup__list">
                  {g.cards.map((name, i) => (
                    <li key={`${name}-${i}`} className="sw-citycard" title={describeCard(name)}>
                      {name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
