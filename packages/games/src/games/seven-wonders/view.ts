/**
 * Per-viewer view construction. Redacts every other player's hand and all
 * unrevealed picks; annotates the viewer's own hand with affordability so the
 * UI needs no rules knowledge.
 */

import type { PlayerId } from '@parlour/shared';
import type { CardDef } from './cards.js';
import { cardDef } from './cards.js';
import { WONDERS } from './wonders.js';
import type { StageEffect } from './wonders.js';
import { scienceCounts, scienceWildcards, shieldsOf } from './scoring.js';
import {
  buildPayment,
  hasChainParent,
  isDuplicate,
  olympiaAvailable,
  passDirection,
  wonderPayment,
} from './resolve.js';
import type { HandCardView, PublicCard, PublicPlayer, State, View, WonderStageView } from './types.js';

function publicCard(def: CardDef): PublicCard {
  const card: PublicCard = {
    name: def.name,
    color: def.color,
    cost: { coins: def.cost.coins, resources: [...def.cost.resources] },
    chainTo: [...def.chainTo],
  };
  if (def.produces) card.produces = [...def.produces];
  if (def.choiceProduces) card.choiceProduces = [...def.choiceProduces];
  if (def.science) card.science = def.science;
  if (def.shields) card.shields = def.shields;
  if (def.vp) card.vp = def.vp;
  if (def.coins) card.coins = def.coins;
  return card;
}

function stageEffectLabel(eff: StageEffect): string {
  switch (eff.kind) {
    case 'vp':
      return `${eff.vp} VP`;
    case 'coins':
      return `+${eff.coins} coins`;
    case 'shields':
      return `+${eff.shields} shields`;
    case 'choiceRaw':
      return 'choose 1 raw';
    case 'scienceWildcard':
      return 'science wildcard';
    case 'discardBuild':
      return 'build from discard';
    case 'freeBuildPerAge':
      return 'free build 1/age';
  }
}

function publicPlayer(state: State, i: number): PublicPlayer {
  const seat = state.players[i]!;
  const w = state.wonders[i]!;
  const board = WONDERS[w.boardId];
  const stages: WonderStageView[] = board.stages.map((s, idx) => ({
    cost: [...s.cost],
    built: idx < w.stagesBuilt,
    effect: stageEffectLabel(s.effect),
  }));
  const sci = scienceCounts(state.cities[i]!);
  return {
    id: seat.id,
    name: seat.name,
    seat: seat.seat,
    coins: state.coins[i]!,
    city: [...state.cities[i]!],
    wonder: { id: w.boardId, name: board.name, start: board.start, stagesBuilt: w.stagesBuilt, stages },
    shields: shieldsOf(state, i),
    militaryVP: state.militaryWins[i]! - state.militaryLosses[i]!,
    defeatTokens: state.militaryLosses[i]!,
    science: { compass: sci.compass, gear: sci.gear, tablet: sci.tablet, wildcards: scienceWildcards(state, i) },
    hasSubmitted: state.picks[i] !== null,
  };
}

function handView(state: State, seat: number): HandCardView[] {
  const canWonder = wonderPayment(state, seat) !== null;
  return state.hands[seat]!.map((name, handIndex): HandCardView => {
    const def = cardDef(name);
    const dup = isDuplicate(state, seat, name);
    const chain = !dup && hasChainParent(state, seat, name);
    let buildCost = null as HandCardView['buildCost'];
    let canBuild = false;
    if (!dup) {
      if (chain) {
        buildCost = { bank: 0, toLeft: 0, toRight: 0 };
        canBuild = true;
      } else {
        buildCost = buildPayment(state, seat, name);
        canBuild = buildCost !== null;
      }
    }
    return { handIndex, card: publicCard(def), isDuplicate: dup, canBuild, canChain: chain, canWonder, buildCost };
  });
}

export function buildView(state: State, viewer: PlayerId | null): View {
  const seat = viewer === null ? -1 : state.players.findIndex((p) => p.id === viewer);

  let waitingOn: PlayerId[] = [];
  if (state.phase === 'pick') {
    waitingOn = state.players.filter((_, i) => state.picks[i] === null).map((p) => p.id);
  } else if (state.phase === 'halikarnassos' && state.pendingHalikarnassos !== null) {
    waitingOn = [state.players[state.pendingHalikarnassos]!.id];
  }

  const hand = seat >= 0 && state.hands[seat]!.length > 0 ? handView(state, seat) : null;

  const pickState = seat >= 0 ? state.picks[seat] : null;
  const pick = pickState ? { handIndex: pickState.handIndex, use: pickState.use, olympia: pickState.olympia } : null;

  let halikarnassos: View['halikarnassos'] = null;
  if (state.phase === 'halikarnassos' && state.pendingHalikarnassos !== null) {
    const chooser = state.players[state.pendingHalikarnassos]!.id;
    halikarnassos = { chooser, discardPile: viewer === chooser ? [...state.discard] : [] };
  }

  return {
    you: viewer,
    age: state.age,
    turn: state.turn,
    phase: state.phase,
    passDirection: passDirection(state.age),
    players: state.players.map((_, i) => publicPlayer(state, i)),
    discardCount: state.discard.length,
    waitingOn,
    hand,
    pick,
    olympiaAvailable: seat >= 0 ? olympiaAvailable(state, seat) : false,
    halikarnassos,
    log: state.log,
    scores: state.scores,
    winners: state.winners,
    summary: state.summary,
  };
}
