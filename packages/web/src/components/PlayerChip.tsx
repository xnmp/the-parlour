import type { ReactNode } from 'react';
import { Coaster } from './Coaster';
import './PlayerChip.css';

interface PlayerChipProps {
  name: string;
  /** Draw the brass "you" ring. */
  isYou?: boolean;
  /** Pulse to mark whose turn it is. */
  active?: boolean;
  /** Dim to signal a disconnected / away member. */
  away?: boolean;
  /** Trailing content: host star, seat number, score, etc. */
  trailing?: ReactNode;
  /** Small line under the name. */
  note?: ReactNode;
  size?: number;
}

export function PlayerChip({
  name,
  isYou = false,
  active = false,
  away = false,
  trailing,
  note,
  size = 34,
}: PlayerChipProps) {
  const cls = [
    'chip',
    isYou && 'chip--you',
    active && 'chip--active',
    away && 'chip--away',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={cls}>
      <Coaster name={name} size={size} className="chip__coaster" />
      <span className="chip__body">
        <span className="chip__name">
          {name}
          {isYou && <span className="chip__you">you</span>}
        </span>
        {note != null && <span className="chip__note">{note}</span>}
      </span>
      {trailing != null && <span className="chip__trailing">{trailing}</span>}
    </div>
  );
}
