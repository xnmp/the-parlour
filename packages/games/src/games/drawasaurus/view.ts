import type { GameStatus, PlayerId } from '@parlour/shared';
import { TOTAL_ROUNDS } from './constants.js';
import { buildHintMask } from './hints.js';
import { requireDrawer } from './selectors.js';
import type { DeltaEntry, ScoreEntry, State, View } from './types.js';

function nameOf(state: State, id: PlayerId): string {
  return state.players.find((p) => p.id === id)?.name ?? id;
}

/** Redacts `state` for one viewer. See docs/games/drawasaurus.md "State / View / Events". */
export function buildView(state: State, viewer: PlayerId | null): View {
  const drawer = requireDrawer(state);
  const isDrawer = viewer !== null && viewer === drawer.id;
  const wordVisible = isDrawer || state.phase === 'reveal' || state.phase === 'ended';

  const scores: ScoreEntry[] = state.players
    .map((p) => ({ playerId: p.id, name: p.name, score: state.scores[p.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);

  const guessedBy = Object.keys(state.guessedBy).map((id) => nameOf(state, id));

  const hintMask = state.word !== null ? buildHintMask(state.word, state.hintIndices) : null;

  const turnDeltas: readonly DeltaEntry[] | null =
    state.phase === 'reveal' && state.turnDeltas !== null
      ? Object.entries(state.turnDeltas).map(([id, delta]) => ({
          playerId: id,
          name: nameOf(state, id),
          delta,
        }))
      : null;

  const youGuessedIt = viewer !== null && viewer in state.guessedBy;
  const yourPoints = viewer !== null ? (state.turnDeltas?.[viewer] ?? state.guessedBy[viewer] ?? 0) : 0;

  return {
    phase: state.phase,
    round: state.round,
    totalRounds: TOTAL_ROUNDS,
    drawer: drawer.id,
    deadline: state.deadline,
    ops: state.ops,
    scores,
    guessedBy,
    hintMask,
    word: wordVisible ? state.word : null,
    wordChoices: isDrawer && state.phase === 'choosing' ? state.wordChoices : null,
    youGuessedIt,
    yourPoints,
    turnDeltas,
  };
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/**
 * Winners = highest cumulative score; ties share the win. While the podium
 * linger deadline is still set the match stays 'active' — reporting ended
 * makes the shell tear the game UI down on the very frame the podium first
 * renders (see turn.ts's endMatchOrAdvance/tick).
 */
export function computeStatus(state: State): GameStatus {
  if (state.phase !== 'ended' || state.deadline !== null) return { phase: 'active' };

  const max = Math.max(...state.players.map((p) => state.scores[p.id] ?? 0));
  const winners = state.players.filter((p) => (state.scores[p.id] ?? 0) === max).map((p) => p.id);
  const names = winners.map((id) => nameOf(state, id));
  const summary =
    winners.length === 1
      ? `${names[0]} wins with ${max} points.`
      : `${joinNames(names)} tie at ${max} points.`;

  return { phase: 'ended', winners, summary };
}
