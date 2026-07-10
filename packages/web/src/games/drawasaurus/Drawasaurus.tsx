import { useEffect } from 'react';
import type { Action, View } from '@parlour/games/drawasaurus/engine.js';
import { useCountdown } from '../../hooks/useCountdown';
import { useAmbient } from '../../lib/ambient';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { drawerIsChoosingCopy, PHASE_LABEL, SPECTATOR_NOTE, YOURE_DRAWING } from './copy';
import './Drawasaurus.css';
import { DrawStage } from './DrawStage';
import { EndedPodium } from './EndedPodium';
import { GuessBox } from './GuessBox';
import { HintMask } from './HintMask';
import { RevealCard } from './RevealCard';
import { ScoreRail } from './ScoreRail';
import { Timer } from './Timer';
import { WordChoices } from './WordChoices';

/**
 * Drawasaurus owns its whole table: the shell hides its chat panel for this
 * game (`hideShellChat`) because guesses ARE chat messages, routed through
 * the engine — see the registry doc comment and `GuessBox`. The engine's
 * view/action types are the only "opaque" boundary; everything below this
 * line is strongly typed against them.
 */
export default function Drawasaurus(raw: GameUIProps) {
  const view = raw.view as View;
  const { you, players, onEvent, sendChat, chat } = raw;
  const send = (action: Action): void => raw.send(action);

  // Paper-grain mood behind the canvas — always on while the game is in play.
  useAmbient('sketch');

  const seconds = useCountdown(view.deadline);
  const isDrawer = you !== null && you === view.drawer;
  const isSpectator = you === null;
  const drawerName = players.find((p) => p.id === view.drawer)?.name ?? 'The artist';
  // Keys the drawing/reveal turn subtrees so their local op logs and
  // count-up animations reset for free on a new turn — no effect needed.
  const turnKey = `${view.round}-${view.drawer}`;

  // Phase-transition cues. The shell already fires the match-ending
  // fanfare/confetti (connection.ts's `gameEnded` handling), so 'ended' is
  // deliberately not duplicated here.
  useEffect(
    () =>
      onEvent((e) => {
        if (e.type !== 'phase') return;
        if (e.phase === 'drawing') playSound('tap');
        else if (e.phase === 'reveal') playSound('chime');
      }),
    [onEvent],
  );

  const ended = view.phase === 'ended';

  return (
    <div className="dz view-enter">
      {!ended && (
        <header className="dz-header">
          <div className="dz-header__round oldstyle">
            Round {view.round} of {view.totalRounds}
          </div>
          <div className="dz-header__phase" data-testid="draw-phase">
            {PHASE_LABEL[view.phase]}
          </div>

          {view.phase === 'drawing' &&
            (isDrawer ? (
              <div className="dz-header__word-badge">
                <span className="dz-header__badge">{YOURE_DRAWING}</span>
                <span className="dz-header__word">{view.word}</span>
              </div>
            ) : (
              view.hintMask !== null && <HintMask mask={view.hintMask} />
            ))}

          {view.phase === 'drawing' && <Timer seconds={seconds} />}
        </header>
      )}

      {isSpectator && !ended && <p className="dz-note">{SPECTATOR_NOTE}</p>}

      <div className="dz-layout">
        <main className="dz-main">
          {view.phase === 'choosing' &&
            (isDrawer && view.wordChoices ? (
              <WordChoices choices={view.wordChoices} seconds={seconds} send={send} />
            ) : (
              <p className="dz-waiting view-enter">{drawerIsChoosingCopy(drawerName)}</p>
            ))}

          {view.phase === 'drawing' && (
            <DrawStage key={turnKey} isDrawer={isDrawer} ops={view.ops} send={send} onEvent={onEvent} />
          )}

          {view.phase === 'reveal' && view.word !== null && (
            <RevealCard key={turnKey} word={view.word} deltas={view.turnDeltas ?? []} you={you} />
          )}

          {ended && <EndedPodium scores={view.scores} you={you} />}
        </main>

        <aside className="dz-rail">
          {!ended && <ScoreRail scores={view.scores} you={you} onEvent={onEvent} />}
          <GuessBox
            chat={chat}
            sendChat={sendChat}
            onEvent={onEvent}
            you={you}
            phase={view.phase}
            isDrawer={isDrawer}
            youGuessedIt={view.youGuessedIt}
          />
        </aside>
      </div>
    </div>
  );
}
