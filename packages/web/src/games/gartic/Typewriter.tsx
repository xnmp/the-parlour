import { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from './useReducedMotion';

const MS_PER_CHAR = 28;
const MIN_MS = 260;
const MAX_MS = 1400;

interface TypewriterProps {
  text: string;
  /** True while this item is the freshly-revealed one; plays the type-in once. */
  active: boolean;
}

/** Types `text` in one character at a time when freshly revealed; otherwise static. */
export function Typewriter({ text, active }: TypewriterProps) {
  const reducedMotion = usePrefersReducedMotion();
  const animate = active && !reducedMotion && text.length > 0;
  const [shown, setShown] = useState(() => (animate ? 0 : text.length));

  // No longer the fresh item (or motion is reduced) — settle to the full
  // line instantly rather than leaving a half-typed fragment on screen.
  if (!animate && shown < text.length) {
    setShown(text.length);
  }

  useEffect(() => {
    if (!animate) return;
    const totalMs = Math.min(MAX_MS, Math.max(MIN_MS, text.length * MS_PER_CHAR));
    const stepMs = totalMs / text.length;
    const id = setInterval(() => {
      setShown((s) => {
        if (s >= text.length) {
          clearInterval(id);
          return s;
        }
        return s + 1;
      });
    }, stepMs);
    return () => clearInterval(id);
    // Intentionally runs once at mount: this instance owns one item's
    // one-time reveal timeline, keyed by the parent's item index.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <p className="gartic-type">
      {text.slice(0, shown)}
      {shown < text.length && <span className="gartic-type__caret" aria-hidden="true" />}
    </p>
  );
}
