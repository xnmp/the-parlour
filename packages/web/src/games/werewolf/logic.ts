import type { PlayerId } from '@parlour/shared';
import type { LogEntry, PublicPlayerInfo } from '@parlour/games/werewolf/types.js';
import type { SoundName } from '../../lib/sound';

/**
 * Pure view-shaping helpers for the Werewolf UI. Kept dependency-free from
 * React so they're trivially unit-testable (see logic.test.ts).
 */

/** One player merged from the room roster (name/seat, from GameUIProps) and
 * the redacted game view (alive/role, from View.players). Sorted by seat so
 * the village layout is stable across renders and reconnects. */
export interface RosterEntry {
  id: PlayerId;
  name: string;
  seat: number;
  alive: boolean;
  role?: PublicPlayerInfo['role'];
}

export function buildRoster(
  players: { id: string; name: string; seat: number }[],
  viewPlayers: readonly PublicPlayerInfo[],
): RosterEntry[] {
  const bySeat = new Map(players.map((p) => [p.id, p]));
  return viewPlayers
    .map((vp) => {
      const seated = bySeat.get(vp.id);
      return { id: vp.id, name: seated?.name ?? vp.id, seat: seated?.seat ?? 0, alive: vp.alive, role: vp.role };
    })
    .sort((a, b) => a.seat - b.seat);
}

/** One candidate's share of the day vote. */
export interface VoteTally {
  target: PlayerId;
  count: number;
}

export interface VoteSummary {
  tallies: VoteTally[];
  abstain: number;
  totalVoters: number;
  maxCount: number;
}

/** Tallies public day votes into per-candidate counts (sorted by count desc,
 * then id, for a stable render order) plus the abstain count. */
export function tallyVotes(votes: Record<PlayerId, PlayerId | null>): VoteSummary {
  const counts = new Map<PlayerId, number>();
  let abstain = 0;
  let totalVoters = 0;
  for (const target of Object.values(votes)) {
    totalVoters += 1;
    if (target === null || target === undefined) {
      abstain += 1;
      continue;
    }
    counts.set(target, (counts.get(target) ?? 0) + 1);
  }
  const tallies = [...counts.entries()]
    .map(([target, count]) => ({ target, count }))
    .sort((a, b) => b.count - a.count || a.target.localeCompare(b.target));
  const maxCount = tallies.reduce((m, t) => Math.max(m, t.count), 0);
  return { tallies, abstain, totalVoters, maxCount };
}

export type DeathCause = 'wolves' | 'lynched' | 'unknown';

/** Infers why a player died by scanning the narration log for the line that
 * named them — the engine writes death lines as `${name} ...` (display
 * names, since the log is user-facing). A shared name prefix between two
 * players could at worst pick the wrong epitaph — cosmetic only; this
 * never affects gameplay. */
export function deathCause(log: readonly LogEntry[], name: string): DeathCause {
  for (let i = log.length - 1; i >= 0; i--) {
    const text = log[i]?.text ?? '';
    if (!text.startsWith(`${name} `)) continue;
    if (text.includes('found dead')) return 'wolves';
    if (text.includes('lynched')) return 'lynched';
  }
  return 'unknown';
}

/** Maps one narration line to a synth cue. Wins are deliberately excluded —
 * the shell already plays a fanfare + confetti on the `gameEnded` message,
 * and DESIGN-BAR forbids stacking two sounds within 80ms. */
export function soundForLogText(text: string): SoundName | null {
  if (text.endsWith('Wolves win.') || text.endsWith('village wins.')) return null;
  if (text.includes('found dead') || text.includes('lynched by the village')) return 'womp';
  if (text.startsWith('Night falls')) return 'tap';
  if (text.includes('village wakes') || text.includes('cannot agree')) return 'chime';
  return null;
}
