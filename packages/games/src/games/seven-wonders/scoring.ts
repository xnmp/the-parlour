/**
 * Final scoring, in official category order: military, treasury, wonders,
 * civilian (blue), scientific, commercial (yellow end-VP), guilds. Science
 * wildcards (Babylon stage 2, Scientists' Guild) are optimised by brute force.
 */

import type { PlayerId } from '@parlour/shared';
import type { CardColor } from './cards.js';
import { cardDef } from './cards.js';
import { WONDERS } from './wonders.js';
import { bestScienceScore, type ScienceCounts } from './science.js';
import type { ScoreBreakdown, State } from './types.js';

export function leftIndex(i: number, n: number): number {
  return (i + 1) % n;
}
export function rightIndex(i: number, n: number): number {
  return (i - 1 + n) % n;
}

export function countColor(city: readonly string[], color: CardColor): number {
  let c = 0;
  for (const name of city) if (cardDef(name).color === color) c += 1;
  return c;
}

/** Total shields: red cards plus Rhodos stage 2 (+2). */
export function shieldsOf(state: State, i: number): number {
  let s = 0;
  for (const name of state.cities[i]!) s += cardDef(name).shields ?? 0;
  const w = state.wonders[i]!;
  if (w.boardId === 'rhodos' && w.stagesBuilt >= 2) s += 2;
  return s;
}

export function scienceCounts(city: readonly string[]): ScienceCounts {
  const counts: ScienceCounts = { compass: 0, gear: 0, tablet: 0 };
  for (const name of city) {
    const sym = cardDef(name).science;
    if (sym) counts[sym] += 1;
  }
  return counts;
}

export function scienceWildcards(state: State, i: number): number {
  let wild = 0;
  const w = state.wonders[i]!;
  if (w.boardId === 'babylon' && w.stagesBuilt >= 2) wild += 1;
  for (const name of state.cities[i]!) {
    const g = cardDef(name).guild;
    if (g?.kind === 'scienceWildcard') wild += 1;
  }
  return wild;
}

function wonderVP(state: State, i: number): number {
  const w = state.wonders[i]!;
  const stages = WONDERS[w.boardId].stages;
  let vp = 0;
  for (let s = 0; s < w.stagesBuilt; s++) {
    const eff = stages[s]!.effect;
    if (eff.kind === 'vp') vp += eff.vp;
  }
  return vp;
}

function civilianVP(state: State, i: number): number {
  let vp = 0;
  for (const name of state.cities[i]!) vp += cardDef(name).vp ?? 0;
  return vp;
}

/** Commercial (yellow) end-game VP: Haven/Lighthouse/Chamber/Arena. */
function commercialVP(state: State, i: number): number {
  let vp = 0;
  const w = state.wonders[i]!;
  for (const name of state.cities[i]!) {
    const com = cardDef(name).commercial;
    if (!com || com.vpPer === 0) continue;
    let count: number;
    switch (com.target) {
      case 'wonderStage':
        count = w.stagesBuilt;
        break;
      default:
        count = countColor(state.cities[i]!, com.target);
    }
    vp += com.vpPer * count;
  }
  return vp;
}

function guildVP(state: State, i: number): number {
  const n = state.players.length;
  const li = leftIndex(i, n);
  const ri = rightIndex(i, n);
  let vp = 0;
  for (const name of state.cities[i]!) {
    const g = cardDef(name).guild;
    if (!g) continue;
    switch (g.kind) {
      case 'perColor': {
        let count = 0;
        if (g.scope === 'self' || g.scope === 'selfAndNeighbors') count += countColor(state.cities[i]!, g.color);
        if (g.scope === 'neighbors' || g.scope === 'selfAndNeighbors') {
          count += countColor(state.cities[li]!, g.color) + countColor(state.cities[ri]!, g.color);
        }
        vp += g.vpPer * count;
        break;
      }
      case 'perWonderStage': {
        const count = state.wonders[i]!.stagesBuilt + state.wonders[li]!.stagesBuilt + state.wonders[ri]!.stagesBuilt;
        vp += g.vpPer * count;
        break;
      }
      case 'perDefeatToken': {
        vp += g.vpPer * (state.militaryLosses[li]! + state.militaryLosses[ri]!);
        break;
      }
      case 'shipowners': {
        let count = 0;
        for (const own of state.cities[i]!) {
          const color = cardDef(own).color;
          if (color === 'brown' || color === 'gray' || color === 'purple') count += 1;
        }
        vp += count;
        break;
      }
      case 'scienceWildcard':
        break; // contributes a wildcard, not direct VP
    }
  }
  return vp;
}

export function computeScores(state: State): ScoreBreakdown[] {
  return state.players.map((p, i) => {
    const military = state.militaryWins[i]! - state.militaryLosses[i]!;
    const coins = state.coins[i]!;
    const treasury = Math.floor(coins / 3);
    const wonders = wonderVP(state, i);
    const civilian = civilianVP(state, i);
    const scientific = bestScienceScore(scienceCounts(state.cities[i]!), scienceWildcards(state, i));
    const commercial = commercialVP(state, i);
    const guilds = guildVP(state, i);
    const total = military + treasury + wonders + civilian + scientific + commercial + guilds;
    return { player: p.id, military, treasury, wonders, civilian, scientific, commercial, guilds, total, coins };
  });
}

/** Winner: highest total, tie → most coins, still tied → shared. */
export function computeWinners(
  scores: readonly ScoreBreakdown[],
  players: State['players'],
): { winners: PlayerId[]; summary: string } {
  let best: ScoreBreakdown | null = null;
  for (const s of scores) {
    if (best === null || s.total > best.total || (s.total === best.total && s.coins > best.coins)) {
      best = s;
    }
  }
  const top = best!;
  const winners = scores
    .filter((s) => s.total === top.total && s.coins === top.coins)
    .map((s) => s.player);
  const nameOf = (id: PlayerId): string => players.find((p) => p.id === id)?.name ?? id;
  const names = winners.map(nameOf);
  const summary =
    winners.length === 1
      ? `${names[0]} builds the greatest civilization — ${top.total} points`
      : `${names.join(' & ')} share the greatest civilization — ${top.total} points`;
  return { winners, summary };
}
