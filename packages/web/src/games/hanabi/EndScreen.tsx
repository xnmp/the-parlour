import { useEffect, useRef } from 'react';
import type { View } from '@parlour/games/hanabi/engine.js';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Coaster } from '../../components/Coaster';
import { useAmbient } from '../../lib/ambient';
import { CardFace, CardOwnReveal } from './Card';
import { launchFirework, prefersReducedMotion } from './fireworks';
import { COLOR_HEX, fireworkVolley, isOtherCard } from './logic';

/**
 * How long the curtain call lingers before this client acknowledges the end
 * on the table's behalf. The engine keeps the match alive until some player
 * sends 'finish' (packages/games/src/games/hanabi/rules.ts) so the end
 * screen survives longer than one render — this timer is the safety net
 * that keeps an unattended table from lingering forever. The button is the
 * deliberate path.
 */
const AUTO_FINISH_MS = 15_000;

// Mirrors the engine's own six score bands (packages/games/src/games/hanabi/narration.ts)
// exactly, so this badge never contradicts the authoritative `view.summary` sentence below it.
function bandTone(score: number): 'coral' | 'neutral' | 'teal' | 'brass' {
  if (score <= 5) return 'coral';
  if (score <= 15) return 'neutral';
  if (score <= 20) return 'teal';
  return 'brass';
}

function bandWord(score: number): string {
  if (score >= 25) return 'Legendary';
  if (score >= 21) return 'Enthusiastic';
  if (score >= 16) return 'Pleased';
  if (score >= 11) return 'Seen better';
  if (score >= 6) return 'Polite applause';
  return 'The crowd boos';
}

interface EndScreenProps {
  view: View;
  /** Sends the 'finish' acknowledgment; null when the viewer is a spectator. */
  onFinish: (() => void) | null;
}

/** Curtain call: final score and band, then every hand laid out. */
export function EndScreen({ view, onFinish }: EndScreenProps) {
  const score = view.score;

  // The curtain call turns the whole room into a starry night sky behind the
  // volley, win or lose — cleared automatically on unmount by useAmbient.
  useAmbient('nightsky');

  // Read through a ref so the timer is armed exactly once on mount and a new
  // callback identity from the parent (an inline closure) never restarts it —
  // same pattern as Table.tsx's FireworkOverlay.
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  useEffect(() => {
    const t = setTimeout(() => onFinishRef.current?.(), AUTO_FINISH_MS);
    return () => clearTimeout(t);
  }, []);

  // The curtain-call finale: a staggered fireworks volley scaled to the
  // final score, launched once on mount. A genuine side effect (DOM canvas
  // overlays via launchFirework), not derived state, so one effect is
  // correct here. Skipped entirely under prefers-reduced-motion — not even
  // the per-burst glow fallback — since a whole-screen volley of glows would
  // itself be a lot of motion-adjacent noise for a screen that already has
  // one, per the design bar's "no volley under reduced motion" rule.
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || score <= 0 || prefersReducedMotion()) return;

    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const cleanups: Array<() => void> = [];

    for (const shot of fireworkVolley(score)) {
      timers.push(
        setTimeout(() => {
          if (cancelled) return;
          const anchor = document.createElement('div');
          anchor.className = 'hb-end__firework-anchor';
          anchor.style.left = `${shot.x * 100}%`;
          stage.appendChild(anchor);
          cleanups.push(launchFirework(anchor, COLOR_HEX[shot.color], () => anchor.remove()));
        }, shot.delayMs),
      );
    }

    return () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      for (const cleanup of cleanups) cleanup();
    };
  }, [score]);

  return (
    <div className="hb-end" data-testid="hanabi-result" role="status" aria-live="polite">
      <div className="hb-end__fireworks" ref={stageRef} aria-hidden="true" />
      <div className="hb-end__headline">
        <span className="hb-end__title">The show is over.</span>
        <Badge tone={bandTone(score)}>{bandWord(score)}</Badge>
      </div>
      <div className="hb-end__score oldstyle">{score}</div>
      <p className="hb-end__summary">{view.summary}</p>
      {onFinish && (
        <div className="hb-end__actions">
          <Button variant="brass" data-testid="hanabi-finish" onClick={onFinish}>
            Bring the curtain down
          </Button>
        </div>
      )}

      <div className="hb-end__hands">
        {view.hands.map((hand) => {
          const isOwn = hand.playerId === view.you;
          return (
            <div key={hand.playerId} className="hb-end__hand">
              <div className="hb-end__hand-header">
                <Coaster name={hand.playerName} size={22} />
                <span>{hand.playerName}</span>
                {isOwn && <span className="hb-hand__you">you</span>}
              </div>
              <div className="hb-hand__cards hb-hand__cards--end">
                {hand.cards.map((card, i) =>
                  isOtherCard(card) ? (
                    <CardFace key={i} playerId={hand.playerId} index={i} card={card} rippleKey={0} />
                  ) : card.revealed ? (
                    <CardOwnReveal key={i} index={i} knowledge={card.knowledge} revealed={card.revealed} />
                  ) : (
                    // Defensive fallback only — the engine always sets `revealed` once
                    // `view.ended` is true, which is the only time EndScreen renders.
                    <div key={i} className="hb-card hb-card--back hb-card--end-own">
                      <span className="hb-card__back-motif" aria-hidden="true" />
                      <span className="hb-card__rank oldstyle" aria-hidden="true">
                        {card.knowledge.rank ?? '?'}
                      </span>
                    </div>
                  ),
                )}
              </div>
              {isOwn && (
                <p className="hb-end__own-note">
                  Now that the show's over, you finally see your own hand — here's what you really had.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
