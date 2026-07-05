import type {
  ActionResult,
  EngineCtx,
  GameEngine,
  GameEvent,
  GamePlayer,
  GameStatus,
  PlayerId,
} from '@parlour/shared';
import { IllegalActionError } from '@parlour/shared';

// Secret Hitler — full official rules. See docs/games/secret-hitler.md.
//
// PURE engine: all randomness flows through ctx.rng (deck shuffles, first
// president). No wall clock, no Math.random, no IO. applyAction/view never
// mutate their input; every update returns a fresh object. view() enforces the
// knowledge rules exactly — deck order, hands and hidden roles never leak.

// ─────────────────────────────────────────────────────────────────────────────
// Domain types
// ─────────────────────────────────────────────────────────────────────────────

/** A player's secret identity. */
export type Role = 'liberal' | 'fascist' | 'hitler';
/** Party membership revealed by the Investigate power (Hitler reads as fascist). */
export type Party = 'liberal' | 'fascist';
/** A policy tile. Deck is 6 liberal + 11 fascist = 17 total. */
export type Policy = 'liberal' | 'fascist';
/** The two victory factions. */
export type Team = 'liberal' | 'fascist';

/**
 * Turn phase. Player-driven; there is no clock/tick.
 * - `nomination`      president candidate names a chancellor
 * - `election`        every living player votes ja/nein
 * - `legislative-president`  president discards 1 of 3 drawn policies
 * - `legislative-chancellor` chancellor enacts 1 of the remaining 2
 * - `veto-pending`    chancellor proposed a veto; president responds
 * - `power`           president resolves an executive power
 * - `ended`           game over
 */
export type Phase =
  | 'nomination'
  | 'election'
  | 'legislative-president'
  | 'legislative-chancellor'
  | 'veto-pending'
  | 'power'
  | 'ended';

/** Executive powers, keyed by fascist-track slot & player count (official table). */
export type PowerType = 'peek' | 'investigate' | 'special-election' | 'execute';

interface PlayerInfo {
  id: PlayerId;
  name: string;
  /** 0-based seat; equals array index after sorting. */
  seat: number;
}

/** A single revealed ballot from a completed election. */
export interface Ballot {
  voter: PlayerId;
  ja: boolean;
}

interface LogEntry {
  text: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// State — the full authoritative game state (never sent to clients verbatim).
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Authoritative match state. Secret fields (`roles`, `deck`, `discard`,
 * `presidentHand`, `chancellorHand`, `peek`, `investigations`) are redacted by
 * {@link View}. All updates are immutable — handlers return new State objects.
 */
export interface State {
  /** Players in seat order (index === seat). */
  players: PlayerInfo[];
  /** Secret role per player. */
  roles: Record<PlayerId, Role>;
  /** Living status per player. Dead players stay visible but cannot act. */
  alive: Record<PlayerId, boolean>;
  /** Draw pile, secret; index 0 is the top. */
  deck: Policy[];
  /** Discard pile, secret. */
  discard: Policy[];
  /** Enacted policy counts (public). */
  enacted: { liberal: number; fascist: number };
  /** Seat index of the current presidential candidate. */
  presidentIndex: number;
  /** If set, next round's president is forced to this seat (special election). */
  nextPresidentOverride: number | null;
  /** Seat rotation resumes here after a special-elected president's term. */
  specialElectionReturn: number | null;
  phase: Phase;
  /** Chancellor nominee during `election`. */
  chancellorNominee: PlayerId | null;
  /** The currently elected government during the legislative/power phases. */
  government: { president: PlayerId; chancellor: PlayerId } | null;
  /** Last successfully elected government — drives term limits. */
  lastElected: { president: PlayerId | null; chancellor: PlayerId | null };
  /** Failed-election counter; 3 triggers chaos. */
  electionTracker: number;
  /** In-progress secret ballots (cleared once tallied). */
  votes: Record<PlayerId, boolean>;
  /** Ballots of the most recent completed election (public once revealed). */
  lastBallots: Ballot[] | null;
  /** President's 3 drawn policies (secret to president). */
  presidentHand: Policy[] | null;
  /** Chancellor's 2 remaining policies (secret to chancellor). */
  chancellorHand: Policy[] | null;
  /** True once a veto was refused this session — bars a second veto proposal. */
  vetoRefused: boolean;
  /** Players already investigated (cannot be investigated again). */
  investigated: PlayerId[];
  /** Persisted investigation results, keyed by the president who ran them. */
  investigations: Record<PlayerId, { target: PlayerId; party: Party }[]>;
  /** Top 3 policies revealed to the president during a Peek power. */
  peek: Policy[] | null;
  /** Executive power awaiting resolution. */
  pendingPower: PowerType | null;
  /** Public narration log. */
  log: LogEntry[];
  winner: Team | null;
  winReason: string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Action — one player input.
// ─────────────────────────────────────────────────────────────────────────────

/** A single player action. Anything invalid throws {@link IllegalActionError}. */
export type Action =
  | { type: 'nominate'; target: PlayerId }
  | { type: 'vote'; ja: boolean }
  | { type: 'discardPolicy'; index: number }
  | { type: 'enactPolicy'; index: number }
  | { type: 'proposeVeto' }
  | { type: 'vetoResponse'; agree: boolean }
  | { type: 'usePower'; target?: PlayerId };

// ─────────────────────────────────────────────────────────────────────────────
// View — the redacted, JSON-serializable projection for one viewer.
// ─────────────────────────────────────────────────────────────────────────────

/** Public per-player info. */
export interface PublicPlayer {
  id: PlayerId;
  name: string;
  seat: number;
  alive: boolean;
}

/**
 * Redacted state for a single viewer (`viewer=null` is a spectator). Contains
 * only what that viewer is permitted to know. Deck order, other players' hands
 * and hidden roles are never present.
 */
export interface View {
  phase: Phase;
  players: PublicPlayer[];
  enacted: { liberal: number; fascist: number };
  electionTracker: number;
  /** Draw pile size only — never its contents/order. */
  deckCount: number;
  /** Discard pile size only. */
  discardCount: number;
  /** Current presidential candidate (rotation position). */
  presidentCandidate: PlayerId;
  /** Chancellor nominee, shown only during `election`. */
  chancellorNominee: PlayerId | null;
  /** The elected government during legislative/power phases. */
  government: { president: PlayerId; chancellor: PlayerId } | null;
  /** Players currently ineligible to be nominated as chancellor. */
  termLimited: PlayerId[];
  /** Players who have been investigated (the fact is public; the result is not). */
  investigated: PlayerId[];
  /** The executive power currently being resolved, if any. */
  pendingPower: PowerType | null;
  /** Ballots of the most recent completed election. */
  lastBallots: Ballot[] | null;
  log: LogEntry[];
  /** Players whose input the game is waiting on. */
  waitingOn: PlayerId[];
  winner: Team | null;
  winReason: string | null;
  /** Every role, revealed only once the game has ended (public). */
  roles: { player: PlayerId; role: Role }[] | null;
  // Viewer-private fields:
  /** The viewer's own role (null for spectators). */
  yourRole: Role | null;
  /** Fascists this viewer is permitted to know (excludes self). */
  fascists: PlayerId[];
  /** Hitler, if this viewer is permitted to know. */
  hitler: PlayerId | null;
  /** The viewer's current hand of policies, if they hold one. */
  yourHand: Policy[] | null;
  /** The viewer's own persisted investigation results (president only). */
  investigations: { target: PlayerId; party: Party }[];
  /** Peek result while the viewer's Peek power is unresolved. */
  peek: Policy[] | null;
  /** Whether this viewer can act right now. */
  canAct: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Static rule tables
// ─────────────────────────────────────────────────────────────────────────────

/** Non-Hitler role counts by player count (Hitler is always +1). */
const ROLE_SETUP: Record<number, { liberals: number; fascists: number }> = {
  5: { liberals: 3, fascists: 1 },
  6: { liberals: 4, fascists: 1 },
  7: { liberals: 4, fascists: 2 },
  8: { liberals: 5, fascists: 2 },
  9: { liberals: 5, fascists: 3 },
  10: { liberals: 6, fascists: 3 },
};

/** Executive power by fascist-track slot (index = slot-1), bucketed by count. */
const POWER_TABLE: Record<'5-6' | '7-8' | '9-10', (PowerType | null)[]> = {
  '5-6': [null, null, 'peek', 'execute', 'execute'],
  '7-8': [null, 'investigate', 'special-election', 'execute', 'execute'],
  '9-10': ['investigate', 'investigate', 'special-election', 'execute', 'execute'],
};

function powerBucket(n: number): '5-6' | '7-8' | '9-10' {
  if (n <= 6) return '5-6';
  if (n <= 8) return '7-8';
  return '9-10';
}

/** The power granted when the Nth fascist policy (1-indexed) is enacted, or null. */
function powerFor(numPlayers: number, fascistCount: number): PowerType | null {
  if (fascistCount < 1 || fascistCount > 5) return null;
  return POWER_TABLE[powerBucket(numPlayers)][fascistCount - 1] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers
// ─────────────────────────────────────────────────────────────────────────────

const nameOf = (s: State, id: PlayerId): string =>
  s.players.find((p) => p.id === id)?.name ?? id;

const playerAt = (s: State, idx: number): PlayerInfo => {
  const p = s.players[idx];
  if (!p) throw new IllegalActionError(`secret-hitler: no player at seat ${idx}`);
  return p;
};

const livingPlayers = (s: State): PlayerInfo[] => s.players.filter((p) => s.alive[p.id]);

const isAlive = (s: State, id: PlayerId): boolean => s.alive[id] === true;

/** Next living seat strictly after `from`, wrapping around. */
function nextAliveIndex(s: State, from: number): number {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (s.alive[playerAt(s, i).id]) return i;
  }
  return from;
}

/** `idx` if it is living, else the next living seat. */
function resolveAliveIndex(s: State, idx: number): number {
  return s.alive[playerAt(s, idx).id] ? idx : nextAliveIndex(s, idx);
}

/** Reshuffle the discard pile into the draw pile if fewer than 3 remain. */
function reshuffleIfNeeded(
  deck: Policy[],
  discard: Policy[],
  rng: EngineCtx['rng'],
): { deck: Policy[]; discard: Policy[] } {
  if (deck.length >= 3) return { deck, discard };
  return { deck: rng.shuffle<Policy>([...deck, ...discard]), discard: [] };
}

/** Players currently barred from a chancellor nomination by term limits. */
function termLimitedSet(s: State): PlayerId[] {
  const out: PlayerId[] = [];
  const aliveCount = livingPlayers(s).length;
  const { president, chancellor } = s.lastElected;
  if (chancellor && isAlive(s, chancellor)) out.push(chancellor);
  // The last-elected president is exempt from term limits when 5 or fewer are alive.
  if (president && isAlive(s, president) && aliveCount > 5 && !out.includes(president)) {
    out.push(president);
  }
  return out;
}

/** Which fascist-team members a viewer is permitted to know. */
function knownIdentities(s: State, viewer: PlayerId): { fascists: PlayerId[]; hitler: PlayerId | null } {
  const role = s.roles[viewer];
  const allFascists = s.players.filter((p) => s.roles[p.id] === 'fascist').map((p) => p.id);
  const hitlerId = s.players.find((p) => s.roles[p.id] === 'hitler')?.id ?? null;
  if (role === 'fascist') {
    return { fascists: allFascists.filter((id) => id !== viewer), hitler: hitlerId };
  }
  if (role === 'hitler') {
    // Hitler knows the fascists only at 5–6 players.
    return s.players.length <= 6 ? { fascists: allFascists, hitler: null } : { fascists: [], hitler: null };
  }
  return { fascists: [], hitler: null };
}

const narrate = (text: string, to?: PlayerId[]): GameEvent =>
  to ? { type: 'chat', from: '⁂', kind: 'system', text, to } : { type: 'chat', from: '⁂', kind: 'system', text };

const addLog = (s: State, text: string): State => ({ ...s, log: [...s.log, { text }] });

const onWinningTeam = (s: State, id: PlayerId, team: Team): boolean =>
  team === 'liberal' ? s.roles[id] === 'liberal' : s.roles[id] !== 'liberal';

// ─────────────────────────────────────────────────────────────────────────────
// Turn-flow helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Compute the next presidential seat, honouring special-election overrides. */
function advance(s: State): {
  presidentIndex: number;
  nextPresidentOverride: number | null;
  specialElectionReturn: number | null;
} {
  if (s.nextPresidentOverride != null) {
    return {
      presidentIndex: resolveAliveIndex(s, s.nextPresidentOverride),
      nextPresidentOverride: null,
      specialElectionReturn: s.specialElectionReturn,
    };
  }
  if (s.specialElectionReturn != null) {
    return {
      presidentIndex: resolveAliveIndex(s, s.specialElectionReturn),
      nextPresidentOverride: null,
      specialElectionReturn: null,
    };
  }
  return {
    presidentIndex: nextAliveIndex(s, s.presidentIndex),
    nextPresidentOverride: null,
    specialElectionReturn: null,
  };
}

/** Reset per-round fields and roll the presidency forward. */
function startNextNomination(s: State): Partial<State> {
  const adv = advance(s);
  return {
    presidentIndex: adv.presidentIndex,
    nextPresidentOverride: adv.nextPresidentOverride,
    specialElectionReturn: adv.specialElectionReturn,
    phase: 'nomination',
    government: null,
    chancellorNominee: null,
    presidentHand: null,
    chancellorHand: null,
    vetoRefused: false,
    peek: null,
    pendingPower: null,
    votes: {},
  };
}

function toNextNomination(s: State, events: GameEvent[]): ActionResult<State> {
  const advanced: State = { ...s, ...startNextNomination(s) };
  const line = `⁂ ${playerAt(advanced, advanced.presidentIndex).name} is the next Presidential Candidate.`;
  return { state: addLog(advanced, line), events: [...events, narrate(line)] };
}

function end(s: State, winner: Team, reason: string, events: GameEvent[]): ActionResult<State> {
  const line = `⁂ ${winner === 'liberal' ? 'The Liberals' : 'The Fascists'} win — ${reason}`;
  const ns = addLog(
    {
      ...s,
      phase: 'ended',
      winner,
      winReason: reason,
      government: null,
      presidentHand: null,
      chancellorHand: null,
      peek: null,
      pendingPower: null,
      votes: {},
    },
    line,
  );
  return { state: ns, events: [...events, narrate(line)] };
}

/** Begin resolving an executive power (fascist enactment only). */
function beginPower(s: State, power: PowerType, ctx: EngineCtx, events: GameEvent[]): ActionResult<State> {
  const pres = s.government?.president;
  if (power === 'peek') {
    const { deck, discard } = reshuffleIfNeeded(s.deck, s.discard, ctx.rng);
    const peek = deck.slice(0, 3);
    const line = '⁂ The President peers at the top of the deck…';
    const ns = addLog({ ...s, deck, discard, peek, phase: 'power', pendingPower: 'peek' }, line);
    const ev: GameEvent[] = [...events, narrate(line)];
    if (pres) ev.push({ type: 'peek', to: [pres], cards: peek });
    return { state: ns, events: ev };
  }
  const prompt: Record<Exclude<PowerType, 'peek'>, string> = {
    investigate: "must investigate a player's loyalty",
    'special-election': 'must call a Special Election',
    execute: 'must execute a player',
  };
  const line = `⁂ The President ${prompt[power]}.`;
  const ns = addLog({ ...s, phase: 'power', pendingPower: power }, line);
  return { state: ns, events: [...events, narrate(line)] };
}

/** Enact one policy onto the board, resolving wins and powers. */
function resolveEnact(s: State, policy: Policy, ctx: EngineCtx, viaChaos: boolean): ActionResult<State> {
  const enacted =
    policy === 'liberal'
      ? { liberal: s.enacted.liberal + 1, fascist: s.enacted.fascist }
      : { liberal: s.enacted.liberal, fascist: s.enacted.fascist + 1 };
  const line = `⁂ A ${policy === 'liberal' ? 'Liberal' : 'Fascist'} policy was enacted (Liberal ${enacted.liberal}, Fascist ${enacted.fascist}).`;
  const ns = addLog({ ...s, enacted }, line);
  const events: GameEvent[] = [narrate(line)];

  if (enacted.liberal >= 5) return end(ns, 'liberal', 'five Liberal policies were enacted.', events);
  if (enacted.fascist >= 6) return end(ns, 'fascist', 'six Fascist policies were enacted.', events);

  if (policy === 'fascist' && !viaChaos) {
    const power = powerFor(ns.players.length, enacted.fascist);
    if (power) return beginPower(ns, power, ctx, events);
  }
  return toNextNomination(ns, events);
}

/** Three failed elections in a row: auto-enact the top policy, reset, clear terms. */
function triggerChaos(s: State, ctx: EngineCtx): ActionResult<State> {
  const line = '⁂ Three elections failed in a row. The country is thrown into chaos!';
  let ns = addLog(s, line);
  ns = { ...ns, electionTracker: 0, lastElected: { president: null, chancellor: null } };
  const { deck, discard } = reshuffleIfNeeded(ns.deck, ns.discard, ctx.rng);
  const top = deck[0];
  if (!top) throw new IllegalActionError('secret-hitler: empty deck during chaos');
  ns = { ...ns, deck: deck.slice(1), discard };
  const res = resolveEnact(ns, top, ctx, true);
  return { state: res.state, events: [narrate(line), ...(res.events ?? [])] };
}

/** Tally a completed election and branch into legislative/failure/chaos. */
function resolveElection(s: State, ctx: EngineCtx): ActionResult<State> {
  const voters = livingPlayers(s);
  const ballots: Ballot[] = voters.map((p) => ({ voter: p.id, ja: s.votes[p.id] === true }));
  const ja = ballots.filter((b) => b.ja).length;
  const elected = ja * 2 > voters.length; // strict majority; tie fails

  const presId = playerAt(s, s.presidentIndex).id;
  const nomineeId = s.chancellorNominee;
  if (!nomineeId) throw new IllegalActionError('secret-hitler: election without a nominee');
  const resultLine = `⁂ Government (President ${nameOf(s, presId)}, Chancellor ${nameOf(s, nomineeId)}) was ${elected ? 'ELECTED' : 'REJECTED'} — Ja ${ja}, Nein ${ballots.length - ja}.`;
  let ns = addLog({ ...s, votes: {}, lastBallots: ballots }, resultLine);
  const events: GameEvent[] = [narrate(resultLine)];

  if (elected) {
    ns = {
      ...ns,
      government: { president: presId, chancellor: nomineeId },
      lastElected: { president: presId, chancellor: nomineeId },
      electionTracker: 0,
    };
    if (ns.enacted.fascist >= 3 && ns.roles[nomineeId] === 'hitler') {
      return end(ns, 'fascist', 'Hitler was elected Chancellor after three Fascist policies.', events);
    }
    const { deck, discard } = reshuffleIfNeeded(ns.deck, ns.discard, ctx.rng);
    const hand = deck.slice(0, 3);
    const drawLine = `⁂ President ${nameOf(ns, presId)} draws three policies.`;
    ns = addLog(
      {
        ...ns,
        deck: deck.slice(3),
        discard,
        presidentHand: hand,
        chancellorHand: null,
        phase: 'legislative-president',
      },
      drawLine,
    );
    return { state: ns, events: [...events, narrate(drawLine)] };
  }

  const t = ns.electionTracker + 1;
  if (t >= 3) {
    const chaos = triggerChaos({ ...ns, electionTracker: t }, ctx);
    return { state: chaos.state, events: [...events, ...(chaos.events ?? [])] };
  }
  return toNextNomination({ ...ns, electionTracker: t }, events);
}

// ─────────────────────────────────────────────────────────────────────────────
// Action handlers
// ─────────────────────────────────────────────────────────────────────────────

function handleNominate(s: State, player: PlayerId, target: PlayerId): ActionResult<State> {
  if (s.phase !== 'nomination') throw new IllegalActionError('Not the nomination phase.');
  if (playerAt(s, s.presidentIndex).id !== player) throw new IllegalActionError('You are not the presidential candidate.');
  if (!s.players.some((p) => p.id === target)) throw new IllegalActionError('No such player.');
  if (target === player) throw new IllegalActionError('You cannot nominate yourself.');
  if (!isAlive(s, target)) throw new IllegalActionError('That player is dead.');
  if (termLimitedSet(s).includes(target)) throw new IllegalActionError('That player is term-limited.');

  const line = `⁂ President ${nameOf(s, player)} nominates ${nameOf(s, target)} for Chancellor.`;
  const ns = addLog({ ...s, chancellorNominee: target, phase: 'election', votes: {} }, line);
  return { state: ns, events: [narrate(line)] };
}

function handleVote(s: State, player: PlayerId, ja: boolean, ctx: EngineCtx): ActionResult<State> {
  if (s.phase !== 'election') throw new IllegalActionError('Not the voting phase.');
  if (!isAlive(s, player)) throw new IllegalActionError('Dead players cannot vote.');
  if (s.votes[player] !== undefined) throw new IllegalActionError('You have already voted.');

  const ns: State = { ...s, votes: { ...s.votes, [player]: ja } };
  const allVoted = livingPlayers(ns).every((p) => ns.votes[p.id] !== undefined);
  if (!allVoted) return { state: ns };
  return resolveElection(ns, ctx);
}

function handleDiscard(s: State, player: PlayerId, index: number): ActionResult<State> {
  if (s.phase !== 'legislative-president') throw new IllegalActionError('Not the president legislative phase.');
  if (s.government?.president !== player) throw new IllegalActionError('You are not the president.');
  const hand = s.presidentHand;
  if (!hand) throw new IllegalActionError('No policies to discard.');
  if (!Number.isInteger(index) || index < 0 || index >= hand.length) throw new IllegalActionError('Invalid policy index.');

  const discarded = hand[index]!;
  const remaining = hand.filter((_, i) => i !== index);
  const line = '⁂ The President discards one policy and passes two to the Chancellor.';
  const ns = addLog(
    {
      ...s,
      discard: [...s.discard, discarded],
      presidentHand: null,
      chancellorHand: remaining,
      phase: 'legislative-chancellor',
    },
    line,
  );
  return { state: ns, events: [narrate(line)] };
}

function handleEnact(s: State, player: PlayerId, index: number, ctx: EngineCtx): ActionResult<State> {
  if (s.phase !== 'legislative-chancellor') throw new IllegalActionError('Not the chancellor legislative phase.');
  if (s.government?.chancellor !== player) throw new IllegalActionError('You are not the chancellor.');
  const hand = s.chancellorHand;
  if (!hand) throw new IllegalActionError('No policies to enact.');
  if (!Number.isInteger(index) || index < 0 || index >= hand.length) throw new IllegalActionError('Invalid policy index.');

  const policy = hand[index]!;
  const other = hand.filter((_, i) => i !== index);
  const base: State = { ...s, discard: [...s.discard, ...other], chancellorHand: null };
  return resolveEnact(base, policy, ctx, false);
}

function handleProposeVeto(s: State, player: PlayerId): ActionResult<State> {
  if (s.phase !== 'legislative-chancellor') throw new IllegalActionError('Not the chancellor legislative phase.');
  if (s.government?.chancellor !== player) throw new IllegalActionError('You are not the chancellor.');
  if (s.enacted.fascist < 5) throw new IllegalActionError('Veto is only available after five Fascist policies.');
  if (s.vetoRefused) throw new IllegalActionError('The President already refused a veto this session.');

  const line = `⁂ Chancellor ${nameOf(s, player)} proposes to veto this agenda.`;
  const ns = addLog({ ...s, phase: 'veto-pending' }, line);
  return { state: ns, events: [narrate(line)] };
}

function handleVetoResponse(s: State, player: PlayerId, agree: boolean, ctx: EngineCtx): ActionResult<State> {
  if (s.phase !== 'veto-pending') throw new IllegalActionError('No veto is pending.');
  if (s.government?.president !== player) throw new IllegalActionError('You are not the president.');

  if (!agree) {
    const line = '⁂ The President refuses the veto. The Chancellor must enact a policy.';
    const ns = addLog({ ...s, phase: 'legislative-chancellor', vetoRefused: true }, line);
    return { state: ns, events: [narrate(line)] };
  }

  const line = '⁂ The veto succeeds — both policies are discarded.';
  const discarded = s.chancellorHand ?? [];
  let ns = addLog({ ...s, discard: [...s.discard, ...discarded], chancellorHand: null }, line);
  const events: GameEvent[] = [narrate(line)];
  const t = ns.electionTracker + 1;
  if (t >= 3) {
    const chaos = triggerChaos({ ...ns, electionTracker: t }, ctx);
    return { state: chaos.state, events: [...events, ...(chaos.events ?? [])] };
  }
  ns = { ...ns, electionTracker: t };
  return toNextNomination(ns, events);
}

function requireTarget(s: State, player: PlayerId, target: PlayerId | undefined): PlayerId {
  if (!target) throw new IllegalActionError('This power requires a target.');
  if (!s.players.some((p) => p.id === target)) throw new IllegalActionError('No such player.');
  if (target === player) throw new IllegalActionError('You cannot target yourself.');
  if (!isAlive(s, target)) throw new IllegalActionError('That player is dead.');
  return target;
}

function handleUsePower(s: State, player: PlayerId, target: PlayerId | undefined, ctx: EngineCtx): ActionResult<State> {
  if (s.phase !== 'power' || !s.pendingPower) throw new IllegalActionError('No power to use.');
  if (s.government?.president !== player) throw new IllegalActionError('You are not the president.');
  const power = s.pendingPower;

  if (power === 'peek') {
    const line = '⁂ The President returns the policies to the top of the deck.';
    const ns = addLog({ ...s, peek: null, pendingPower: null }, line);
    return toNextNomination(ns, [narrate(line)]);
  }

  if (power === 'investigate') {
    const t = requireTarget(s, player, target);
    if (s.investigated.includes(t)) throw new IllegalActionError('That player has already been investigated.');
    const party: Party = s.roles[t] === 'liberal' ? 'liberal' : 'fascist';
    const prior = s.investigations[player] ?? [];
    const line = `⁂ The President investigates ${nameOf(s, t)}'s loyalty.`;
    const ns = addLog(
      {
        ...s,
        investigated: [...s.investigated, t],
        investigations: { ...s.investigations, [player]: [...prior, { target: t, party }] },
        pendingPower: null,
      },
      line,
    );
    return toNextNomination(ns, [
      narrate(line),
      { type: 'investigation', to: [player], target: t, party },
    ]);
  }

  if (power === 'special-election') {
    const t = requireTarget(s, player, target);
    const targetIdx = s.players.findIndex((p) => p.id === t);
    const line = `⁂ Special Election: ${nameOf(s, t)} will be the next Presidential Candidate.`;
    const ns = addLog(
      {
        ...s,
        nextPresidentOverride: targetIdx,
        specialElectionReturn: nextAliveIndex(s, s.presidentIndex),
        pendingPower: null,
      },
      line,
    );
    return toNextNomination(ns, [narrate(line)]);
  }

  // execute
  const t = requireTarget(s, player, target);
  const line = `⁂ The President executes ${nameOf(s, t)}.`;
  const ns = addLog({ ...s, alive: { ...s.alive, [t]: false }, pendingPower: null }, line);
  const events: GameEvent[] = [narrate(line)];
  if (s.roles[t] === 'hitler') {
    return end(ns, 'liberal', 'Hitler was executed.', events);
  }
  return toNextNomination(ns, events);
}

// ─────────────────────────────────────────────────────────────────────────────
// Engine
// ─────────────────────────────────────────────────────────────────────────────

export const engine: GameEngine<State, Action, View> = {
  meta: {
    id: 'secret-hitler',
    name: 'Secret Hitler',
    tagline: 'Trust no chancellor. Especially that one.',
    minPlayers: 5,
    maxPlayers: 10,
    supportsSpectators: true,
  },

  init(players: GamePlayer[], ctx: EngineCtx): State {
    const sorted = [...players]
      .sort((a, b) => a.seat - b.seat)
      .map((p) => ({ id: p.id, name: p.name, seat: p.seat }));
    const n = sorted.length;
    const setup = ROLE_SETUP[n];
    if (!setup) throw new IllegalActionError(`secret-hitler: unsupported player count ${n}`);

    const roleList: Role[] = [
      ...Array.from({ length: setup.liberals }, (): Role => 'liberal'),
      ...Array.from({ length: setup.fascists }, (): Role => 'fascist'),
      'hitler',
    ];
    const shuffledRoles = ctx.rng.shuffle<Role>(roleList);
    const roles: Record<PlayerId, Role> = {};
    const alive: Record<PlayerId, boolean> = {};
    sorted.forEach((p, i) => {
      roles[p.id] = shuffledRoles[i]!;
      alive[p.id] = true;
    });

    const deck = ctx.rng.shuffle<Policy>([
      ...Array.from({ length: 6 }, (): Policy => 'liberal'),
      ...Array.from({ length: 11 }, (): Policy => 'fascist'),
    ]);
    const firstPres = ctx.rng.int(n);

    return {
      players: sorted,
      roles,
      alive,
      deck,
      discard: [],
      enacted: { liberal: 0, fascist: 0 },
      presidentIndex: firstPres,
      nextPresidentOverride: null,
      specialElectionReturn: null,
      phase: 'nomination',
      chancellorNominee: null,
      government: null,
      lastElected: { president: null, chancellor: null },
      electionTracker: 0,
      votes: {},
      lastBallots: null,
      presidentHand: null,
      chancellorHand: null,
      vetoRefused: false,
      investigated: [],
      investigations: {},
      peek: null,
      pendingPower: null,
      log: [{ text: `⁂ The game begins. ${sorted[firstPres]!.name} is the first Presidential Candidate.` }],
      winner: null,
      winReason: null,
    };
  },

  applyAction(state: State, player: PlayerId, action: Action, ctx: EngineCtx): ActionResult<State> {
    if (state.phase === 'ended') throw new IllegalActionError('The game is over.');
    if (!state.players.some((p) => p.id === player)) throw new IllegalActionError('You are not in this game.');

    switch (action.type) {
      case 'nominate':
        return handleNominate(state, player, action.target);
      case 'vote':
        return handleVote(state, player, action.ja, ctx);
      case 'discardPolicy':
        return handleDiscard(state, player, action.index);
      case 'enactPolicy':
        return handleEnact(state, player, action.index, ctx);
      case 'proposeVeto':
        return handleProposeVeto(state, player);
      case 'vetoResponse':
        return handleVetoResponse(state, player, action.agree, ctx);
      case 'usePower':
        return handleUsePower(state, player, action.target, ctx);
      default:
        throw new IllegalActionError(`Unknown action: ${(action as { type: string }).type}`);
    }
  },

  view(state: State, viewer: PlayerId | null): View {
    const ended = state.phase === 'ended';
    const publicPlayers: PublicPlayer[] = state.players.map((p) => ({
      id: p.id,
      name: p.name,
      seat: p.seat,
      alive: state.alive[p.id] === true,
    }));

    // Whose input the game is waiting on.
    let waitingOn: PlayerId[] = [];
    switch (state.phase) {
      case 'nomination':
        waitingOn = [playerAt(state, state.presidentIndex).id];
        break;
      case 'election':
        waitingOn = livingPlayers(state)
          .filter((p) => state.votes[p.id] === undefined)
          .map((p) => p.id);
        break;
      case 'legislative-president':
      case 'veto-pending':
      case 'power':
        waitingOn = state.government ? [state.government.president] : [];
        break;
      case 'legislative-chancellor':
        waitingOn = state.government ? [state.government.chancellor] : [];
        break;
      default:
        waitingOn = [];
    }

    // Viewer-private projection.
    const yourRole = viewer ? state.roles[viewer] ?? null : null;
    const known = viewer && yourRole ? knownIdentities(state, viewer) : { fascists: [], hitler: null };

    let yourHand: Policy[] | null = null;
    if (viewer && state.government) {
      if (state.phase === 'legislative-president' && state.government.president === viewer) {
        yourHand = state.presidentHand;
      } else if (
        (state.phase === 'legislative-chancellor' || state.phase === 'veto-pending') &&
        state.government.chancellor === viewer
      ) {
        yourHand = state.chancellorHand;
      }
    }

    const peek =
      viewer && state.phase === 'power' && state.pendingPower === 'peek' && state.government?.president === viewer
        ? state.peek
        : null;

    const investigations = viewer ? state.investigations[viewer] ?? [] : [];

    return {
      phase: state.phase,
      players: publicPlayers,
      enacted: { ...state.enacted },
      electionTracker: state.electionTracker,
      deckCount: state.deck.length,
      discardCount: state.discard.length,
      presidentCandidate: playerAt(state, state.presidentIndex).id,
      chancellorNominee: state.phase === 'election' ? state.chancellorNominee : null,
      government: state.government ? { ...state.government } : null,
      termLimited: termLimitedSet(state),
      investigated: [...state.investigated],
      pendingPower: state.pendingPower,
      lastBallots: state.lastBallots ? state.lastBallots.map((b) => ({ ...b })) : null,
      log: state.log.map((l) => ({ ...l })),
      waitingOn,
      winner: state.winner,
      winReason: state.winReason,
      roles: ended ? state.players.map((p) => ({ player: p.id, role: state.roles[p.id]! })) : null,
      yourRole,
      fascists: known.fascists,
      hitler: known.hitler,
      yourHand,
      investigations: investigations.map((r) => ({ ...r })),
      peek: peek ? [...peek] : null,
      canAct: viewer ? waitingOn.includes(viewer) : false,
    };
  },

  status(state: State): GameStatus {
    if (state.winner) {
      const winners = state.players.filter((p) => onWinningTeam(state, p.id, state.winner!)).map((p) => p.id);
      return { phase: 'ended', winners, summary: state.winReason ?? '' };
    }
    return { phase: 'active' };
  },
};
