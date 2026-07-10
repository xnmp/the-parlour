import { useEffect } from 'react';
import type { Action, View } from '@parlour/games/gartic/engine.js';
import type { GameUIProps } from '../registry';
import './Gartic.css';
import { PHASE_LABEL } from './copy';
import { DescribePhase } from './DescribePhase';
import { DrawPhase } from './DrawPhase';
import { EndedPhase } from './EndedPhase';
import { useAmbient } from '../../lib/ambient';
import { playSound } from '../../lib/sound';
import { RevealPhase } from './RevealPhase';
import { WritePhase } from './WritePhase';

/**
 * Gartic Phone — the shell hands us an opaque `GameUIProps`; the actual view
 * and action shapes come from the gartic engine (see docs/games/gartic.md).
 * `view`/`send` are narrowed/wrapped once here so every phase component below
 * works with the real, specific types.
 */
export default function Gartic(props: GameUIProps) {
  const { you, players, onEvent } = props;
  const view = props.view as View;
  const send = (action: Action): void => props.send(action);

  // Paper-grain mood behind the canvas — always on while the game is in play.
  useAmbient('sketch');

  // Client chimes on server-driven phase/reveal-step events (subscription —
  // a genuine external event source, not state derived from props).
  useEffect(
    () =>
      onEvent((e) => {
        if (e.type === 'phase') playSound('chime');
        else if (e.type === 'revealStep') playSound('tap');
      }),
    [onEvent],
  );

  const phase = view.phase;
  useEffect(() => {
    if (phase === 'ended') playSound('fanfare');
  }, [phase]);

  const roundNote =
    view.phase === 'write'
      ? 'Opening lines'
      : view.phase === 'draw' || view.phase === 'describe'
        ? `Pass ${view.round} of ${Math.max(players.length - 1, 1)}`
        : null;

  return (
    <div className="gartic">
      <div className="gartic-banner">
        <span className="gartic-banner__phase" data-testid="gartic-phase">
          {PHASE_LABEL[view.phase]}
        </span>
        {roundNote && <span className="gartic-banner__round mono">{roundNote}</span>}
      </div>

      {view.phase === 'write' && <WritePhase view={view} send={send} you={you} players={players} />}
      {view.phase === 'draw' && <DrawPhase view={view} send={send} you={you} players={players} />}
      {view.phase === 'describe' && <DescribePhase view={view} send={send} you={you} players={players} />}
      {view.phase === 'reveal' && <RevealPhase view={view} send={send} you={you} players={players} />}
      {view.phase === 'ended' && <EndedPhase view={view} send={send} you={you} players={players} />}
    </div>
  );
}
