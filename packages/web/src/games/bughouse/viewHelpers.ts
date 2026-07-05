import type { BoardView, View } from '@parlour/games/bughouse/engine.js';

/**
 * Small pure functions that turn a `View` into presentation facts: seat
 * colors, board orientation, team/matchup copy, per-board turn copy, and the
 * end-of-match banner text. Kept out of the component so they're trivially
 * unit-testable and so `Bughouse.tsx` stays about wiring, not wording.
 */

type TeamId = View['players'][number]['team'];

/** The colour seat `seat` plays, found by locating them on either board. */
export function seatColor(view: View, seat: number): 'w' | 'b' {
  for (const b of view.boards) {
    if (b.white.seat === seat) return 'w';
    if (b.black.seat === seat) return 'b';
  }
  return 'w'; // unreachable for a valid 4-seat view
}

/**
 * Which colour sits at the bottom of board `boardIdx`. Your own board is
 * oriented with you at the bottom; your partner's board is oriented with
 * *them* at the bottom (their colour, always the opposite of yours).
 * Spectators get the plain, unflipped orientation on both boards.
 */
export function boardOrientation(boardIdx: 0 | 1, view: View): 'w' | 'b' {
  if (view.yourBoard != null && view.yourColor != null) {
    const yourIdx = (view.yourBoard - 1) as 0 | 1;
    if (boardIdx === yourIdx) return view.yourColor;
    return view.yourColor === 'w' ? 'b' : 'w';
  }
  return 'w';
}

export function teamOf(view: View, seat: number): TeamId | undefined {
  return view.players.find((p) => p.seat === seat)?.team;
}

/** "Alice & Bob" for a team; falls back to "Team A" if names are somehow missing. */
export function teamLabel(view: View, team: TeamId): string {
  const names = view.players.filter((p) => p.team === team).map((p) => p.name);
  return names.length > 0 ? names.join(' & ') : `Team ${team}`;
}

/** "You & Partner vs Opponent & Opponent" for players; team-vs-team names for spectators. */
export function matchupLine(view: View): string {
  if (view.yourSeat != null && view.partnerName != null) {
    const yourTeam = teamOf(view, view.yourSeat);
    const opponents = view.players.filter((p) => p.team !== yourTeam).map((p) => p.name);
    return `You & ${view.partnerName} vs ${opponents.join(' & ') || 'the other table'}`;
  }
  return `${teamLabel(view, 'A')} vs ${teamLabel(view, 'B')}`;
}

/** In-voice status line for one board's turn indicator. */
export function turnCopy(board: BoardView, isYourBoard: boolean, yourColor: 'w' | 'b' | null): string {
  if (board.frozen) return 'Frozen — no moves left on this board.';
  const toMove = board.turn === 'w' ? board.white.name : board.black.name;
  if (isYourBoard && yourColor != null && board.turn === yourColor) return 'Your move.';
  if (isYourBoard) return `Waiting on ${toMove}…`;
  return `${toMove} to move.`;
}

/** The end-of-match banner copy, or null while the match is still running. */
export function resultCopy(view: View): { headline: string; detail: string } | null {
  const r = view.result;
  if (!r) return null;
  if (r.kind === 'draw') {
    return { headline: 'A draw, oddly enough.', detail: 'Both boards ground to a stalemate.' };
  }
  const losingTeam: TeamId = r.winningTeam === 'A' ? 'B' : 'A';
  const winners = teamLabel(view, r.winningTeam);
  const losers = teamLabel(view, losingTeam);
  if (r.kind === 'checkmate') {
    return {
      headline: `${winners} win!`,
      detail: `Checkmate on Board ${r.board} — ${losers} are down and out.`,
    };
  }
  return { headline: `${winners} win!`, detail: `${losers} resigned.` };
}
