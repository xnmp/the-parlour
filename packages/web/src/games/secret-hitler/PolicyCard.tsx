import type { Policy } from '@parlour/games/secret-hitler/engine.js';

/** A single policy tile — face (liberal/fascist) or face-down back. Reused in
 * hands, the track slots and the discard/deck counters so the whole game
 * reads as one deck of physical cards. */

interface PolicyCardProps {
  policy: Policy | 'back';
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
  label?: string;
}

export function PolicyCard({
  policy,
  size = 'md',
  interactive = false,
  disabled = false,
  onClick,
  testId,
  label,
}: PolicyCardProps) {
  const face = policy === 'back' ? 'back' : policy;
  const cls = ['sh-card', `sh-card--${size}`, `sh-card--${face}`, interactive && 'sh-card--interactive']
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <span className="sh-card__emblem" aria-hidden="true">
        {policy === 'liberal' && (
          <svg viewBox="0 0 24 24" width="100%" height="100%">
            <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v13" />
              <path d="M12 5c-2.5 1-5 1-6-1 0 3 2 5 6 4" />
              <path d="M12 5c2.5 1 5 1 6-1 0 3-2 5-6 4" />
              <path d="M8 20h8" />
            </g>
          </svg>
        )}
        {policy === 'fascist' && (
          <svg viewBox="0 0 24 24" width="100%" height="100%">
            <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 4l7 3.5v4c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5v-4z" />
              <path d="M9 12l2 2 4-4" />
            </g>
          </svg>
        )}
        {policy === 'back' && (
          <svg viewBox="0 0 24 24" width="100%" height="100%">
            <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="7" />
              <circle cx="12" cy="12" r="2.6" />
            </g>
          </svg>
        )}
      </span>
      <span className="sh-card__label">
        {policy === 'liberal' ? 'Liberal' : policy === 'fascist' ? 'Fascist' : label ?? 'Policy'}
      </span>
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        className={cls}
        onClick={onClick}
        disabled={disabled}
        data-testid={testId}
        data-policy={policy}
        aria-label={`Policy: ${policy === 'back' ? 'face down' : policy}`}
      >
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} data-testid={testId} data-policy={policy} aria-hidden={policy === 'back' || undefined}>
      {inner}
    </div>
  );
}
