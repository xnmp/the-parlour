import { useEffect, useState } from 'react';

/**
 * Whole seconds remaining until `deadlineTs` (ms epoch), re-rendering at ~4Hz.
 * Returns 0 when there is no deadline or it has passed. The interval is a
 * genuine external clock; the derived seconds are computed during render.
 */
export function useCountdown(deadlineTs: number | null | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadlineTs == null) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [deadlineTs]);

  if (deadlineTs == null) return 0;
  return Math.max(0, Math.ceil((deadlineTs - now) / 1000));
}
