import type { DeltaEntry } from '@parlour/games/drawasaurus/engine.js';
import { Coaster } from '../../components/Coaster';
import { REVEAL_TAGLINE } from './copy';
import { useCountUp } from './useCountUp';

interface RevealCardProps {
  word: string;
  deltas: readonly DeltaEntry[];
  you: string | null;
}

function DeltaRow({ entry, isYou }: { entry: DeltaEntry; isYou: boolean }) {
  const value = useCountUp(entry.delta);
  return (
    <li className={`dz-reveal__row ${isYou ? 'dz-reveal__row--you' : ''}`}>
      <Coaster name={entry.name} size={22} className="dz-reveal__coaster" />
      <span className="dz-reveal__name">
        {entry.name}
        {isYou && <span className="dz-reveal__you">you</span>}
      </span>
      <span className={`dz-reveal__delta mono oldstyle ${entry.delta < 0 ? 'dz-reveal__delta--neg' : ''}`}>
        {value >= 0 ? `+${value}` : value}
      </span>
    </li>
  );
}

/** The between-turns interstitial: a big flip card revealing the word, with per-player deltas counting up. */
export function RevealCard({ word, deltas, you }: RevealCardProps) {
  return (
    <div className="dz-reveal view-enter">
      <div className="dz-reveal__card">
        <p className="dz-reveal__tagline">{REVEAL_TAGLINE}</p>
        <div className="dz-reveal__word" data-testid="draw-reveal-word">
          {word}
        </div>
      </div>
      {deltas.length > 0 && (
        <ol className="dz-reveal__deltas">
          {deltas.map((d) => (
            <DeltaRow key={d.playerId} entry={d} isYou={d.playerId === you} />
          ))}
        </ol>
      )}
    </div>
  );
}
