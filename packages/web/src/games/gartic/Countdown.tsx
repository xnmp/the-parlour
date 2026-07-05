interface CountdownProps {
  seconds: number;
}

/** Tabular-numeral countdown pill; turns urgent (coral, gentle shake) under 10s. */
export function Countdown({ seconds }: CountdownProps) {
  const urgent = seconds <= 10;
  return (
    <div
      className={`gartic-countdown ${urgent ? 'gartic-countdown--urgent' : ''}`}
      aria-label={`${seconds} second${seconds === 1 ? '' : 's'} left`}
    >
      <span className="gartic-countdown__num mono oldstyle">{seconds}</span>
      <span className="gartic-countdown__unit">s</span>
    </div>
  );
}
