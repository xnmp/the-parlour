/**
 * Card rendering for 7 Wonders: the big fanned hand card, a compact card for
 * the discard grid, and the shared cost/effect icon rows. All effect and cost
 * data is read from the card database via the pure helpers in ./logic.
 */

import type { CSSProperties, ReactNode } from 'react';
import { cardDef } from '@parlour/games/seven-wonders/cards.js';
import type { CardColor } from '@parlour/games/seven-wonders/cards.js';
import type { HandCardView } from '@parlour/games/seven-wonders/engine.js';
import {
  CARD_COLOR_LABEL,
  RESOURCE_TAG,
  affordOf,
  colorOf,
  describeCard,
  type Afford,
} from './logic';
import { ChainIcon, CoinIcon, ResourceIcon, ScienceIcon, ShieldIcon, VpIcon, WonderIcon } from './icons';

/** The card's build cost as icons — bank coins then resource gems (or "Free"). */
export function CostRow({ name, size = 15 }: { name: string; size?: number }) {
  const { coins, resources } = cardDef(name).cost;
  if (coins === 0 && resources.length === 0) {
    return <span className="sw-cost sw-cost--free">Free</span>;
  }
  return (
    <span className="sw-cost">
      {coins > 0 && (
        <span className="sw-cost__coin">
          <CoinIcon size={size} />
          <span className="oldstyle">{coins}</span>
        </span>
      )}
      {resources.map((r, i) => (
        <span className="sw-res" key={i} title={r}>
          <ResourceIcon resource={r} size={size} />
          <span className="sw-res__tag mono">{RESOURCE_TAG[r]}</span>
        </span>
      ))}
    </span>
  );
}

/** Primary effect marks (produce/science/shields/vp/coins) for a compact card. */
export function EffectMarks({ name, size = 15 }: { name: string; size?: number }) {
  const d = cardDef(name);
  const marks: ReactNode[] = [];
  if (d.produces) d.produces.forEach((r, i) => marks.push(<ResourceIcon key={`p${i}`} resource={r} size={size} />));
  if (d.choiceProduces) {
    d.choiceProduces.forEach((r, i) => marks.push(<ResourceIcon key={`c${i}`} resource={r} size={size} />));
  }
  if (d.science) marks.push(<ScienceIcon key="sci" science={d.science} size={size} />);
  if (d.shields) {
    for (let i = 0; i < d.shields; i++) marks.push(<ShieldIcon key={`sh${i}`} size={size} />);
  }
  if (d.vp) marks.push(<VpIcon key="vp" size={size} />);
  if (d.coins) marks.push(<CoinIcon key="co" size={size} />);
  if (marks.length === 0) return null;
  return <span className="sw-effmarks">{marks}</span>;
}

/** The affordability footer chip for a hand card. */
function AffordChip({ hc, afford }: { hc: HandCardView; afford: Afford }) {
  if (afford === 'duplicate') return <span className="sw-afford sw-afford--dup">Already built</span>;
  if (afford === 'chain') {
    return (
      <span className="sw-afford sw-afford--chain">
        <ChainIcon size={14} /> Free — chain
      </span>
    );
  }
  if (afford === 'unaffordable') return <span className="sw-afford sw-afford--no">Can't afford</span>;
  if (afford === 'trade') {
    const { toLeft, toRight } = hc.buildCost!;
    return (
      <span className="sw-afford sw-afford--trade" title={`${toLeft} coins left, ${toRight} coins right`}>
        Trade
        {toLeft > 0 && (
          <span className="sw-afford__leg">
            ◀ <span className="oldstyle">{toLeft}</span>
          </span>
        )}
        {toRight > 0 && (
          <span className="sw-afford__leg">
            <span className="oldstyle">{toRight}</span> ▶
          </span>
        )}
      </span>
    );
  }
  return <span className="sw-afford sw-afford--yes">Buildable</span>;
}

interface HandCardProps {
  hc: HandCardView;
  index: number;
  /** Fan geometry: --i / --n / --mid drive rotation + arc offset in CSS. */
  fanStyle: CSSProperties;
  picked: boolean;
  pickLabel: string | null;
  onOpen: (index: number) => void;
}

/** One fanned card in the viewer's hand. */
export function HandCard({ hc, index, fanStyle, picked, pickLabel, onOpen }: HandCardProps) {
  const name = hc.card.name;
  const color = colorOf(name);
  const afford = affordOf(hc);
  const playable = afford !== 'duplicate' && afford !== 'unaffordable';
  const cls = ['sw-card', picked && 'sw-card--picked', !playable && 'sw-card--dim'].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={cls}
      data-color={color}
      data-testid={`sw-hand-card-${index}`}
      style={fanStyle}
      onClick={() => onOpen(index)}
      aria-label={`${name}, ${CARD_COLOR_LABEL[color]}. ${describeCard(name)}. ${afford}.`}
    >
      {picked && pickLabel && <span className="sw-card__pickflag">{pickLabel}</span>}
      <span className="sw-card__band" data-color={color}>
        <span className="sw-card__color">{CARD_COLOR_LABEL[color]}</span>
      </span>
      <span className="sw-card__name">{name}</span>
      <EffectMarks name={name} size={18} />
      <span className="sw-card__effect">{describeCard(name)}</span>
      <span className="sw-card__foot">
        <CostRow name={name} />
        <AffordChip hc={hc} afford={afford} />
      </span>
    </button>
  );
}

interface MiniCardProps {
  name: string;
  disabled?: boolean;
  selected?: boolean;
  testId?: string;
  onClick?: () => void;
}

/** A compact card face — the discard-build grid and reveal callouts. */
export function MiniCard({ name, disabled = false, selected = false, testId, onClick }: MiniCardProps) {
  const color: CardColor = colorOf(name);
  const cls = ['sw-mini', selected && 'sw-mini--sel', disabled && 'sw-mini--dim'].filter(Boolean).join(' ');
  const inner = (
    <>
      <span className="sw-mini__band" data-color={color} />
      <span className="sw-mini__name">{name}</span>
      <span className="sw-mini__marks">
        <WonderIconIf name={name} />
        <EffectMarks name={name} size={14} />
      </span>
    </>
  );
  if (!onClick) {
    return (
      <span className={cls} data-color={color} data-testid={testId}>
        {inner}
      </span>
    );
  }
  return (
    <button type="button" className={cls} data-color={color} data-testid={testId} onClick={onClick} disabled={disabled}>
      {inner}
    </button>
  );
}

/** Purple guild cards have no simple mark — show a monument so they aren't blank. */
function WonderIconIf({ name }: { name: string }) {
  return colorOf(name) === 'purple' ? <WonderIcon size={14} /> : null;
}
