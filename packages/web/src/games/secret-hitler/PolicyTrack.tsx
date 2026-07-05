import { fascistSlotPower, POWER_LABEL } from './helpers';
import { PolicyCard } from './PolicyCard';
import { PowerIcon } from './PowerIcon';

/** A physical row of card slots — liberal (5) or fascist (6) — that fills in
 * with a card-slide as policies are enacted. The fascist track additionally
 * annotates each slot with the executive power it unlocks for this table
 * size, and flags the veto threshold once five fascist policies are down. */

interface PolicyTrackProps {
  team: 'liberal' | 'fascist';
  filled: number;
  total: number;
  playerCount: number;
  testId: string;
}

export function PolicyTrack({ team, filled, total, playerCount, testId }: PolicyTrackProps) {
  const winAt = total;
  return (
    <div className={`sh-track sh-track--${team}`} data-testid={testId} data-filled={filled}>
      <div className="sh-track__head">
        <h3 className="sh-track__title">{team === 'liberal' ? 'Liberal Policies' : 'Fascist Policies'}</h3>
        <span className="sh-track__count mono">
          {filled} / {winAt}
        </span>
      </div>
      <div className="sh-track__slots">
        {Array.from({ length: total }, (_, i) => {
          const isFilled = i < filled;
          const power = team === 'fascist' ? fascistSlotPower(i, playerCount) : null;
          const isNextPower = team === 'fascist' && power && i === filled;
          return (
            <div key={i} className="sh-slot">
              <div className={`sh-slot__cavity ${isFilled ? 'sh-slot__cavity--filled' : ''}`}>
                {isFilled ? (
                  <PolicyCard policy={team} size="sm" />
                ) : (
                  <span className="sh-slot__empty" aria-hidden="true" />
                )}
              </div>
              {power && (
                <div
                  className={`sh-slot__power ${isNextPower ? 'sh-slot__power--next' : ''}`}
                  title={POWER_LABEL[power]}
                >
                  <PowerIcon power={power} size={16} />
                </div>
              )}
              {team === 'fascist' && i === 4 && (
                <div className="sh-slot__veto" title="Veto unlocked at five Fascist policies">
                  veto
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
