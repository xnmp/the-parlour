import type { GameId, PlayerId } from './engine.js';

/**
 * Wire protocol between client and server. One WebSocket per client; every
 * frame is a single JSON-encoded ClientMessage or ServerMessage.
 */

export type LobbyVisibility = 'public' | 'private';
export type LobbyStatus = 'open' | 'playing';

export interface LobbySummary {
  id: string;
  code: string;
  gameId: GameId;
  hostName: string;
  seatedCount: number;
  maxPlayers: number;
  status: LobbyStatus;
}

export interface LobbyMember {
  id: PlayerId;
  name: string;
  /** Seated members play; unseated members watch. */
  seated: boolean;
  isHost: boolean;
  connected: boolean;
}

export interface LobbyDetail {
  id: string;
  code: string;
  gameId: GameId;
  visibility: LobbyVisibility;
  status: LobbyStatus;
  members: LobbyMember[];
  /** Why Start is disabled, when it is. */
  startBlocked: string | null;
  /** Set after a match ends, until the next one starts. */
  lastResult: { winners: string[]; summary: string } | null;
}

export interface ChatMessage {
  from: string; // display name; '⁂' for the parlour itself
  text: string;
  ts: number;
  /** Game UIs may style special lines (correct guesses, system notes). */
  kind?: 'player' | 'system' | 'success';
}

export type ClientMessage =
  | { type: 'hello'; name: string; sessionToken?: string }
  | { type: 'setName'; name: string }
  | { type: 'listLobbies' }
  | {
      type: 'createLobby';
      gameId: GameId;
      visibility: LobbyVisibility;
      /** Deterministic match seed — used by tests; harmless elsewhere. */
      seed?: number;
    }
  | { type: 'joinLobby'; code: string; asSpectator?: boolean }
  | { type: 'leaveLobby' }
  | { type: 'setSeated'; seated: boolean }
  | { type: 'startGame' }
  | { type: 'gameAction'; action: { type: string; [key: string]: unknown } }
  | { type: 'chat'; text: string };

export type ServerMessage =
  | { type: 'welcome'; sessionToken: string; you: { id: PlayerId; name: string } }
  | { type: 'lobbies'; lobbies: LobbySummary[] }
  | { type: 'lobbyState'; lobby: LobbyDetail | null }
  | { type: 'gameStarted'; gameId: GameId }
  | {
      type: 'gameView';
      seq: number;
      view: unknown;
      /** Players seated in the running match, in seat order. */
      players: { id: PlayerId; name: string; seat: number }[];
    }
  | { type: 'gameEvent'; event: { type: string; [key: string]: unknown } }
  | { type: 'gameEnded'; winners: string[]; summary: string }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'error'; code: ErrorCode; message: string };

export type ErrorCode =
  | 'bad-request'
  | 'no-such-lobby'
  | 'lobby-full'
  | 'not-in-lobby'
  | 'not-host'
  | 'cannot-start'
  | 'illegal-action'
  | 'name-taken';
