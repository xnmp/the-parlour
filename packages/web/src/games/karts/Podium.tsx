import type { View } from '@parlour/games/karts/engine.js';
import { KART_COLORS } from './sprites.js';

function fmt(ms: number | null): string {
  if (ms === null) return 'DNF';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor((ms % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${t}`;
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

/** Full-race results, shown over the finale beat and kept for the teardown. */
export function Podium({ view, you }: { view: View; you: string | null }) {
  const order = [...view.karts].sort((a, b) => a.place - b.place);
  const winner = order[0];
  return (
    <div className="karts__podium view-enter" data-testid="karts-podium">
      <p className="karts__podium-title">
        {winner ? `${winner.name} takes the chequered flag` : 'Race over'}
      </p>
      <ol className="karts__podium-list">
        {order.map((k) => (
          <li
            key={k.id}
            className={`karts__podium-row${k.id === you ? ' karts__podium-row--you' : ''}${
              k.place <= 3 ? ` karts__podium-row--p${k.place}` : ''
            }`}
            data-testid={`karts-result-${k.id}`}
          >
            <span className="karts__podium-place">{ORDINAL[k.place - 1] ?? `${k.place}th`}</span>
            <span
              className="karts__podium-dot"
              style={{ background: KART_COLORS[k.seat % KART_COLORS.length]!.body }}
            />
            <span className="karts__podium-name">
              {k.name}
              {k.id === you ? ' (you)' : ''}
            </span>
            <span className="karts__podium-time">{k.dnf ? 'DNF' : fmt(k.finishMs)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
