import type { Knowledge, OtherViewCard } from '@parlour/games/hanabi/engine.js';
import { COLOR_LABEL, COLOR_NAME, COLORS, RANKS, hasAnyKnowledge, knowledgeSummary } from './logic';

/** A tiny hand-drawn pin, echoing the GameIcon/Coaster stroke style. */
function PinIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M10 12v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

interface CardBackProps {
  index: number;
  knowledge: Knowledge;
  selected: boolean;
  expanded: boolean;
  /** Non-zero while this card is the target of a fresh clue; changes each time so the ripple replays. */
  rippleKey: number;
  interactive: boolean;
  onSelect: () => void;
  onToggleExpand: () => void;
}

/** Your own card: identity always hidden, shown as a back wearing whatever clues have pinned to it. */
export function CardBack({
  index,
  knowledge,
  selected,
  expanded,
  rippleKey,
  interactive,
  onSelect,
  onToggleExpand,
}: CardBackProps) {
  const known = hasAnyKnowledge(knowledge);
  const cls = [
    'hb-card',
    'hb-card--back',
    knowledge.color ? `hb-card--tint-${knowledge.color}` : '',
    selected ? 'hb-card--selected' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={cls}>
      <button
        type="button"
        className="hb-card__select"
        data-testid={`hanabi-own-card-${index}`}
        disabled={!interactive}
        aria-pressed={selected}
        aria-label={`Your card ${index + 1}. ${known ? knowledgeSummary(knowledge) : 'No clues yet.'}`}
        onClick={onSelect}
      />
      <span className="hb-card__back-motif" aria-hidden="true" />
      <span className="hb-card__rank oldstyle" aria-hidden="true">
        {knowledge.rank ?? '?'}
      </span>
      {known && (
        <button
          type="button"
          className="hb-card__pin"
          aria-label={`What you know about card ${index + 1}`}
          aria-expanded={expanded}
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
        >
          <PinIcon />
        </button>
      )}
      <div className={`hb-card__pop ${expanded ? 'is-expanded' : ''}`} aria-hidden={!expanded}>
        <div className="hb-card__pop-row">
          {COLORS.map((c) => (
            <span
              key={c}
              className={`hb-pip hb-pip--${c} ${knowledge.notColors.includes(c) ? 'hb-pip--struck' : ''}`}
              title={`${COLOR_NAME[c]}${knowledge.notColors.includes(c) ? ' — ruled out' : ''}`}
            />
          ))}
        </div>
        <div className="hb-card__pop-row">
          {RANKS.map((r) => (
            <span
              key={r}
              className={`hb-pip-rank ${knowledge.notRanks.includes(r) ? 'hb-pip-rank--struck' : ''}`}
            >
              {r}
            </span>
          ))}
        </div>
      </div>
      {rippleKey > 0 && <span key={rippleKey} className="hb-card__ripple-fx" aria-hidden="true" />}
    </div>
  );
}

interface CardFaceProps {
  playerId: string;
  index: number;
  card: OtherViewCard;
  rippleKey: number;
}

/** Anyone else's card, or any card once you're spectating: face fully up, plus their knowledge marks. */
export function CardFace({ playerId, index, card, rippleKey }: CardFaceProps) {
  const { color, rank, knowledge } = card;
  return (
    <div
      className={`hb-card hb-card--face hb-card--${color}`}
      tabIndex={0}
      role="img"
      aria-label={`${COLOR_NAME[color]} ${rank}. What they know: ${knowledgeSummary(knowledge)}.`}
      title={`${COLOR_NAME[color]} ${rank} — they know: ${knowledgeSummary(knowledge)}`}
      data-testid={`hanabi-hand-${playerId}-card-${index}`}
    >
      <span className="hb-card__tag" aria-hidden="true">
        {COLOR_LABEL[color]}
      </span>
      <span className="hb-card__rank oldstyle" aria-hidden="true">
        {rank}
      </span>
      <span className="hb-card__marks" aria-hidden="true">
        {knowledge.color && <i className="hb-mark hb-mark--color" />}
        {knowledge.rank && <i className="hb-mark hb-mark--rank">{knowledge.rank}</i>}
      </span>
      {rippleKey > 0 && <span key={rippleKey} className="hb-card__ripple-fx" aria-hidden="true" />}
    </div>
  );
}
