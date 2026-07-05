interface TimerProps {
  seconds: number;
}

/** Tabular-numeral countdown pill; turns urgent (coral, gentle shake) under 10s. */
export function Timer({ seconds }: TimerProps) {
  const urgent = seconds > 0 && seconds <= 10;
  return (
    <div
      className={`dz-timer ${urgent ? 'dz-timer--urgent' : ''}`}
      data-testid="draw-timer"
      aria-label={`${seconds} second${seconds === 1 ? '' : 's'} left`}
    >
      <span className="dz-timer__num mono oldstyle">{seconds}</span>
      <span className="dz-timer__unit">s</span>
    </div>
  );
}
