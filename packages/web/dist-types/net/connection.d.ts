/**
 * The live connection: one WebSocket, auto-reconnect with backoff, and the
 * bridge between wire messages and the pure store reducer. Side effects that
 * don't belong in the reducer (token persistence, sounds, confetti, transient
 * game-event fan-out) live here.
 */
import type { ClientMessage, GameEvent } from '@parlour/shared';
import { type StoreState } from './reducer';
type Listener = () => void;
type EventCb = (e: GameEvent) => void;
declare class Connection {
    private state;
    private listeners;
    private eventCbs;
    private socket;
    private name;
    private backoff;
    private reconnectTimer;
    private queue;
    private started;
    getState: () => StoreState;
    subscribe: (cb: Listener) => (() => void);
    onGameEvent: (cb: EventCb) => (() => void);
    send: (msg: ClientMessage) => void;
    /** Wraps a game action in the gameAction envelope. */
    sendAction: (action: {
        type: string;
        [k: string]: unknown;
    }) => void;
    sendChat: (text: string) => void;
    /** Called once a name is chosen. Idempotent. */
    connect: (name: string) => void;
    setName: (name: string) => void;
    dismissError: (id: number) => void;
    private getToken;
    private saveToken;
    private dispatch;
    private open;
    private scheduleReconnect;
    private handle;
    private runEffects;
}
export declare const connection: Connection;
export {};
//# sourceMappingURL=connection.d.ts.map