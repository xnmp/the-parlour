import { describe, expect, it } from 'vitest';
import type { ChatMessage, LobbyDetail, LobbySummary, ServerMessage } from '@parlour/shared';
import { initialState, reduce, type StoreState } from '../src/net/reducer';

const server = (msg: ServerMessage) => ({ t: 'server', msg }) as const;

const lobby = (over: Partial<LobbyDetail> = {}): LobbyDetail => ({
  id: 'L1',
  code: 'WXYZ',
  gameId: 'chess',
  visibility: 'public',
  status: 'open',
  members: [],
  startBlocked: null,
  lastResult: null,
  ...over,
});

const chatMsg = (text: string): ChatMessage => ({ from: 'Velvet Badger', text, ts: 1 });

/** Enter a lobby and drop one chat line — a common starting point. */
const inLobbyWithChat = (): StoreState => {
  let s = reduce(initialState, server({ type: 'welcome', sessionToken: 't', you: { id: 'p1', name: 'Me' } }));
  s = reduce(s, server({ type: 'lobbyState', lobby: lobby() }));
  s = reduce(s, server({ type: 'chat', message: chatMsg('hi') }));
  return s;
};

describe('reduce — connection & identity', () => {
  it('welcome sets you and seats the connection', () => {
    const s = reduce(initialState, server({ type: 'welcome', sessionToken: 't', you: { id: 'p1', name: 'Me' } }));
    expect(s.you).toEqual({ id: 'p1', name: 'Me' });
    expect(s.status).toBe('seated');
  });

  it('status action is a no-op when unchanged (same reference)', () => {
    const s = reduce(initialState, { t: 'status', status: 'idle' });
    expect(s).toBe(initialState);
  });

  it('status action updates when changed', () => {
    const s = reduce(initialState, { t: 'status', status: 'reconnecting' });
    expect(s.status).toBe('reconnecting');
  });
});

describe('reduce — lobbies & rooms', () => {
  it('lobbies replaces the list', () => {
    const summaries: LobbySummary[] = [
      { id: 'L1', code: 'WXYZ', gameId: 'chess', hostName: 'Me', seatedCount: 1, maxPlayers: 2, status: 'open' },
    ];
    const s = reduce(initialState, server({ type: 'lobbies', lobbies: summaries }));
    expect(s.lobbies).toEqual(summaries);
  });

  it('lobbiesLoaded starts false, flips true on the first lobbies message, and stays true (even when the list is empty)', () => {
    expect(initialState.lobbiesLoaded).toBe(false);
    const withLobbies = reduce(initialState, server({ type: 'lobbies', lobbies: [
      { id: 'L1', code: 'WXYZ', gameId: 'chess', hostName: 'Me', seatedCount: 1, maxPlayers: 2, status: 'open' },
    ] }));
    expect(withLobbies.lobbiesLoaded).toBe(true);
    const afterEmpty = reduce(withLobbies, server({ type: 'lobbies', lobbies: [] }));
    expect(afterEmpty.lobbiesLoaded).toBe(true);
    expect(afterEmpty.lobbies).toEqual([]);
  });

  it('appends chat lines in order once in a lobby', () => {
    let s = inLobbyWithChat();
    s = reduce(s, server({ type: 'chat', message: chatMsg('again') }));
    expect(s.chat.map((m) => m.text)).toEqual(['hi', 'again']);
  });

  it('resets chat when entering a different lobby', () => {
    const s = inLobbyWithChat();
    const next = reduce(s, server({ type: 'lobbyState', lobby: lobby({ id: 'L2', code: 'ABCD' }) }));
    expect(next.chat).toEqual([]);
    expect(next.lobby?.id).toBe('L2');
  });

  it('preserves chat when the same lobby is updated', () => {
    const s = inLobbyWithChat();
    const next = reduce(s, server({ type: 'lobbyState', lobby: lobby({ status: 'playing' }) }));
    expect(next.chat.map((m) => m.text)).toEqual(['hi']);
    expect(next.lobby?.status).toBe('playing');
  });

  it('leaving a lobby (null) clears room-scoped state', () => {
    const s = inLobbyWithChat();
    const next = reduce(s, server({ type: 'lobbyState', lobby: null }));
    expect(next.lobby).toBeNull();
    expect(next.chat).toEqual([]);
    expect(next.game).toBeNull();
  });
});

describe('reduce — game lifecycle', () => {
  it('gameStarted marks a pending game and clears any prior result', () => {
    let s = inLobbyWithChat();
    s = { ...s, result: { winners: ['Me'], summary: 'old' } };
    const next = reduce(s, server({ type: 'gameStarted', gameId: 'chess' }));
    expect(next.game).toEqual({ view: null, seq: -1, players: [] });
    expect(next.result).toBeNull();
  });

  it('gameView installs the latest view', () => {
    const view = { board: 'x' };
    const players = [{ id: 'p1', name: 'Me', seat: 0 }];
    const s = reduce(initialState, server({ type: 'gameView', seq: 3, view, players }));
    expect(s.game).toEqual({ view, seq: 3, players });
  });

  it('ignores a stale (lower-seq) gameView', () => {
    let s = reduce(initialState, server({ type: 'gameView', seq: 5, view: { a: 1 }, players: [] }));
    const stale = reduce(s, server({ type: 'gameView', seq: 4, view: { a: 2 }, players: [] }));
    expect(stale).toBe(s);
    expect(stale.game?.seq).toBe(5);
  });

  it('gameEnded records the result, keeps the final view, and appends a 🏆 system line', () => {
    let s = inLobbyWithChat();
    const finale = { view: { phase: 'ended' }, seq: 9, players: [{ id: 'p1', name: 'Me', seat: 0 }] };
    s = reduce(s, server({ type: 'gameView', seq: finale.seq, view: finale.view, players: finale.players }));
    const next = reduce(s, server({ type: 'gameEnded', winners: ['Me'], summary: 'Me wins' }), 4242);
    expect(next.result).toEqual({ winners: ['Me'], summary: 'Me wins' });
    // The final (ended) view stays mounted so the game's own finale — win
    // screens, role reveals, checkmate banners — remains user-visible.
    expect(next.game).toEqual(finale);
    const last = next.chat.at(-1)!;
    expect(last).toMatchObject({ from: '⁂', kind: 'system', ts: 4242 });
    expect(last.text).toContain('🏆');
    expect(last.text).toContain('Me wins');
  });

  it('caps the transient game-event buffer', () => {
    let s = initialState;
    for (let i = 0; i < 60; i++) {
      s = reduce(s, server({ type: 'gameEvent', event: { type: 'ping', n: i } }));
    }
    expect(s.gameEvents.length).toBeLessThanOrEqual(50);
    expect(s.gameEvents.at(-1)).toMatchObject({ type: 'ping', n: 59 });
  });
});

describe('reduce — errors', () => {
  it('error sets toast (tone error) with a monotonic id', () => {
    const s1 = reduce(initialState, server({ type: 'error', code: 'no-such-lobby', message: 'That door code opens nothing.' }));
    expect(s1.toast).toMatchObject({ id: 1, tone: 'error', code: 'no-such-lobby' });
    const s2 = reduce(s1, server({ type: 'error', code: 'lobby-full', message: 'Full up.' }));
    expect(s2.toast?.id).toBe(2);
  });

  it('dismissToast clears only the matching toast', () => {
    const s1 = reduce(initialState, server({ type: 'error', code: 'bad-request', message: 'nope' }));
    const id = s1.toast!.id;
    expect(reduce(s1, { t: 'dismissToast', id: id + 99 })).toBe(s1); // mismatch → no change
    expect(reduce(s1, { t: 'dismissToast', id }).toast).toBeNull();
  });

  it('a local toast action sets a non-error toast', () => {
    const s1 = reduce(initialState, { t: 'toast', tone: 'success', message: 'Back at the table.' });
    expect(s1.toast).toMatchObject({ id: 1, tone: 'success', message: 'Back at the table.' });
  });
});

describe('reduce — purity', () => {
  it('does not mutate the previous state', () => {
    const s = inLobbyWithChat();
    const chatRef = s.chat;
    reduce(s, server({ type: 'chat', message: chatMsg('x') }));
    expect(s.chat).toBe(chatRef);
    expect(s.chat).toHaveLength(1);
  });
});
