/**
 * The action sheet raised when a hand card is tapped: choose Build, raise a
 * Wonder stage, or Discard for coins — with the engine-computed cost shown,
 * an Olympia free-build toggle where available, and a single Confirm that
 * sends the pick. Re-picking simply reopens the sheet and confirms again.
 */

import { useState } from 'react';
import type { PublicPlayer } from '@parlour/games/seven-wonders/engine.js';
import type { HandCardView } from '@parlour/games/seven-wonders/engine.js';
import { Button } from '../../components/Button';
import { CostRow, EffectMarks } from './Card';
import { CARD_COLOR_LABEL, RESOURCE_TAG, colorOf, describeCard } from './logic';
import { ChainIcon, CoinIcon, ResourceIcon, WonderIcon } from './icons';

type Use = 'build' | 'wonder' | 'discard';

interface ActionSheetProps {
  hc: HandCardView;
  index: number;
  wonder: PublicPlayer['wonder'];
  olympiaAvailable: boolean;
  onConfirm: (use: Use, olympia: boolean) => void;
  onClose: () => void;
}

function defaultUse(hc: HandCardView): Use {
  if (hc.canBuild) return 'build';
  if (hc.canWonder) return 'wonder';
  return 'discard';
}

/** Coins the build actually costs, split across bank and neighbours. */
function PaymentLine({ hc }: { hc: HandCardView }) {
  const p = hc.buildCost;
  if (!p) return null;
  const total = p.bank + p.toLeft + p.toRight;
  if (total === 0) return <span className="sw-pay sw-pay--free">No coins owed</span>;
  return (
    <span className="sw-pay">
      Pay
      {p.bank > 0 && (
        <span className="sw-pay__leg">
          <CoinIcon size={14} /> <span className="oldstyle">{p.bank}</span> bank
        </span>
      )}
      {p.toLeft > 0 && (
        <span className="sw-pay__leg">
          <CoinIcon size={14} /> <span className="oldstyle">{p.toLeft}</span> ◀ left
        </span>
      )}
      {p.toRight > 0 && (
        <span className="sw-pay__leg">
          <CoinIcon size={14} /> <span className="oldstyle">{p.toRight}</span> right ▶
        </span>
      )}
    </span>
  );
}

export function ActionSheet({ hc, index, wonder, olympiaAvailable, onConfirm, onClose }: ActionSheetProps) {
  const [use, setUse] = useState<Use>(() => defaultUse(hc));
  const [olympia, setOlympia] = useState(false);

  const name = hc.card.name;
  const color = colorOf(name);
  const nextStage = wonder.stagesBuilt < 3 ? wonder.stages[wonder.stagesBuilt] : null;

  const canBuild = hc.canBuild || (olympiaAvailable && !hc.isDuplicate);
  const canConfirm =
    use === 'discard' ? true : use === 'wonder' ? hc.canWonder : olympia ? olympiaAvailable && !hc.isDuplicate : hc.canBuild;

  const toggleOlympia = (): void => {
    setOlympia((on) => {
      const next = !on;
      if (next) setUse('build');
      return next;
    });
  };

  const pick = (next: Use): void => {
    setUse(next);
    if (next !== 'build') setOlympia(false);
  };

  const confirm = (): void => {
    if (!canConfirm) return;
    onConfirm(use, use === 'build' && olympia);
  };

  return (
    <div className="sw-sheet-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sw-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Play ${name}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sw-sheet__head" data-color={color}>
          <div>
            <div className="sw-sheet__color">{CARD_COLOR_LABEL[color]}</div>
            <h3 className="sw-sheet__name">{name}</h3>
          </div>
          <button type="button" className="sw-sheet__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="sw-sheet__summary">
          <EffectMarks name={name} size={18} />
          <p className="sw-sheet__effect">{describeCard(name)}</p>
          <div className="sw-sheet__cost">
            <span className="sw-sheet__costlabel">Costs</span>
            <CostRow name={name} />
          </div>
        </div>

        <div className="sw-sheet__modes" role="radiogroup" aria-label="How to play this card">
          <button
            type="button"
            className={`sw-mode ${use === 'build' ? 'sw-mode--on' : ''}`}
            role="radio"
            aria-checked={use === 'build'}
            data-testid="sw-action-build"
            disabled={!canBuild}
            onClick={() => pick('build')}
          >
            <span className="sw-mode__title">Build</span>
            <span className="sw-mode__cost">
              {olympia ? (
                <span className="sw-pay sw-pay--free">
                  <WonderIcon size={14} /> Free — Olympia
                </span>
              ) : hc.canChain ? (
                <span className="sw-pay sw-pay--free">
                  <ChainIcon size={14} /> Free — chain
                </span>
              ) : hc.canBuild ? (
                <PaymentLine hc={hc} />
              ) : (
                <span className="sw-pay sw-pay--no">
                  {hc.isDuplicate ? 'Already built' : 'Out of reach'}
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            className={`sw-mode ${use === 'wonder' ? 'sw-mode--on' : ''}`}
            role="radio"
            aria-checked={use === 'wonder'}
            data-testid="sw-action-wonder"
            disabled={!hc.canWonder}
            onClick={() => pick('wonder')}
          >
            <span className="sw-mode__title">
              <WonderIcon size={15} /> Wonder stage
            </span>
            <span className="sw-mode__cost">
              {nextStage ? (
                <>
                  <span className="sw-stage-cost">
                    {nextStage.cost.map((r, i) => (
                      <span className="sw-res" key={i} title={r}>
                        <ResourceIcon resource={r} size={14} />
                        <span className="sw-res__tag mono">{RESOURCE_TAG[r]}</span>
                      </span>
                    ))}
                  </span>
                  <span className="sw-stage-eff">raises {nextStage.effect}</span>
                </>
              ) : (
                <span className="sw-pay sw-pay--no">All stages built</span>
              )}
            </span>
          </button>

          <button
            type="button"
            className={`sw-mode ${use === 'discard' ? 'sw-mode--on' : ''}`}
            role="radio"
            aria-checked={use === 'discard'}
            data-testid="sw-action-discard"
            onClick={() => pick('discard')}
          >
            <span className="sw-mode__title">Discard</span>
            <span className="sw-mode__cost sw-pay--free">
              <CoinIcon size={14} /> +3 coins
            </span>
          </button>
        </div>

        {olympiaAvailable && (
          <label className="sw-olympia">
            <input
              type="checkbox"
              data-testid="sw-action-olympia"
              checked={olympia}
              onChange={toggleOlympia}
            />
            <span className="sw-olympia__mark" aria-hidden="true" />
            <span>
              <strong>Olympia free-build</strong> — build this for nothing (once per age).
            </span>
          </label>
        )}

        <div className="sw-sheet__foot">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brass" data-testid="sw-confirm" disabled={!canConfirm} onClick={confirm}>
            {use === 'build' ? 'Build it' : use === 'wonder' ? 'Raise the wonder' : 'Discard for coins'}
          </Button>
        </div>

        <p className="sw-sheet__hint">Card {index + 1} in hand · you can change your mind until every player commits.</p>
      </div>
    </div>
  );
}
