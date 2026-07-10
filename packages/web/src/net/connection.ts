/**
 * The live connection: one WebSocket, auto-reconnect with backoff, and the
 * bridge between wire messages and the pure store reducer. Side effects that
 * don't belong in the reducer (token persistence, sounds, confetti, transient
 * game-event fan-out) live here.
 */
import type { ClientMessage, GameEvent, ServerMessage } from '@parlour/shared';
import { fireConfetti } from '../lib/confetti';
import { endMoment } from '../lib/endMoment';
import { playSound } from '../lib/sound';
import { installTitleNudge } from '../lib/titleNudge';
import { initialState, reduce, type StoreAction, type StoreState } from './reducer';

const TOKEN_KEY = 'parlour.token';
const MIN_BACKOFF = 500;
const MAX_BACKOFF = 5000;

type Listener = () => void;
type EventCb = (e: GameEvent) => void;

const wsUrl = (): string => `${location.origin.replace(/^http/, 'ws')}/ws`;

class Connection {
  private state: StoreState = initialState;
  private listeners = new Set<Listener>();
  private eventCbs = new Set<EventCb>();
  private socket: WebSocket | null = null;
  private name = '';
  private backoff = MIN_BACKOFF;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private queue: ClientMessage[] = [];
  private started = false;

  getState = (): StoreState => this.state;

  subscribe = (cb: Listener): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  onGameEvent = (cb: EventCb): (() => void) => {
    this.eventCbs.add(cb);
    return () => {
      this.eventCbs.delete(cb);
    };
  };

  send = (msg: ClientMessage): void => {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg));
    } else {
      this.queue.push(msg);
    }
  };

  /** Wraps a game action in the gameAction envelope. */
  sendAction = (action: { type: string; [k: string]: unknown }): void =>
    this.send({ type: 'gameAction', action });

  sendChat = (text: string): void => this.send({ type: 'chat', text });

  /** Called once a name is chosen. Idempotent. */
  connect = (name: string): void => {
    this.name = name;
    if (this.started) return;
    this.started = true;
    this.open();
  };

  setName = (name: string): void => {
    this.name = name;
    this.send({ type: 'setName', name });
  };

  dismissToast = (id: number): void => this.dispatch({ t: 'dismissToast', id });

  private getToken(): string | undefined {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? undefined;
    } catch {
      return undefined;
    }
  }

  private saveToken(token: string): void {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* private mode / disabled storage — token just won't persist */
    }
  }

  private dispatch(action: StoreAction): void {
    const next = reduce(this.state, action);
    if (next !== this.state) {
      this.state = next;
      for (const l of this.listeners) l();
    }
  }

  private open(): void {
    if (typeof WebSocket === 'undefined') return;
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.dispatch({ t: 'status', status: this.state.you ? 'reconnecting' : 'connecting' });

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.socket = ws;

    ws.onopen = () => {
      this.backoff = MIN_BACKOFF;
      const hello: ClientMessage = {
        type: 'hello',
        name: this.name,
        sessionToken: this.getToken(),
      };
      ws.send(JSON.stringify(hello));
      const pending = this.queue;
      this.queue = [];
      for (const m of pending) ws.send(JSON.stringify(m));
    };
    ws.onmessage = (ev) => this.handle(ev.data);
    ws.onclose = () => {
      if (this.socket === ws) this.socket = null;
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      /* onclose always follows; reconnect is scheduled there */
    };
  }

  private scheduleReconnect(): void {
    this.dispatch({ t: 'status', status: this.state.you ? 'reconnecting' : 'connecting' });
    if (this.reconnectTimer) return;
    const delay = this.backoff;
    this.backoff = Math.min(this.backoff * 2, MAX_BACKOFF);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.open();
    }, delay);
  }

  private handle(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let msg: ServerMessage;
    try {
      msg = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }
    if (msg.type === 'welcome') {
      this.saveToken(msg.sessionToken);
      // A 'welcome' while we were mid-reconnect (as opposed to the very
      // first handshake) means a genuine drop just healed.
      if (this.state.status === 'reconnecting') {
        this.dispatch({ t: 'toast', tone: 'success', message: 'Back at the table.' });
      }
    }
    this.runEffects(msg);
    this.dispatch({ t: 'server', msg });
  }

  private runEffects(msg: ServerMessage): void {
    switch (msg.type) {
      case 'gameStarted':
        playSound('chime');
        installTitleNudge();
        break;
      case 'error':
        playSound('womp');
        break;
      case 'lobbyState':
        if (msg.lobby && this.state.lobby?.id !== msg.lobby.id) playSound('tap');
        break;
      case 'gameEvent':
        for (const cb of this.eventCbs) cb(msg.event);
        break;
      case 'gameEnded': {
        const playerIds = this.state.game?.players.map((p) => p.id) ?? [];
        const moment = endMoment(msg.winners, this.state.you, playerIds);
        playSound(moment.sound);
        if (moment.confetti) fireConfetti();
        break;
      }
    }
  }
}

export const connection = new Connection();
