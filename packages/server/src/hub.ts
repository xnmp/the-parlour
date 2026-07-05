import { randomUUID } from 'node:crypto';
import { IllegalActionError } from '@parlour/shared';
import type {
  AnyGameEngine,
  ChatMessage,
  ClientMessage,
  ErrorCode,
  GameEvent,
  GameId,
  GameMeta,
  GamePlayer,
  LobbySummary,
  LobbyVisibility,
  PlayerId,
  ServerMessage,
} from '@parlour/shared';
import { generateCode, normalizeCode } from './codes.js';
import { Lobby } from './lobby.js';
import { Match } from './match.js';
import type { Client, Member, Session } from './types.js';

const GRACE_MS = 10 * 60 * 1000;

type Action = { type: string; [key: string]: unknown };

/**
 * Owns all in-memory state: sessions and lobbies. Routes ClientMessages and
 * emits ServerMessages through the `Client` seam — never through `ws`. A clock
 * can be injected so tests drive time deterministically.
 */
export class Hub {
  private readonly engines: Record<GameId, AnyGameEngine>;
  private readonly now: () => number;
  private readonly sessionsByToken = new Map<string, Session>();
  private readonly clientToSession = new Map<Client, Session>();
  private readonly lobbies = new Map<string, Lobby>();
  private readonly lobbiesByCode = new Map<string, Lobby>();
  private lastPublicListJson = '';

  constructor(engines: Record<GameId, AnyGameEngine>, opts?: { now?: () => number }) {
    this.engines = engines;
    this.now = opts?.now ?? (() => Date.now());
  }

  // ── connection lifecycle ─────────────────────────────────────────────

  onMessage(client: Client, msg: ClientMessage): void {
    if (msg.type === 'hello') {
      this.handleHello(client, msg);
      return;
    }
    const session = this.clientToSession.get(client);
    if (!session) {
      client.send(err('bad-request', 'Say hello first.'));
      return;
    }
    switch (msg.type) {
      case 'setName':
        this.handleSetName(session, msg.name);
        break;
      case 'listLobbies':
        this.reply(session, { type: 'lobbies', lobbies: this.publicList() });
        break;
      case 'createLobby':
        this.handleCreateLobby(session, msg.gameId, msg.visibility, msg.seed);
        break;
      case 'joinLobby':
        this.handleJoinLobby(session, msg.code, msg.asSpectator ?? false);
        break;
      case 'leaveLobby':
        this.handleLeaveLobby(session);
        break;
      case 'setSeated':
        this.handleSetSeated(session, msg.seated);
        break;
      case 'startGame':
        this.handleStartGame(session);
        break;
      case 'gameAction':
        this.handleGameAction(session, msg.action);
        break;
      case 'chat':
        this.handleChat(session, msg.text);
        break;
      default:
        this.reply(session, err('bad-request', 'Unknown message.'));
    }
  }

  onClose(client: Client): void {
    const session = this.clientToSession.get(client);
    // Ignore a stale socket whose session already moved to a newer one.
    if (!session || session.client !== client) return;
    this.clientToSession.delete(client);
    session.client = null;
    session.connected = false;
    if (session.lobbyId) {
      const lobby = this.lobbies.get(session.lobbyId);
      if (lobby) this.broadcastLobbyState(lobby);
    }
    session.graceTimer = setTimeout(() => this.expireSession(session), GRACE_MS);
  }

  // ── sessions ─────────────────────────────────────────────────────────

  private handleHello(client: Client, msg: { name: string; sessionToken?: string }): void {
    const existing = msg.sessionToken
      ? this.sessionsByToken.get(msg.sessionToken)
      : undefined;
    if (existing) {
      this.reattach(existing, client);
      return;
    }
    const session: Session = {
      id: `p_${randomUUID()}`,
      token: randomUUID(),
      name: sanitizeName(msg.name),
      client,
      connected: true,
      lobbyId: null,
      graceTimer: null,
    };
    this.sessionsByToken.set(session.token, session);
    this.clientToSession.set(client, session);
    client.send(welcome(session));
  }

  private reattach(session: Session, client: Client): void {
    if (session.graceTimer) {
      clearTimeout(session.graceTimer);
      session.graceTimer = null;
    }
    if (session.client && session.client !== client) {
      this.clientToSession.delete(session.client);
    }
    session.client = client;
    session.connected = true;
    this.clientToSession.set(client, session);
    client.send(welcome(session));

    if (!session.lobbyId) return;
    const lobby = this.lobbies.get(session.lobbyId);
    if (!lobby) return;
    // Everyone re-sees the reconnected member; the returner also resumes play.
    this.broadcastLobbyState(lobby);
    const member = lobby.member(session);
    if (member && lobby.status === 'playing' && lobby.match) {
      client.send({ type: 'gameStarted', gameId: lobby.gameId });
      this.sendViewTo(lobby, member, true);
    }
  }

  private handleSetName(session: Session, name: string): void {
    if (session.lobbyId) {
      this.reply(session, err('bad-request', "You can't change your name inside a lobby."));
      return;
    }
    session.name = sanitizeName(name);
    this.reply(session, welcome(session));
  }

  private expireSession(session: Session): void {
    session.graceTimer = null;
    if (session.lobbyId) {
      const lobby = this.lobbies.get(session.lobbyId);
      if (lobby) this.partMember(lobby, session);
      else session.lobbyId = null;
    }
    this.sessionsByToken.delete(session.token);
  }

  // ── lobbies ──────────────────────────────────────────────────────────

  private handleCreateLobby(
    session: Session,
    gameId: GameId,
    visibility: LobbyVisibility,
    seed: number | undefined,
  ): void {
    if (session.lobbyId) {
      this.reply(session, err('bad-request', 'You are already in a lobby.'));
      return;
    }
    if (!(gameId in this.engines)) {
      this.reply(session, err('bad-request', 'Unknown game.'));
      return;
    }
    const code = generateCode((c) => this.lobbiesByCode.has(c));
    const lobby = new Lobby(`l_${randomUUID()}`, code, gameId, visibility, seed, this.now());
    lobby.addMember(session, true, true);
    this.lobbies.set(lobby.id, lobby);
    this.lobbiesByCode.set(code, lobby);
    session.lobbyId = lobby.id;
    this.broadcastLobbyState(lobby);
    this.pushLobbies();
  }

  private handleJoinLobby(session: Session, code: string, asSpectator: boolean): void {
    if (session.lobbyId) {
      this.reply(session, err('bad-request', 'You are already in a lobby.'));
      return;
    }
    const lobby = this.lobbiesByCode.get(normalizeCode(code));
    if (!lobby) {
      this.reply(session, err('no-such-lobby', 'No lobby with that code.'));
      return;
    }
    const meta = this.metaOf(lobby);

    if (lobby.status === 'playing') {
      if (!meta.supportsSpectators) {
        this.reply(session, err('bad-request', "This game can't be watched."));
        return;
      }
      const member = lobby.addMember(session, false, false);
      session.lobbyId = lobby.id;
      this.broadcastLobbyState(lobby);
      const client = session.client;
      if (client) {
        client.send({ type: 'gameStarted', gameId: lobby.gameId });
        this.sendViewTo(lobby, member, true);
      }
      this.pushLobbies();
      return;
    }

    const seated = !asSpectator && lobby.seatedCount() < meta.maxPlayers;
    lobby.addMember(session, seated, false);
    session.lobbyId = lobby.id;
    this.broadcastLobbyState(lobby);
    this.pushLobbies();
  }

  private handleLeaveLobby(session: Session): void {
    if (!session.lobbyId) {
      this.reply(session, err('not-in-lobby', 'You are not in a lobby.'));
      return;
    }
    const lobby = this.lobbies.get(session.lobbyId);
    this.reply(session, { type: 'lobbyState', lobby: null });
    if (lobby) this.partMember(lobby, session);
    else session.lobbyId = null;
  }

  /** Remove a member and settle the fallout: handoff, abort, delete, notify. */
  private partMember(lobby: Lobby, session: Session): void {
    const member = lobby.member(session);
    session.lobbyId = null;
    if (!member) return;
    const wasHost = member.isHost;
    const wasSeated = member.seated;
    const name = session.name;
    lobby.removeMember(member);

    if (lobby.members.length === 0) {
      this.lobbies.delete(lobby.id);
      this.lobbiesByCode.delete(lobby.code);
      this.pushLobbies();
      return;
    }

    if (wasHost) {
      const next = lobby.oldest();
      if (next) next.isHost = true;
    }

    if (wasSeated && lobby.status === 'playing' && lobby.match) {
      lobby.match.stop();
      lobby.match = null;
      lobby.status = 'open';
      const summary = `Game abandoned — ${name} left the table`;
      lobby.lastResult = { winners: [], summary };
      this.deliver(lobby, undefined, { type: 'gameEnded', winners: [], summary });
    }

    this.broadcastLobbyState(lobby);
    this.pushLobbies();
  }

  private handleSetSeated(session: Session, seated: boolean): void {
    if (!session.lobbyId) {
      this.reply(session, err('not-in-lobby', 'You are not in a lobby.'));
      return;
    }
    const lobby = this.lobbies.get(session.lobbyId);
    if (!lobby) return;
    if (lobby.status === 'playing') {
      this.reply(session, err('bad-request', "You can't change seats during a game."));
      return;
    }
    const member = lobby.member(session);
    if (!member) return;

    if (seated && !member.seated) {
      if (lobby.seatedCount() >= this.metaOf(lobby).maxPlayers) {
        this.reply(session, err('lobby-full', 'All seats are taken.'));
        return;
      }
      member.seated = true;
    } else if (!seated && member.seated) {
      member.seated = false;
    } else {
      return; // no change
    }
    this.broadcastLobbyState(lobby);
    this.pushLobbies();
  }

  private handleStartGame(session: Session): void {
    if (!session.lobbyId) {
      this.reply(session, err('not-in-lobby', 'You are not in a lobby.'));
      return;
    }
    const lobby = this.lobbies.get(session.lobbyId);
    if (!lobby) return;
    const member = lobby.member(session);
    if (!member?.isHost) {
      this.reply(session, err('not-host', 'Only the host can start.'));
      return;
    }
    if (lobby.status === 'playing') {
      this.reply(session, err('cannot-start', 'A game is already in progress.'));
      return;
    }
    const engine = this.engineOf(lobby);
    const meta = engine.meta;
    const seatedMembers = lobby.seatedMembers();
    const n = seatedMembers.length;
    if (n < meta.minPlayers) {
      this.reply(session, err('cannot-start', `Need at least ${meta.minPlayers} seated players`));
      return;
    }
    if (n > meta.maxPlayers) {
      this.reply(session, err('cannot-start', `At most ${meta.maxPlayers} players can play`));
      return;
    }

    const players: GamePlayer[] = seatedMembers.map((m, i) => ({
      id: m.session.id,
      name: m.session.name,
      seat: i,
    }));
    const seed = lobby.seed ?? Math.floor(Math.random() * 0x7fffffff);

    let match: Match;
    try {
      match = new Match(engine, players, seed, this.now);
    } catch (e) {
      console.error('startGame: engine.init failed', e);
      this.reply(session, err('cannot-start', 'Could not start the game.'));
      return;
    }

    lobby.match = match;
    lobby.status = 'playing';
    lobby.lastResult = null;
    for (const m of lobby.members) m.lastViewJson = null;
    match.beginTicking((events) => this.onTick(lobby, events));

    this.deliver(lobby, undefined, { type: 'gameStarted', gameId: lobby.gameId });
    this.broadcastViews(lobby, true);
    this.broadcastLobbyState(lobby);
    this.pushLobbies();
  }

  // ── match interaction ────────────────────────────────────────────────

  private handleGameAction(session: Session, action: Action): void {
    if (!session.lobbyId) {
      this.reply(session, err('not-in-lobby', 'You are not in a lobby.'));
      return;
    }
    const lobby = this.lobbies.get(session.lobbyId);
    if (!lobby || lobby.status !== 'playing' || !lobby.match) {
      this.reply(session, err('bad-request', 'No game in progress.'));
      return;
    }
    const member = lobby.member(session);
    if (!member) return;
    if (!member.seated) {
      this.reply(session, err('illegal-action', "You're watching, not playing."));
      return;
    }
    this.applyAction(lobby, session, action);
  }

  private applyAction(lobby: Lobby, session: Session, action: Action): void {
    const match = lobby.match;
    if (!match) return;
    let result;
    try {
      result = match.apply(session.id, action);
    } catch (e) {
      if (e instanceof IllegalActionError) {
        this.reply(session, err('illegal-action', e.message));
      } else {
        console.error('gameAction failed', e);
        this.reply(session, err('bad-request', 'Something went wrong.'));
      }
      return;
    }
    this.broadcastViews(lobby, false);
    this.dispatchEvents(lobby, result.events ?? []);
    this.checkEnded(lobby);
  }

  private onTick(lobby: Lobby, events: GameEvent[]): void {
    if (!lobby.match) return;
    this.broadcastViews(lobby, false);
    this.dispatchEvents(lobby, events);
    this.checkEnded(lobby);
  }

  private checkEnded(lobby: Lobby): void {
    const match = lobby.match;
    if (!match) return;
    const status = match.status();
    if (status.phase !== 'ended') return;
    const winners = status.winners.map(
      (id) => match.players.find((p) => p.id === id)?.name ?? id,
    );
    match.stop();
    lobby.match = null;
    lobby.status = 'open';
    lobby.lastResult = { winners, summary: status.summary };
    this.deliver(lobby, undefined, { type: 'gameEnded', winners, summary: status.summary });
    this.broadcastLobbyState(lobby);
    this.pushLobbies();
  }

  // ── chat ─────────────────────────────────────────────────────────────

  private handleChat(session: Session, text: string): void {
    if (!session.lobbyId) {
      this.reply(session, err('not-in-lobby', 'You are not in a lobby.'));
      return;
    }
    const lobby = this.lobbies.get(session.lobbyId);
    if (!lobby) return;
    const clean = sanitizeChat(text);
    if (clean === null) return;
    const member = lobby.member(session);
    if (!member) return;

    const meta = this.metaOf(lobby);
    if (lobby.status === 'playing' && lobby.match && meta.interceptsChat) {
      if (member.seated) {
        this.applyAction(lobby, session, { type: 'chat', text: clean });
      } else {
        // Bench chat stays on the bench: only fellow spectators hear it.
        const message: ChatMessage = {
          from: `(bench) ${session.name}`,
          text: clean,
          ts: this.now(),
          kind: 'player',
        };
        for (const m of lobby.members) {
          if (!m.seated && m.session.connected && m.session.client) {
            m.session.client.send({ type: 'chat', message });
          }
        }
      }
      return;
    }

    const message: ChatMessage = { from: session.name, text: clean, ts: this.now(), kind: 'player' };
    this.deliver(lobby, undefined, { type: 'chat', message });
  }

  // ── outbound helpers ─────────────────────────────────────────────────

  private dispatchEvents(lobby: Lobby, events: GameEvent[]): void {
    for (const event of events) {
      const to = Array.isArray(event.to) ? event.to : undefined;
      if (event.type === 'chat') {
        const message: ChatMessage = {
          from: typeof event.from === 'string' ? event.from : '⁂',
          text: typeof event.text === 'string' ? event.text : '',
          ts: this.now(),
          kind: isKind(event.kind) ? event.kind : undefined,
        };
        this.deliver(lobby, to, { type: 'chat', message });
      } else {
        const payload: Action = { type: event.type };
        for (const key of Object.keys(event)) {
          if (key !== 'to' && key !== 'type') payload[key] = event[key];
        }
        this.deliver(lobby, to, { type: 'gameEvent', event: payload });
      }
    }
  }

  private broadcastViews(lobby: Lobby, force: boolean): void {
    for (const member of lobby.members) this.sendViewTo(lobby, member, force);
  }

  private sendViewTo(lobby: Lobby, member: Member, force: boolean): void {
    const match = lobby.match;
    const client = member.session.client;
    if (!match || !member.session.connected || !client) return;
    const viewer: PlayerId | null = member.seated ? member.session.id : null;
    const view = match.view(viewer);
    const json = JSON.stringify(view);
    if (!force && json === member.lastViewJson) return;
    member.lastViewJson = json;
    client.send({
      type: 'gameView',
      seq: match.seq,
      view,
      players: match.players.map((p) => ({ id: p.id, name: p.name, seat: p.seat })),
    });
  }

  private broadcastLobbyState(lobby: Lobby): void {
    const meta = this.metaOf(lobby);
    for (const m of lobby.members) {
      const client = m.session.client;
      if (m.session.connected && client) {
        client.send({ type: 'lobbyState', lobby: lobby.toDetail(meta, m.session) });
      }
    }
  }

  private deliver(lobby: Lobby, to: PlayerId[] | undefined, msg: ServerMessage): void {
    for (const m of lobby.members) {
      if (to && !to.includes(m.session.id)) continue;
      const client = m.session.client;
      if (m.session.connected && client) client.send(msg);
    }
  }

  private publicList(): LobbySummary[] {
    return [...this.lobbies.values()]
      .filter((l) => l.visibility === 'public')
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((l) => l.toSummary(this.metaOf(l)));
  }

  /** Push a fresh public list to every idle client, but only when it changed. */
  private pushLobbies(): void {
    const list = this.publicList();
    const json = JSON.stringify(list);
    if (json === this.lastPublicListJson) return;
    this.lastPublicListJson = json;
    const msg: ServerMessage = { type: 'lobbies', lobbies: list };
    for (const session of this.clientToSession.values()) {
      if (session.lobbyId === null && session.client) session.client.send(msg);
    }
  }

  private reply(session: Session, msg: ServerMessage): void {
    if (session.client) session.client.send(msg);
  }

  private engineOf(lobby: Lobby): AnyGameEngine {
    return this.engines[lobby.gameId];
  }

  private metaOf(lobby: Lobby): GameMeta {
    return this.engineOf(lobby).meta;
  }
}

// ── pure helpers ───────────────────────────────────────────────────────

function welcome(session: Session): ServerMessage {
  return {
    type: 'welcome',
    sessionToken: session.token,
    you: { id: session.id, name: session.name },
  };
}

function err(code: ErrorCode, message: string): ServerMessage {
  return { type: 'error', code, message };
}

function sanitizeName(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim().slice(0, 24) : '';
  return s.length > 0 ? s : 'Guest';
}

function sanitizeChat(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().slice(0, 300);
  return s.length > 0 ? s : null;
}

function isKind(k: unknown): k is 'player' | 'system' | 'success' {
  return k === 'player' || k === 'system' || k === 'success';
}
