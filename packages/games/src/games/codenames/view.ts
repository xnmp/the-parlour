import type { GameStatus, PlayerId } from '@parlour/shared';
import { remainingCounts } from './rules.js';
import type { State, View, ViewCard } from './types.js';

export function buildView(state: State, viewer: PlayerId | null): View {
  const seat = viewer === null ? null : (state.seats.find((s) => s.id === viewer) ?? null);

  const cards: ViewCard[] = state.words.map((word, i) => ({
    word,
    color: state.revealed[i] ? (state.key[i] ?? null) : null,
  }));

  const view: View = {
    cards,
    seats: state.seats.map((s) => ({ id: s.id, name: s.name, team: s.team, role: s.role })),
    turn: state.turn,
    winner: state.winner,
    score: remainingCounts(state),
    yourRole: seat?.role ?? null,
    yourTeam: seat?.team ?? null,
  };

  if (seat?.role === 'spymaster') {
    view.key = [...state.key];
  }

  return view;
}

export function computeStatus(state: State): GameStatus {
  // A decided game stays 'active' (winner banner on screen) until the
  // post-win linger elapses and tick() marks it finished (WINNER_LINGER_MS).
  if (state.winner === null || !state.finished) {
    return { phase: 'active' };
  }
  const winner = state.winner;
  return {
    phase: 'ended',
    winners: state.seats.filter((s) => s.team === winner).map((s) => s.id),
    summary: state.summary ?? '',
  };
}
