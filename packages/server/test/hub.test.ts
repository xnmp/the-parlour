import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IllegalActionError,
  type ActionResult,
  type AnyGameEngine,
  type EngineCtx,
  type GameEngine,
  type GameId,
  type GameMeta,
  type GamePlayer,
  type GameStatus,
  type PlayerId,
  type ServerMessage,
} from '@parlour/shared';
import { Hub } from '../src/hub.js';
import type { Client } from '../src/types.js';

// ── test doubles ─────────────────────────────────────────────────────────

class FakeClient implements Client {
  readonly sent: ServerMessage[] = [];
  send(msg: ServerMessage): void {
    this.sent.push(structuredClone(msg));
  }
  clear(): void {
    this.sent.length = 0;
  }
}

function ofType<T extends ServerMessage['type']>(
  c: FakeClient,
  type: T,
): Extract<ServerMessage, { type: T }>[] {
  return c.sent.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
}
function last<T extends ServerMessage['type']>(
  c: FakeClient,
  type: T,
): Extract<ServerMessage, { type: T }> | undefined {
  const arr = ofType(c, type);
  return arr[arr.length - 1];
}

// A tiny counter engine, fully controllable via meta overrides. NOT a real game.
interface CounterState {
  count: number;
  winner: PlayerId | null;
  names: Record<PlayerId, string>;
}
type CounterAction = { type: string; text?: string };
interface CounterView {
  count: number;
  me: PlayerId | null;
}

function makeEngine(meta: Partial<GameMeta> = {}): AnyGameEngine {
  const engine: GameEngine<CounterState, CounterAction, CounterView> = {
    meta: {
      id: 'chess',
      name: 'Counter',
      tagline: 'count to win',
      minPlayers: 2,
      maxPlayers: 2,
      supportsSpectators: true,
      ...meta,
    },
    init(players: GamePlayer[]): CounterState {
      const names: Record<PlayerId, string> = {};
      for (const p of players) names[p.id] = p.name;
      return { count: 0, winner: null, names };
    },
    applyAction(
      state: CounterState,
      player: PlayerId,
      action: CounterAction,
    ): ActionResult<CounterState> {
      switch (action.type) {
        case 'inc':
          return { state: { ...state, count: state.count + 1 } };
        case 'win':
          return { state: { ...state, winner: player } };
        case 'chat':
          return {
            state: { ...state, count: state.count + 1 },
            events: [
              { type: 'chat', from: state.names[player] ?? 'anon', text: action.text ?? '', kind: 'player' },
            ],
          };
        case 'whisper':
          return { state, events: [{ type: 'note', to: [player], secret: true }] };
        case 'boom':
          throw new IllegalActionError('no boom allowed');
        default:
          throw new Error('unexpected action');
      }
    },
    view(state: CounterState, viewer: PlayerId | null): CounterView {
      return { count: state.count, me: viewer };
    },
    status(state: CounterState): GameStatus {
      return state.winner === null
        ? { phase: 'active' }
        : { phase: 'ended', winners: [state.winner], summary: `${state.names[state.winner]} won` };
    },
  };
  return engine as AnyGameEngine;
}

function makeHub(engine: AnyGameEngine): Hub {
  const engines = { chess: engine } as unknown as Record<GameId, AnyGameEngine>;
  return new Hub(engines, { now: () => Date.now() });
}

// ── shared driving helpers ───────────────────────────────────────────────

function hello(hub: Hub, c: FakeClient, name: string): { token: string; id: PlayerId } {
  hub.onMessage(c, { type: 'hello', name });
  const w = last(c, 'welcome');
  if (!w) throw new Error('no welcome');
  return { token: w.sessionToken, id: w.you.id };
}

function createLobby(hub: Hub, c: FakeClient, opts: { visibility?: 'public' | 'private'; seed?: number } = {}): string {
  hub.onMessage(c, {
    type: 'createLobby',
    gameId: 'chess',
    visibility: opts.visibility ?? 'public',
    seed: opts.seed,
  });
  const code = last(c, 'lobbyState')?.lobby?.code;
  if (!code) throw new Error('no lobby code');
  return code;
}

const GRACE_MS = 10 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
});
afterEach(() => {
  vi.useRealTimers();
});

// ── session lifecycle ─────────────────────────────────────────────────────

describe('sessions', () => {
  it('creates a session on hello and sanitizes the name', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hub.onMessage(c, { type: 'hello', name: '   ' });
    const w = last(c, 'welcome');
    expect(w).toBeDefined();
    expect(w!.you.id).toMatch(/^p_/);
    expect(w!.sessionToken).toBeTruthy();
    expect(w!.you.name).toBe('Guest'); // blank -> Guest

    const c2 = new FakeClient();
    hub.onMessage(c2, { type: 'hello', name: 'x'.repeat(50) });
    expect(last(c2, 'welcome')!.you.name).toHaveLength(24); // clamped
  });

  it('rejects any message before hello', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hub.onMessage(c, { type: 'listLobbies' });
    expect(last(c, 'error')!.code).toBe('bad-request');
  });

  it('reattaches to a live session when the token matches', () => {
    const hub = makeHub(makeEngine());
    const c1 = new FakeClient();
    const { token, id } = hello(hub, c1, 'Ada');
    const c2 = new FakeClient();
    hub.onMessage(c2, { type: 'hello', name: 'ignored', sessionToken: token });
    const w = last(c2, 'welcome')!;
    expect(w.you.id).toBe(id); // same identity resumed
    expect(w.sessionToken).toBe(token);
  });

  it('mints a new session for an unknown token', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hub.onMessage(c, { type: 'hello', name: 'A', sessionToken: 'does-not-exist' });
    expect(last(c, 'welcome')).toBeDefined();
  });

  it('allows setName outside a lobby but not inside', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hello(hub, c, 'A');
    hub.onMessage(c, { type: 'setName', name: 'Renamed' });
    expect(last(c, 'welcome')!.you.name).toBe('Renamed');

    createLobby(hub, c);
    c.clear();
    hub.onMessage(c, { type: 'setName', name: 'Nope' });
    expect(last(c, 'error')!.code).toBe('bad-request');
  });
});

// ── lobby lifecycle ───────────────────────────────────────────────────────

describe('lobbies', () => {
  it('creates a lobby with the creator seated as host', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hello(hub, c, 'Host');
    createLobby(hub, c);
    const detail = last(c, 'lobbyState')!.lobby!;
    expect(detail.status).toBe('open');
    expect(detail.members).toHaveLength(1);
    expect(detail.members[0]!.isHost).toBe(true);
    expect(detail.members[0]!.seated).toBe(true);
    // host sees the real blocker (needs 2 seated)
    expect(detail.startBlocked).toBe('Need at least 2 seated players');
  });

  it('lets a second player join by code and be seated', () => {
    const hub = makeHub(makeEngine());
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host);

    const guest = new FakeClient();
    hello(hub, guest, 'Guest');
    hub.onMessage(guest, { type: 'joinLobby', code });
    const detail = last(guest, 'lobbyState')!.lobby!;
    expect(detail.members).toHaveLength(2);
    expect(detail.members.find((m) => m.name === 'Guest')!.seated).toBe(true);
    // non-host sees the host-only blocker
    expect(detail.startBlocked).toBe('Only the host can start');
  });

  it('deletes an empty lobby once everyone leaves', () => {
    const hub = makeHub(makeEngine());
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host);
    hub.onMessage(host, { type: 'leaveLobby' });
    expect(last(host, 'lobbyState')!.lobby).toBeNull();

    const other = new FakeClient();
    hello(hub, other, 'Other');
    hub.onMessage(other, { type: 'joinLobby', code });
    expect(last(other, 'error')!.code).toBe('no-such-lobby');
  });

  it('reports not-in-lobby when leaving nothing', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hello(hub, c, 'A');
    hub.onMessage(c, { type: 'leaveLobby' });
    expect(last(c, 'error')!.code).toBe('not-in-lobby');
  });
});

// ── visibility ────────────────────────────────────────────────────────────

describe('visibility', () => {
  it('hides private lobbies from the list but allows join by code (case-insensitive)', () => {
    const hub = makeHub(makeEngine());
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { visibility: 'private' });

    const browser = new FakeClient();
    hello(hub, browser, 'Browser');
    hub.onMessage(browser, { type: 'listLobbies' });
    expect(last(browser, 'lobbies')!.lobbies).toEqual([]);

    hub.onMessage(browser, { type: 'joinLobby', code: code.toLowerCase() });
    expect(last(browser, 'lobbyState')!.lobby!.code).toBe(code);
  });

  it('lists public lobbies and pushes updates to idle clients', () => {
    const hub = makeHub(makeEngine());
    const idle = new FakeClient();
    hello(hub, idle, 'Idle');
    idle.clear();

    const host = new FakeClient();
    hello(hub, host, 'Host');
    createLobby(hub, host, { visibility: 'public' });

    // idle client (not in a lobby) received a pushed lobbies update
    const pushed = last(idle, 'lobbies');
    expect(pushed).toBeDefined();
    expect(pushed!.lobbies).toHaveLength(1);
    expect(pushed!.lobbies[0]!.hostName).toBe('Host');
  });
});

// ── host handoff ──────────────────────────────────────────────────────────

describe('host handoff', () => {
  it('passes host to the oldest remaining member when the host leaves', () => {
    const hub = makeHub(makeEngine());
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host);

    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    const cc = new FakeClient();
    hello(hub, cc, 'C');
    hub.onMessage(cc, { type: 'joinLobby', code });

    b.clear();
    hub.onMessage(host, { type: 'leaveLobby' });
    const detail = last(b, 'lobbyState')!.lobby!;
    expect(detail.members.find((m) => m.name === 'B')!.isHost).toBe(true);
    expect(detail.members.find((m) => m.name === 'C')!.isHost).toBe(false);
  });
});

// ── seat limits ───────────────────────────────────────────────────────────

describe('seat limits', () => {
  it('seats up to maxPlayers, then extra joiners watch', () => {
    const hub = makeHub(makeEngine({ maxPlayers: 2 }));
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host);

    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code }); // seat 2 -> full

    const cclient = new FakeClient();
    hello(hub, cclient, 'C');
    hub.onMessage(cclient, { type: 'joinLobby', code });
    const detail = last(cclient, 'lobbyState')!.lobby!;
    expect(detail.members.find((m) => m.name === 'C')!.seated).toBe(false);

    // C tries to sit -> lobby-full
    hub.onMessage(cclient, { type: 'setSeated', seated: true });
    expect(last(cclient, 'error')!.code).toBe('lobby-full');
  });
});

// ── start validation ──────────────────────────────────────────────────────

describe('start', () => {
  function seatedPair(hub: Hub): { host: FakeClient; b: FakeClient; code: string } {
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 7 });
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    return { host, b, code };
  }

  it('refuses start from a non-host', () => {
    const hub = makeHub(makeEngine());
    const { b } = seatedPair(hub);
    hub.onMessage(b, { type: 'startGame' });
    expect(last(b, 'error')!.code).toBe('not-host');
  });

  it('refuses start with too few seated players', () => {
    const hub = makeHub(makeEngine({ minPlayers: 2 }));
    const host = new FakeClient();
    hello(hub, host, 'Host');
    createLobby(hub, host);
    hub.onMessage(host, { type: 'startGame' });
    expect(last(host, 'error')!.code).toBe('cannot-start');
  });

  it('starts the match and delivers views to seated players', () => {
    const hub = makeHub(makeEngine());
    const { host, b } = seatedPair(hub);
    host.clear();
    b.clear();
    hub.onMessage(host, { type: 'startGame' });

    expect(last(host, 'gameStarted')!.gameId).toBe('chess');
    const hv = last(host, 'gameView')!;
    expect(hv.players).toHaveLength(2);
    expect(hv.players.map((p) => p.seat)).toEqual([0, 1]);
    // seated player sees itself as viewer
    expect((hv.view as { me: string }).me).toBeTruthy();
    expect(last(host, 'lobbyState')!.lobby!.status).toBe('playing');
  });
});

// ── spectators ────────────────────────────────────────────────────────────

describe('spectators', () => {
  function startedMatch(hub: Hub): { host: FakeClient; b: FakeClient; code: string } {
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 1 });
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    hub.onMessage(host, { type: 'startGame' });
    return { host, b, code };
  }

  it('lets a newcomer spectate a running match and get the spectator view', () => {
    const hub = makeHub(makeEngine({ supportsSpectators: true }));
    const { host, code } = startedMatch(hub);
    host.clear();

    const spec = new FakeClient();
    hello(hub, spec, 'Spec');
    hub.onMessage(spec, { type: 'joinLobby', code });

    expect(last(spec, 'gameStarted')).toBeDefined();
    const view = last(spec, 'gameView')!.view as { me: PlayerId | null };
    expect(view.me).toBeNull(); // spectator viewer
    // existing seated player just sees a membership update, not a fresh game start
    expect(last(host, 'lobbyState')!.lobby!.members.some((m) => m.name === 'Spec')).toBe(true);
  });

  it('refuses spectating games that do not support it', () => {
    const hub = makeHub(makeEngine({ supportsSpectators: false }));
    const { code } = startedMatch(hub);
    const spec = new FakeClient();
    hello(hub, spec, 'Spec');
    hub.onMessage(spec, { type: 'joinLobby', code });
    expect(last(spec, 'error')!.code).toBe('bad-request');
    expect(last(spec, 'gameView')).toBeUndefined();
  });

  it('spectators leaving mid-match are harmless', () => {
    const hub = makeHub(makeEngine());
    const { host, code } = startedMatch(hub);
    const spec = new FakeClient();
    hello(hub, spec, 'Spec');
    hub.onMessage(spec, { type: 'joinLobby', code });
    host.clear();
    hub.onMessage(spec, { type: 'leaveLobby' });
    expect(last(host, 'gameEnded')).toBeUndefined(); // match still running
    expect(last(host, 'lobbyState')!.lobby!.status).toBe('playing');
  });
});

// ── chat routing ──────────────────────────────────────────────────────────

describe('chat', () => {
  it('errors when chatting outside a lobby', () => {
    const hub = makeHub(makeEngine());
    const c = new FakeClient();
    hello(hub, c, 'A');
    hub.onMessage(c, { type: 'chat', text: 'hi' });
    expect(last(c, 'error')!.code).toBe('not-in-lobby');
  });

  it('broadcasts plain chat to all members, sanitized', () => {
    const hub = makeHub(makeEngine({ interceptsChat: false }));
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host);
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    host.clear();
    b.clear();

    hub.onMessage(host, { type: 'chat', text: '  hello world  ' });
    expect(last(b, 'chat')!.message.text).toBe('hello world');
    expect(last(b, 'chat')!.message.from).toBe('Host');
    expect(last(host, 'chat')!.message.text).toBe('hello world'); // echoed to sender

    host.clear();
    hub.onMessage(host, { type: 'chat', text: '   ' }); // empty -> dropped
    expect(last(host, 'chat')).toBeUndefined();
  });

  it('routes seated chat through the engine when it intercepts', () => {
    const hub = makeHub(makeEngine({ interceptsChat: true }));
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 3 });
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    hub.onMessage(host, { type: 'startGame' });
    host.clear();
    b.clear();

    hub.onMessage(host, { type: 'chat', text: 'guess' });
    // engine emitted a chat event -> delivered as chat to everyone
    const chat = last(b, 'chat')!;
    expect(chat.message.from).toBe('Host');
    expect(chat.message.text).toBe('guess');
    // and state advanced -> a fresh view went out too
    expect(last(b, 'gameView')).toBeDefined();
  });

  it('keeps bench chat among spectators, prefixed, away from players', () => {
    const hub = makeHub(makeEngine({ interceptsChat: true, supportsSpectators: true }));
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 4 });
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    hub.onMessage(host, { type: 'startGame' });

    const s1 = new FakeClient();
    hello(hub, s1, 'S1');
    hub.onMessage(s1, { type: 'joinLobby', code });
    const s2 = new FakeClient();
    hello(hub, s2, 'S2');
    hub.onMessage(s2, { type: 'joinLobby', code });
    host.clear();
    s1.clear();
    s2.clear();

    hub.onMessage(s1, { type: 'chat', text: 'nice move' });
    expect(last(s2, 'chat')!.message.from).toBe('(bench) S1');
    expect(last(s2, 'chat')!.message.text).toBe('nice move');
    expect(last(host, 'chat')).toBeUndefined(); // seated player unaffected
  });

  it('delivers targeted game events only to the addressed player', () => {
    const hub = makeHub(makeEngine());
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 5 });
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    hub.onMessage(host, { type: 'startGame' });
    host.clear();
    b.clear();

    hub.onMessage(host, { type: 'gameAction', action: { type: 'whisper' } });
    expect(last(host, 'gameEvent')!.event.type).toBe('note');
    expect(last(b, 'gameEvent')).toBeUndefined(); // not addressed
  });
});

// ── illegal actions ───────────────────────────────────────────────────────

describe('actions', () => {
  function started(hub: Hub): { host: FakeClient; b: FakeClient; spec: FakeClient; code: string } {
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 9 });
    const b = new FakeClient();
    hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    hub.onMessage(host, { type: 'startGame' });
    const spec = new FakeClient();
    hello(hub, spec, 'Spec');
    hub.onMessage(spec, { type: 'joinLobby', code });
    return { host, b, spec, code };
  }

  it('rejects actions from spectators', () => {
    const hub = makeHub(makeEngine());
    const { spec } = started(hub);
    spec.clear();
    hub.onMessage(spec, { type: 'gameAction', action: { type: 'inc' } });
    expect(last(spec, 'error')!.code).toBe('illegal-action');
  });

  it('reports IllegalActionError to the acting player only', () => {
    const hub = makeHub(makeEngine());
    const { host, b } = started(hub);
    host.clear();
    b.clear();
    hub.onMessage(host, { type: 'gameAction', action: { type: 'boom' } });
    expect(last(host, 'error')!).toMatchObject({ code: 'illegal-action', message: 'no boom allowed' });
    expect(last(b, 'error')).toBeUndefined();
  });

  it('ends the match and reports winners by name', () => {
    const hub = makeHub(makeEngine());
    const { host, b } = started(hub);
    host.clear();
    b.clear();
    hub.onMessage(host, { type: 'gameAction', action: { type: 'win' } });
    const ended = last(host, 'gameEnded')!;
    expect(ended.winners).toEqual(['Host']);
    expect(ended.summary).toBe('Host won');
    expect(last(host, 'lobbyState')!.lobby!.status).toBe('open');
    expect(last(host, 'lobbyState')!.lobby!.lastResult).toMatchObject({ winners: ['Host'] });
  });
});

// ── mid-match leaver aborts ─────────────────────────────────────────────────

describe('mid-match departures', () => {
  function started(hub: Hub): { host: FakeClient; b: FakeClient; tokenB: string; code: string } {
    const host = new FakeClient();
    hello(hub, host, 'Host');
    const code = createLobby(hub, host, { seed: 2 });
    const b = new FakeClient();
    const { token: tokenB } = hello(hub, b, 'B');
    hub.onMessage(b, { type: 'joinLobby', code });
    hub.onMessage(host, { type: 'startGame' });
    return { host, b, tokenB, code };
  }

  it('aborts the match when a seated player leaves', () => {
    const hub = makeHub(makeEngine());
    const { host, b } = started(hub);
    host.clear();
    hub.onMessage(b, { type: 'leaveLobby' });
    const ended = last(host, 'gameEnded')!;
    expect(ended.summary).toBe('Game abandoned — B left the table');
    expect(ended.winners).toEqual([]);
    expect(last(host, 'lobbyState')!.lobby!.status).toBe('open');
  });

  it('holds the seat on disconnect and resumes on reconnect within grace', () => {
    const hub = makeHub(makeEngine());
    const { host, b, tokenB } = started(hub);
    host.clear();

    hub.onClose(b); // socket drops
    // others see the disconnect, but no abort
    expect(last(host, 'lobbyState')!.lobby!.members.find((m) => m.name === 'B')!.connected).toBe(false);
    expect(last(host, 'gameEnded')).toBeUndefined();

    vi.advanceTimersByTime(GRACE_MS / 2);

    const b2 = new FakeClient();
    hub.onMessage(b2, { type: 'hello', name: 'B', sessionToken: tokenB });
    expect(last(b2, 'welcome')!.sessionToken).toBe(tokenB);
    expect(last(b2, 'gameStarted')).toBeDefined();
    expect(last(b2, 'gameView')).toBeDefined(); // resumed into the running match
    // host still has no abort
    expect(last(host, 'gameEnded')).toBeUndefined();
  });

  it('aborts the match when the grace period expires', () => {
    const hub = makeHub(makeEngine());
    const { host, b } = started(hub);
    host.clear();
    hub.onClose(b);
    host.clear();

    vi.advanceTimersByTime(GRACE_MS);

    const ended = last(host, 'gameEnded')!;
    expect(ended.summary).toBe('Game abandoned — B left the table');
    expect(last(host, 'lobbyState')!.lobby!.status).toBe('open');
  });
});
