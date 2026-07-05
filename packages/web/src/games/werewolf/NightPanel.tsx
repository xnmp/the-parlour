import { useState, type ReactNode } from 'react';
import type { PlayerId } from '@parlour/shared';
import type { Action, LogEntry, Role, SeerFinding } from '@parlour/games/werewolf/types.js';
import type { RosterEntry } from './logic';
import { Village } from './Village';
import { ROLE_COPY } from './roleCopy';
import './NightPanel.css';

interface NightPanelProps {
  /** The viewer's own fixed role — still set for the dead (roles never
   * change), null only for spectators. */
  role: Role | null;
  alive: boolean;
  round: number;
  roster: RosterEntry[];
  youId: string | null;
  fellowWolves?: PlayerId[];
  seerFindings?: SeerFinding[];
  secretRoles?: Partial<Record<PlayerId, Role>>;
  log: LogEntry[];
  send: (action: Action) => void;
}

const VERB: Record<'wolf' | 'seer' | 'doctor', string> = {
  wolf: 'Mark',
  seer: 'Look',
  doctor: 'Protect',
};

/**
 * Night-phase action panel. Wolves/seer/doctor get a target button per
 * living player (fellow wolves and self included — the engine doesn't
 * forbid either); everyone else just watches the sleeping village.
 *
 * The engine's View never reports a wolf's or doctor's night submission
 * back (only the seer's finding is persisted), so "have I acted" for wolf
 * and doctor is tracked client-side, keyed to the round so it resets itself
 * every night without an effect.
 */
export function NightPanel({
  role,
  alive,
  round,
  roster,
  youId,
  fellowWolves,
  seerFindings,
  secretRoles,
  log,
  send,
}: NightPanelProps) {
  const [picked, setPicked] = useState<{ round: number; target: PlayerId } | null>(null);
  const localPick = picked && picked.round === round ? picked.target : null;
  // The seer's own pick is also confirmed server-side (the finding names the
  // target), so it survives a reconnect even though the local optimistic
  // state above doesn't; wolves/doctor have no such server echo (see the
  // doc comment above) and rely on the local pick alone.
  const seerFindingThisRound = role === 'seer' ? (seerFindings ?? []).find((f) => f.round === round) : undefined;
  const myPick = localPick ?? seerFindingThisRound?.target ?? null;

  const isActor = alive && (role === 'wolf' || role === 'seer' || role === 'doctor');
  const locked = myPick !== null;

  const renderExtra = isActor
    ? (entry: RosterEntry): ReactNode => {
        const mine = myPick === entry.id;
        const verb = VERB[role as 'wolf' | 'seer' | 'doctor'];
        return (
          <button
            type="button"
            className={`night-panel__target-btn ${mine ? 'night-panel__target-btn--mine' : ''}`}
            data-testid={`werewolf-night-target-${entry.id}`}
            disabled={locked}
            aria-pressed={mine}
            onClick={() => {
              setPicked({ round, target: entry.id });
              send({ type: 'nightAction', target: entry.id });
            }}
          >
            {mine ? `${verb}ed` : verb}
          </button>
        );
      }
    : undefined;

  const prompt = describePrompt({ role, alive, isActor, locked, myPick, roster });

  return (
    <div className="night-panel">
      <p className="night-panel__prompt">{prompt}</p>
      {role === 'wolf' && alive && (
        <p className="night-panel__hint">
          Confer with your pack in the chat — only wolves (and the dead) can hear you tonight.
        </p>
      )}
      <Village
        roster={roster}
        youId={youId}
        fellowWolves={fellowWolves}
        secretRoles={secretRoles}
        log={log}
        renderExtra={renderExtra}
      />
    </div>
  );
}

function describePrompt(args: {
  role: Role | null;
  alive: boolean;
  isActor: boolean;
  locked: boolean;
  myPick: PlayerId | null;
  roster: RosterEntry[];
}): string {
  const { role, alive, isActor, locked, myPick, roster } = args;
  if (role === null) return "You're watching from the bench.";
  if (!alive) return 'You are among the dead. Watch, and remember everything.';
  if (!isActor) return ROLE_COPY.villager.nightPrompt;
  if (locked) {
    const name = roster.find((r) => r.id === myPick)?.name;
    return name ? `You've chosen ${name}. The night carries on without you.` : 'Choice made. The night carries on.';
  }
  return ROLE_COPY[role].nightPrompt;
}
