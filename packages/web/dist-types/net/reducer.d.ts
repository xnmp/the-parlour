/**
 * The store reducer — a pure (state, action) → state fold over server messages
 * and local UI actions. No IO here; the connection layer owns the socket, the
 * clock, sounds and confetti. This is what the unit tests exercise directly.
 */
import type { ChatMessage, ErrorCode, GameEvent, LobbyDetail, LobbySummary, PlayerId, ServerMessage } from '@parlour/shared';
export type ConnectionStatus = 'idle' | 'connecting' | 'seated' | 'reconnecting' | 'offline';
export interface GameState {
    view: unknown;
    seq: number;
    players: {
        id: PlayerId;
        name: string;
        seat: number;
    }[];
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
    you: {
        id: PlayerId;
        name: string;
    } | null;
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
export declare const initialState: StoreState;
export type StoreAction = {
    t: 'server';
    msg: ServerMessage;
} | {
    t: 'status';
    status: ConnectionStatus;
} | {
    t: 'dismissError';
    id: number;
} | {
    t: 'reset';
};
/**
 * Fold one action into the store. `now` is injected (not read from the clock)
 * so the reducer stays pure and deterministic under test.
 */
export declare function reduce(state: StoreState, action: StoreAction, now?: number): StoreState;
//# sourceMappingURL=reducer.d.ts.map