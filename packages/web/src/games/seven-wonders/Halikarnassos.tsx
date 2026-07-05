/**
 * The Halikarnassos window: the wonder's second stage lets its owner raise one
 * card from the shared discard pile for free. Shown only to the chooser, as a
 * modal grid over the pile; cards that would duplicate their city are dimmed
 * (unless every card duplicates, in which case one must still be taken).
 */

import type { PublicPlayer } from '@parlour/games/seven-wonders/engine.js';
import { MiniCard } from './Card';
import { buildableDiscards } from './logic';

interface HalikarnassosProps {
  discardPile: readonly string[];
  city: PublicPlayer['city'];
  onBuild: (discardIndex: number) => void;
}

export function Halikarnassos({ discardPile, city, onBuild }: HalikarnassosProps) {
  const mask = buildableDiscards(discardPile, city);
  return (
    <div className="sw-halik-backdrop" role="presentation">
      <div className="sw-halik" role="dialog" aria-modal="true" aria-label="Recover a card from the discard pile">
        <div className="sw-halik__head">
          <span className="sw-halik__kicker">Halikarnassos rises</span>
          <h3 className="sw-halik__title">Recover a structure from the discard pile</h3>
          <p className="sw-halik__sub">Build one for free. Structures you already own are dimmed.</p>
        </div>
        {discardPile.length === 0 ? (
          <p className="sw-halik__empty">The discard pile is empty — nothing to recover.</p>
        ) : (
          <div className="sw-halik__grid">
            {discardPile.map((name, i) => (
              <MiniCard
                key={`${name}-${i}`}
                name={name}
                disabled={!mask[i]}
                testId={`sw-discard-build-${i}`}
                onClick={mask[i] ? () => onBuild(i) : undefined}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
