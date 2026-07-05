import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  ActionResult,
  AnyGameEngine,
  ClientMessage,
  EngineCtx,
  GameEngine,
  GameId,
  GamePlayer,
  GameStatus,
  PlayerId,
  ServerMessage,
} from '@parlour/shared';
import { Hub } from '../src/hub.js';
import type { Client } from '../src/types.js';

// A trivial inline engine: a shared counter with a `win` action. NOT a real game.
interface State {
  count: number;
  winner: PlayerId | null;
  names: Record<PlayerId, string>;
}
type Action = { type: string };
interface View {
  count: number;
}

const testEngine: GameEngine<State, Action, View> = {
  meta: {
    id: 'chess',
    name: 'Counter',
    tagline: 'first to call it wins',
    minPlayers: 2,
    maxPlayers: 2,
    supportsSpectators: true,
  },
  init(players: GamePlayer[], _ctx: EngineCtx): State {
    const names: Record<PlayerId, string> = {};
    for (const p of players) names[p.id] = p.name;
    return { count: 0, winner: null, names };
  },
  applyAction(state: State, player: PlayerId, action: Action): ActionResult<State> {
    if (action.type === 'inc') return { state: { ...state, count: state.count + 1 } };
    if (action.type === 'win') return { state: { ...state, winner: player } };
    return { state };
  },
  view(state: State): View {
    return { count: state.count };
  },
  status(state: State): GameStatus {
    return state.winner === null
      ? { phase: 'active' }
      : { phase: 'ended', winners: [state.winner], summary: `${state.names[state.winner]} wins` };
  },
};

// ── real ws harness ────────────────────────────────────────────────────────

class TestClient {
  private readonly ws: WebSocket;
  private readonly buffer: ServerMessage[] = [];
  private readonly waiters: { pred: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[] = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString()) as ServerMessage;
      const i = this.waiters.findIndex((w) => w.pred(msg));
      if (i >= 0) this.waiters.splice(i, 1)[0]!.resolve(msg);
      else this.buffer.push(msg);
    });
  }

  open(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws.on('open', () => resolve());
      this.ws.on('error', reject);
    });
  }

  send(msg: ClientMessage): void {
    this.ws.send(JSON.stringify(msg));
  }

  waitFor<T extends ServerMessage['type']>(type: T): Promise<Extract<ServerMessage, { type: T }>> {
    const pred = (m: ServerMessage): m is Extract<ServerMessage, { type: T }> => m.type === type;
    const i = this.buffer.findIndex(pred);
    if (i >= 0) return Promise.resolve(this.buffer.splice(i, 1)[0] as Extract<ServerMessage, { type: T }>);
    return new Promise((resolve) => {
      this.waiters.push({ pred, resolve: (m) => resolve(m as Extract<ServerMessage, { type: T }>) });
    });
  }

  close(): void {
    this.ws.close();
  }
}

let server: Server;
let wss: WebSocketServer;
let url: string;

beforeAll(async () => {
  const engines = { chess: testEngine } as unknown as Record<GameId, AnyGameEngine>;
  const hub = new Hub(engines);
  server = createServer();
  wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    if ((req.url ?? '').split('?')[0] !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  wss.on('connection', (ws: WebSocket) => {
    const client: Client = {
      send: (msg) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
      },
    };
    ws.on('message', (data) => hub.onMessage(client, JSON.parse(data.toString()) as ClientMessage));
    ws.on('close', () => hub.onClose(client));
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address() as AddressInfo;
  url = `ws://127.0.0.1:${addr.port}/ws`;
});

afterAll(async () => {
  wss.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('integration (real websockets)', () => {
  it('plays two real clients from hello to gameEnded', async () => {
    const p1 = new TestClient(url);
    const p2 = new TestClient(url);
    await Promise.all([p1.open(), p2.open()]);

    // hello handshake
    p1.send({ type: 'hello', name: 'Alice' });
    p2.send({ type: 'hello', name: 'Bob' });
    const w1 = await p1.waitFor('welcome');
    await p2.waitFor('welcome');
    expect(w1.you.name).toBe('Alice');

    // Alice creates, Bob joins by code
    p1.send({ type: 'createLobby', gameId: 'chess', visibility: 'public', seed: 42 });
    const created = await p1.waitFor('lobbyState');
    const code = created.lobby!.code;
    expect(code).toMatch(/^[A-Z]+-[A-Z]+-\d\d$/);

    p2.send({ type: 'joinLobby', code });
    const joined = await p2.waitFor('lobbyState');
    expect(joined.lobby!.members).toHaveLength(2);
    expect(joined.lobby!.members.every((m) => m.seated)).toBe(true);

    // start -> both get gameStarted then a view
    p1.send({ type: 'startGame' });
    const [gs1, gs2] = await Promise.all([p1.waitFor('gameStarted'), p2.waitFor('gameStarted')]);
    expect(gs1.gameId).toBe('chess');
    expect(gs2.gameId).toBe('chess');
    const gv1 = await p1.waitFor('gameView');
    await p2.waitFor('gameView');
    expect(gv1.players).toHaveLength(2);
    expect((gv1.view as View).count).toBe(0);

    // an action round-trips a fresh view to both
    p1.send({ type: 'gameAction', action: { type: 'inc' } });
    const inc1 = await p1.waitFor('gameView');
    const inc2 = await p2.waitFor('gameView');
    expect((inc1.view as View).count).toBe(1);
    expect((inc2.view as View).count).toBe(1);

    // Bob wins -> both receive gameEnded with the winner's name
    p2.send({ type: 'gameAction', action: { type: 'win' } });
    const [end1, end2] = await Promise.all([p1.waitFor('gameEnded'), p2.waitFor('gameEnded')]);
    expect(end1.winners).toEqual(['Bob']);
    expect(end1.summary).toBe('Bob wins');
    expect(end2.winners).toEqual(['Bob']);

    p1.close();
    p2.close();
  });
});
