import { useEffect, useRef } from 'react';
import type { Action, View } from '@parlour/games/werewolf/engine.js';
import { useAmbient } from '../../lib/ambient';
import { playSound } from '../../lib/sound';
import type { GameUIProps } from '../registry';
import { Chronicle } from './Chronicle';
import { DayPanel } from './DayPanel';
import { buildRoster, soundForLogText } from './logic';
import { NightPanel } from './NightPanel';
import { PhaseBanner } from './PhaseBanner';
import { RoleCard } from './RoleCard';
import { SeerJournal } from './SeerJournal';
import './Werewolf.css';
import { WinScreen } from './WinScreen';

/**
 * Werewolf's real UI. The registry (packages/web/src/games/registry.tsx)
 * types every game's props as the opaque `GameUIProps` (view: unknown) so it
 * can lazy-load games it knows nothing about; this module is the one place
 * that knows `view`/`send` are actually this game's `View`/`Action` — see
 * packages/games/src/games/werewolf/{engine,types}.ts and
 * docs/games/werewolf.md for the contract.
 */
export default function Werewolf(props: GameUIProps) {
  const view = props.view as View;
  const send = props.send as (action: Action) => void;
  const { you, players } = props;

  const roster = buildRoster(players, view.players);
  const youEntry = you !== null ? roster.find((r) => r.id === you) : undefined;
  const alive = youEntry?.alive ?? false;
  const role = view.you?.role ?? null;
  const canAct = you !== null && alive && view.phase !== 'ended';

  // The whole table slips into a moonlit village while night falls.
  useAmbient(view.phase === 'night' ? 'night' : null);

  // Narration-driven sound cues. Lines already on screen at mount are
  // skipped (the shell plays its own `gameStarted` chime); wins are handled
  // by logic.soundForLogText returning null, since the shell's `gameEnded`
  // handler already fires a fanfare + confetti for the same moment.
  const seenLogLength = useRef(view.log.length);
  useEffect(() => {
    const from = seenLogLength.current;
    seenLogLength.current = view.log.length;
    for (let i = from; i < view.log.length; i++) {
      const text = view.log[i]?.text;
      const sound = text ? soundForLogText(text) : null;
      if (sound) playSound(sound);
    }
  }, [view.log]);

  return (
    <div className="ww view-enter" data-phase={view.phase}>
      <PhaseBanner phase={view.phase} round={view.round} deadline={view.deadline} />

      <div className="ww__layout">
        <div className="ww__stage">
          {view.phase === 'ended' ? (
            view.winner ? (
              <WinScreen winner={view.winner} roster={roster} youId={you} />
            ) : (
              <p className="ww__stalemate">The tale ends, but no victor is recorded.</p>
            )
          ) : view.phase === 'night' ? (
            <NightPanel
              role={role}
              alive={alive}
              round={view.round}
              roster={roster}
              youId={you}
              fellowWolves={view.you?.fellowWolves}
              seerFindings={view.you?.seerFindings}
              secretRoles={view.you?.allRoles}
              log={view.log}
              send={send}
            />
          ) : (
            <DayPanel
              roster={roster}
              youId={you}
              canVote={canAct}
              myVote={you !== null ? view.votes[you] : undefined}
              votes={view.votes}
              fellowWolves={view.you?.fellowWolves}
              secretRoles={view.you?.allRoles}
              log={view.log}
              send={send}
            />
          )}
        </div>

        <aside className="ww__aside">
          <RoleCard role={role} alive={alive} />
          {role === 'seer' && <SeerJournal findings={view.you?.seerFindings ?? []} roster={roster} />}
          <Chronicle log={view.log} />
        </aside>
      </div>
    </div>
  );
}
