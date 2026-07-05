import { TIME_FLASH } from './copy';

interface TimeFlashProps {
  show: boolean;
}

/** Gentle, transient "time's up" acknowledgment for timeout auto-submits. */
export function TimeFlash({ show }: TimeFlashProps) {
  if (!show) return null;
  return (
    <div className="gartic-flash view-enter" role="status">
      <span className="gartic-flash__mark" aria-hidden="true">
        ⏰
      </span>
      {TIME_FLASH}
    </div>
  );
}
