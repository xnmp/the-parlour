/**
 * The store reducer — a pure (state, action) → state fold over server messages
 * and local UI actions. No IO here; the connection layer owns the socket, the
 * clock, sounds and confetti. This is what the unit tests exercise directly.
 */
import type {
  ChatMessage,
  ErrorCode,
  GameEvent,
  LobbyDetail,
  LobbySummary,
  PlayerId,
  ServerMessage,
} from '@parlour/shared';

export type ConnectionStatus = 'idle' | 'connecting' | 'seated' | 'reconnecting' | 'offline';

export interface GameState {
  view: unknown;
  seq: number;
  players: { id: PlayerId; name: string; seat: number }[];
}

export interface MatchResult {
  winners: string[];
  summary: string;
}

export interface ToastError {
  id: number;
  code: ErrorCode;
  message: string;
}

export interface StoreState {
  status: ConnectionStatus;
  you: { id: PlayerId; name: string } | null;
  lobbies: LobbySummary[];
  lobby: LobbyDetail | null;
  game: GameState | null;
  chat: ChatMessage[];
  result: MatchResult | null;
  lastError: ToastError | null;
  gameEvents: GameEvent[];
  /** Internal monotonic counter so each toast gets a stable, unique key. */
  errorSeq: number;
}

export const initialState: StoreState = {
  status: 'idle',
  you: null,
  lobbies: [],
  lobby: null,
  game: null,
  chat: [],
  result: null,
  lastError: null,
  gameEvents: [],
  errorSeq: 0,
};

export type StoreAction =
  | { t: 'server'; msg: ServerMessage }
  | { t: 'status'; status: ConnectionStatus }
  | { t: 'dismissError'; id: number }
  | { t: 'reset' };

const MAX_EVENTS = 50;

const systemLine = (text: string, ts: number): ChatMessage => ({
  from: '⁂',
  text,
  ts,
  kind: 'system',
});

function reduceServer(state: StoreState, msg: ServerMessage, now: number): StoreState {
  switch (msg.type) {
    case 'welcome':
      return { ...state, status: 'seated', you: msg.you };

    case 'lobbies':
      return { ...state, lobbies: msg.lobbies };

    case 'lobbyState': {
      if (msg.lobby === null) {
        // Left the room — chat/game/result belong to the room we left.
        return { ...state, lobby: null, game: null, chat: [], result: null, gameEvents: [] };
      }
      const enteringNew = state.lobby?.id !== msg.lobby.id;
      const lobby: LobbyDetail = msg.lobby;
      return enteringNew
        ? { ...state, lobby, chat: [], game: null, result: null, gameEvents: [] }
        : { ...state, lobby };
    }

    case 'gameStarted':
      // The live view arrives via the following gameView; mark "dealing".
      return { ...state, game: { view: null, seq: -1, players: [] }, result: null, gameEvents: [] };

    case 'gameView': {
      if (state.game && msg.seq < state.game.seq) return state; // stale frame
      return { ...state, game: { view: msg.view, seq: msg.seq, players: msg.players } };
    }

    case 'gameEvent':
      return { ...state, gameEvents: [...state.gameEvents.slice(-(MAX_EVENTS - 1)), msg.event] };

    case 'gameEnded':
      // BUGFIX: keep the final game view (the server broadcasts the ended
      // view — win screens, role reveals, checkmate banners — immediately
      // before `gameEnded`). Nulling `game` here unmounted every game's own
      // finale before a single frame could paint, so no ending was ever
      // user-visible. The stale view is cleared on `gameStarted` (next
      // match) and on leaving/switching lobbies.
      return {
        ...state,
        result: { winners: msg.winners, summary: msg.summary },
        chat: [...state.chat, systemLine(`🏆 ${msg.summary}`, now)],
      };

    case 'chat':
      return { ...state, chat: [...state.chat, msg.message] };

    case 'error': {
      const errorSeq = state.errorSeq + 1;
      return { ...state, errorSeq, lastError: { id: errorSeq, code: msg.code, message: msg.message } };
    }

    default: {
      const _exhaustive: never = msg;
      void _exhaustive;
      return state;
    }
  }
}

/**
 * Fold one action into the store. `now` is injected (not read from the clock)
 * so the reducer stays pure and deterministic under test.
 */
export function reduce(
  state: StoreState,
  action: StoreAction,
  now: number = Date.now(),
): StoreState {
  switch (action.t) {
    case 'server':
      return reduceServer(state, action.msg, now);
    case 'status':
      return state.status === action.status ? state : { ...state, status: action.status };
    case 'dismissError':
      return state.lastError?.id === action.id ? { ...state, lastError: null } : state;
    case 'reset':
      return { ...initialState, status: state.status, you: state.you };
  }
}
