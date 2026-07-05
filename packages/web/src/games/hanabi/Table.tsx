import { useEffect, useRef } from 'react';
import type { Card, Color } from '@parlour/games/hanabi/engine.js';
import { launchFirework } from './fireworks';
import { COLOR_HEX, COLOR_LABEL, COLOR_NAME, type DiscardGroup } from './logic';

const CLUE_TOKENS_MAX = 8;
const FUSE_TOKENS_START = 3;

/**
 * Mounts, runs one canvas burst anchored on `container`, then reports back and
 * unmounts. `onDone` is read through a ref so a fresh callback identity from
 * the parent (an inline closure) never restarts the effect mid-burst.
 */
function FireworkOverlay({
  container,
  color,
  onDone,
}: {
  container: HTMLElement;
  color: string;
  onDone: () => void;
}) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => launchFirework(container, color, () => onDoneRef.current()), [container, color]);
  return null;
}

interface StackTileProps {
  color: Color;
  value: number;
  burstId: number | null;
  onBurstDone: () => void;
}

/** One firework-in-progress: color, current top rank, and a burst overlay when it completes. */
export function StackTile({ color, value, burstId, onBurstDone }: StackTileProps) {
  const ref = useRef<HTMLDivElement>(null);
  const complete = value >= 5;
  const anchor = ref.current;
  return (
    <div
      ref={ref}
      className={`hb-stack hb-stack--${color} ${complete ? 'hb-stack--complete' : ''}`}
      data-testid={`hanabi-stack-${color}`}
      title={`${COLOR_NAME[color]}: ${value > 0 ? `up to ${value}` : 'not started'}`}
    >
      <span className="hb-stack__label" aria-hidden="true">
        {COLOR_LABEL[color]}
      </span>
      <span key={value} className="hb-stack__value oldstyle" aria-hidden="true">
        {value > 0 ? value : '—'}
      </span>
      <span className="hb-stack__name">{COLOR_NAME[color]}</span>
      {burstId !== null && anchor && (
        <FireworkOverlay container={anchor} color={COLOR_HEX[color]} onDone={onBurstDone} />
      )}
    </div>
  );
}

/** The face-down draw pile. Reads "urgent" once the final round has begun. */
export function DeckPile({ count, urgent }: { count: number; urgent: boolean }) {
  return (
    <div className={`hb-deck ${urgent ? 'hb-deck--urgent' : ''}`}>
      <span className="hb-deck__back" aria-hidden="true" />
      <span className="hb-deck__count mono">{count}</span>
      <span className="hb-deck__label">left in the deck</span>
    </div>
  );
}

interface DiscardPileProps {
  groups: DiscardGroup[];
  expanded: ReadonlySet<Color>;
  onToggle: (color: Color) => void;
}

/** Discards grouped by color; each group expands in place to show the individual ranks. */
export function DiscardPile({ groups, expanded, onToggle }: DiscardPileProps) {
  const total = groups.reduce((sum, g) => sum + g.cards.length, 0);
  return (
    <div className="hb-discard" data-testid="hanabi-discard-pile">
      <span className="hb-discard__label">Discard ({total})</span>
      <div className="hb-discard__groups">
        {groups.map((g) => (
          <div key={g.color} className={`hb-discard__group hb-discard__group--${g.color}`}>
            <button
              type="button"
              className="hb-discard__toggle"
              aria-expanded={expanded.has(g.color)}
              disabled={g.cards.length === 0}
              title={`${COLOR_NAME[g.color]} discards (${g.cards.length})`}
              onClick={() => onToggle(g.color)}
            >
              <span className="hb-discard__swatch" aria-hidden="true">
                {COLOR_LABEL[g.color]}
              </span>
              <span key={g.cards.length} className="hb-discard__count mono">
                {g.cards.length}
              </span>
            </button>
            {expanded.has(g.color) && g.cards.length > 0 && (
              <div className="hb-discard__detail">
                {g.cards.map((c: Card, i) => (
                  <span key={i} className="hb-discard__rank oldstyle">
                    {c.rank}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Eight brass clue tokens — spent ones dim, matching `clueTokens` exactly. */
export function TokensRow({ tokens }: { tokens: number }) {
  return (
    <div className="hb-tokens" data-testid="hanabi-tokens" title={`${tokens} of ${CLUE_TOKENS_MAX} clue tokens left`}>
      <span className="hb-tokens__coins">
        {Array.from({ length: CLUE_TOKENS_MAX }, (_, i) => (
          <span key={i} className={`hb-coin ${i < tokens ? 'hb-coin--full' : 'hb-coin--spent'}`} aria-hidden="true" />
        ))}
      </span>
      <span className="hb-tokens__label">
        <span className="mono">{tokens}</span>/{CLUE_TOKENS_MAX} clues
      </span>
    </div>
  );
}

/** Three fuses; each burns out (CSS transition) the moment a misplay spends it. */
export function FusesRow({ fuses, flareGen }: { fuses: number; flareGen: number }) {
  return (
    <div className="hb-fuses" data-testid="hanabi-fuses" title={`${fuses} of ${FUSE_TOKENS_START} fuses left`}>
      <span className="hb-fuses__wicks">
        {Array.from({ length: FUSE_TOKENS_START }, (_, i) => (
          <span key={i} className={`hb-fuse ${i < fuses ? 'hb-fuse--lit' : 'hb-fuse--out'}`} aria-hidden="true" />
        ))}
        {flareGen > 0 && <span key={flareGen} className="hb-fuses__flare" aria-hidden="true" />}
      </span>
      <span className="hb-tokens__label">
        <span className="mono">{fuses}</span>/{FUSE_TOKENS_START} fuses
      </span>
    </div>
  );
}
