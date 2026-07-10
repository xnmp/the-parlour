import { useEffect, useRef, useState } from 'react';
import type { Role } from '@parlour/games/werewolf/types.js';
import { Mark } from '../../components/Mark';
import { playSound } from '../../lib/sound';
import { ROLE_COPY, RoleGlyph } from './roleCopy';
import './RoleCard.css';

interface RoleCardProps {
  /** null for spectators — nobody dealt them a card. */
  role: Role | null;
  alive: boolean;
}

/**
 * Your role card. Flip-to-peek: starts face down (a house-mark back, so a
 * shoulder-surfer sees nothing) and flips in 3D on tap; tap again to hide it.
 * Both faces are always in the DOM (only rotated away), so the role text is
 * present for assistive tech / testing regardless of the visual flip state.
 */
export function RoleCard({ role, alive }: RoleCardProps) {
  const [revealed, setRevealed] = useState(false);

  // One-time "your card has been dealt" beat: the instant `role` first
  // becomes known (mount-with-role, or the null→known transition once the
  // game assigns one), settle-pulse the card and play a paper-flick cue.
  // Latched on a ref rather than diffed against the previous role so it
  // fires exactly once per mount, however many times this re-renders.
  const dealtRef = useRef(false);
  const [justDealt, setJustDealt] = useState(false);
  useEffect(() => {
    if (role !== null && !dealtRef.current) {
      dealtRef.current = true;
      setJustDealt(true);
      playSound('flip');
    }
  }, [role]);

  if (!role) {
    return (
      <div className="role-card role-card--empty" data-testid="werewolf-role">
        <p className="role-card__empty-text">
          You're watching from the bench — no card is dealt to a spectator.
        </p>
      </div>
    );
  }

  const copy = ROLE_COPY[role];
  const action = revealed ? 'hide' : 'peek at';

  return (
    <button
      type="button"
      className={`role-card ${revealed ? 'role-card--revealed' : ''} ${!alive ? 'role-card--dead' : ''} ${justDealt ? 'role-card--dealt' : ''}`}
      onClick={() => setRevealed((r) => !r)}
      aria-pressed={revealed}
      data-testid="werewolf-role"
      data-role={role}
    >
      <span className="sr-only">
        Your role is {copy.label}. Tap to {action} your card.
      </span>
      <span className="role-card__inner" aria-hidden="true">
        <span className="role-card__face role-card__face--back">
          <Mark size={30} />
          <span className="role-card__back-label">Your card</span>
          <span className="role-card__back-hint">tap to peek</span>
        </span>
        <span className="role-card__face role-card__face--front">
          <RoleGlyph role={role} size={30} className="role-card__glyph" />
          <span className="role-card__label">{copy.label}</span>
          <span className="role-card__tagline">{copy.tagline}</span>
          {!alive && <span className="role-card__dead-tag">deceased</span>}
        </span>
      </span>
    </button>
  );
}
