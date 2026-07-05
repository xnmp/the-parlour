import { Chess, DEFAULT_POSITION } from 'chess.js';
import { IllegalActionError } from '@parlour/shared';
import type { EngineCtx, GameEngine, GamePlayer, GameStatus, PlayerId } from '@parlour/shared';

// See docs/games/chess.md for the full spec.
//
// State is intentionally minimal and pure: it stores the position a match
// started from (`initialFen`) plus the SAN move history played on top of it.
// Every call reconstructs a fresh `Chess` instance by loading `initialFen`
// and replaying `history` — never a mutable instance held in state. This
// also happens to be required (not just stylistic): chess.js only tracks
// position-repetition counts for positions it has actually played through
// via `.move()`, so threefold repetition can only be detected by replaying
// the full history, not by loading the current FEN in isolation.

/** A seated player: seat 0 is white, seat 1 is black. */
interface SeatedPlayer {
  readonly id: PlayerId;
  readonly name: string;
  readonly seat: number;
}

export interface State {
  /** FEN of the position the match started from (usually the standard start). */
  readonly initialFen: string;
  /** SAN moves played since `initialFen`, in order. */
  readonly history: readonly string[];
  readonly players: readonly SeatedPlayer[];
  /** Player id with a currently-open draw offer, or null. */
  readonly drawOffer: PlayerId | null;
  /** Player id who resigned, or null if nobody has. */
  readonly resignedBy: PlayerId | null;
  /** True once a draw offer has been accepted. */
  readonly drawAgreed: boolean;
}

export type Action =
  | { type: 'move'; from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
  | { type: 'resign' }
  | { type: 'offerDraw' }
  | { type: 'acceptDraw' }
  | { type: 'declineDraw' };

export interface View {
  /** Current position, Forsyth-Edwards Notation. */
  fen: string;
  /** SAN moves played so far, in order. */
  history: string[];
  /** Color to move next. */
  turn: 'w' | 'b';
  /** True when the side to move is currently in check. */
  inCheck: boolean;
  /** Squares of the most recent move, or null before the first move. */
  lastMove: { from: string; to: string } | null;
  /** Piece types each side has captured from the other, in capture order. */
  capturedPieces: { w: string[]; b: string[] };
  /** Player id of whoever has an open draw offer, or null. */
  drawOffer: PlayerId | null;
  /** Terminal outcome, or null while the game is still in progress. */
  result: { winners: PlayerId[]; summary: string } | null;
  /** This viewer's color, or null for a spectator. */
  yourColor: 'w' | 'b' | null;
}

interface Outcome {
  winners: PlayerId[];
  summary: string;
}

function colorForSeat(seat: number): 'w' | 'b' {
  return seat === 0 ? 'w' : 'b';
}

function findPlayer(state: State, playerId: PlayerId): SeatedPlayer | undefined {
  return state.players.find((p) => p.id === playerId);
}

/** Reconstructs the current position by replaying history onto initialFen. */
function reconstruct(state: State): Chess {
  const chess = new Chess(state.initialFen);
  for (const san of state.history) {
    chess.move(san);
  }
  return chess;
}

function computeOutcome(state: State): Outcome | null {
  if (state.resignedBy !== null) {
    const winner = state.players.find((p) => p.id !== state.resignedBy);
    return {
      winners: winner ? [winner.id] : [],
      summary: winner ? `Resignation — ${winner.name} wins` : 'Resignation',
    };
  }
  if (state.drawAgreed) {
    return { winners: [], summary: 'Draw agreed' };
  }

  const chess = reconstruct(state);
  if (chess.isCheckmate()) {
    const winnerColor = chess.turn() === 'w' ? 'b' : 'w';
    const winner = state.players.find((p) => colorForSeat(p.seat) === winnerColor);
    return {
      winners: winner ? [winner.id] : [],
      summary: winner ? `Checkmate — ${winner.name} wins` : 'Checkmate',
    };
  }
  if (chess.isStalemate()) {
    return { winners: [], summary: 'Stalemate — a draw' };
  }
  if (chess.isThreefoldRepetition()) {
    return { winners: [], summary: 'Threefold repetition — a draw' };
  }
  if (chess.isInsufficientMaterial()) {
    return { winners: [], summary: 'Insufficient material — a draw' };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { winners: [], summary: 'Fifty-move rule — a draw' };
  }
  return null;
}

function tryMove(chess: Chess, action: { from: string; to: string; promotion?: string }): string {
  try {
    return chess.move({ from: action.from, to: action.to, promotion: action.promotion }).san;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new IllegalActionError(`Illegal move: ${reason}`);
  }
}

function applyMove(
  state: State,
  seated: SeatedPlayer,
  action: { from: string; to: string; promotion?: string },
): { state: State; events: { type: string; san: string; by: PlayerId }[] } {
  const chess = reconstruct(state);
  const mustMoveAs = colorForSeat(seated.seat);
  if (chess.turn() !== mustMoveAs) {
    throw new IllegalActionError('Not your turn');
  }

  const san = tryMove(chess, action);

  const nextState: State = {
    ...state,
    history: [...state.history, san],
    // A pending offer stands until the offerer's own next move.
    drawOffer: state.drawOffer === seated.id ? null : state.drawOffer,
  };

  return {
    state: nextState,
    events: [{ type: 'moved', san, by: seated.id }],
  };
}

function makeState(players: readonly GamePlayer[], initialFen: string): State {
  return {
    initialFen,
    history: [],
    players: players.map((p) => ({ id: p.id, name: p.name, seat: p.seat })),
    drawOffer: null,
    resignedBy: null,
    drawAgreed: false,
  };
}

/**
 * Test-only helper to start a match from an arbitrary FEN (e.g. to reach a
 * stalemate or repetition scenario without scripting a full move sequence).
 * Not part of the GameEngine contract and never called by the server.
 */
export function initFromFen(players: readonly GamePlayer[], fen: string): State {
  return makeState(players, fen);
}

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'chess',
    name: 'Chess',
    tagline: "The old game. Board seats two, benches are free.",
    minPlayers: 2,
    maxPlayers: 2,
    supportsSpectators: true,
  },
  init(players: GamePlayer[], _ctx: EngineCtx): State {
    return makeState(players, DEFAULT_POSITION);
  },
  applyAction(state: State, player: PlayerId, action: Action, _ctx: EngineCtx) {
    const seated = findPlayer(state, player);
    if (!seated) {
      throw new IllegalActionError('Only seated players may act');
    }
    if (computeOutcome(state)) {
      throw new IllegalActionError('Game is already over');
    }

    switch (action.type) {
      case 'move':
        return applyMove(state, seated, action);

      case 'resign':
        return {
          state: { ...state, resignedBy: player, drawOffer: null },
        };

      case 'offerDraw':
        return { state: { ...state, drawOffer: player } };

      case 'acceptDraw':
        if (state.drawOffer === null || state.drawOffer === player) {
          throw new IllegalActionError('No opposing draw offer to accept');
        }
        return { state: { ...state, drawOffer: null, drawAgreed: true } };

      case 'declineDraw':
        if (state.drawOffer === null || state.drawOffer === player) {
          throw new IllegalActionError('No opposing draw offer to decline');
        }
        return { state: { ...state, drawOffer: null } };

      default: {
        const exhaustive: never = action;
        throw new IllegalActionError(`Unknown action: ${JSON.stringify(exhaustive)}`);
      }
    }
  },
  view(state: State, viewer: PlayerId | null): View {
    const chess = reconstruct(state);
    const verboseHistory = chess.history({ verbose: true });
    const last = verboseHistory[verboseHistory.length - 1];

    const capturedPieces: { w: string[]; b: string[] } = { w: [], b: [] };
    for (const m of verboseHistory) {
      if (m.captured) {
        capturedPieces[m.color].push(m.captured);
      }
    }

    const you = viewer !== null ? findPlayer(state, viewer) : undefined;

    return {
      fen: chess.fen(),
      history: [...state.history],
      turn: chess.turn(),
      inCheck: chess.isCheck(),
      lastMove: last ? { from: last.from, to: last.to } : null,
      capturedPieces,
      drawOffer: state.drawOffer,
      result: computeOutcome(state),
      yourColor: you ? colorForSeat(you.seat) : null,
    };
  },
  status(state: State): GameStatus {
    const outcome = computeOutcome(state);
    if (!outcome) {
      return { phase: 'active' };
    }
    return { phase: 'ended', winners: outcome.winners, summary: outcome.summary };
  },
};
