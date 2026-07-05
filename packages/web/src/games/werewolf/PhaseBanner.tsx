import type { Phase } from '@parlour/games/werewolf/types.js';
import { useCountdown } from '../../hooks/useCountdown';
import './PhaseBanner.css';

interface PhaseBannerProps {
  phase: Phase;
  round: number;
  deadline: number;
}

const PHASE_COPY: Record<Phase, { title: string; caption: string }> = {
  night: { title: 'Night falls', caption: 'The village sleeps. Something moves in the dark.' },
  day: { title: 'The village convenes', caption: 'Speak carefully. Vote wisely.' },
  ended: { title: 'The tale is told', caption: 'Every secret is out.' },
};

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Phase + round + countdown, with a moon that fades in for the night — the
 * whole game surface shifts palette around this banner (see Werewolf.css). */
export function PhaseBanner({ phase, round, deadline }: PhaseBannerProps) {
  const seconds = useCountdown(phase === 'ended' ? null : deadline);
  const copy = PHASE_COPY[phase];
  const urgent = phase !== 'ended' && seconds > 0 && seconds <= 10;

  return (
    <div className="phase-banner" data-testid="werewolf-phase" data-phase={phase}>
      <div className="phase-banner__sky" aria-hidden="true">
        <svg className="phase-banner__moon" viewBox="0 0 48 48" width="52" height="52">
          <path
            d="M32 8a16 16 0 1 0 8 21 12 12 0 0 1-8-21z"
            fill="#f2ecd8"
            stroke="#d9d0ac"
            strokeWidth="1"
          />
        </svg>
      </div>
      <div className="phase-banner__body">
        <span className="phase-banner__round oldstyle">Round {round}</span>
        <h2 className="phase-banner__title">{copy.title}</h2>
        <p className="phase-banner__caption">{copy.caption}</p>
      </div>
      {phase !== 'ended' && (
        <div
          className={`phase-banner__clock mono ${urgent ? 'phase-banner__clock--urgent' : ''}`}
          role="timer"
          aria-label={`${seconds} seconds remaining`}
        >
          {formatClock(seconds)}
        </div>
      )}
    </div>
  );
}
