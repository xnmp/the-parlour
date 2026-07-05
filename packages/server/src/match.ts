import { createRng } from '@parlour/shared';
import type {
  ActionResult,
  AnyGameEngine,
  EngineCtx,
  GameEvent,
  GameMeta,
  GamePlayer,
  GameStatus,
  PlayerId,
} from '@parlour/shared';

type Action = { type: string; [key: string]: unknown };

/**
 * Wraps a single engine instance for the duration of one match. This is the
 * ONLY place the server touches an engine: it owns the state, the seq counter,
 * the seeded rng, and the tick timer. Everything else works against this
 * façade, so the engine contract stays isolated and testable.
 */
export class Match {
  readonly players: GamePlayer[];
  private readonly engine: AnyGameEngine;
  private readonly rng;
  private readonly nowFn: () => number;
  private state: unknown;
  private seqValue = 0;
  private interval: ReturnType<typeof setInterval> | null = null;

  constructor(engine: AnyGameEngine, players: GamePlayer[], seed: number, now: () => number) {
    this.engine = engine;
    this.players = players;
    this.nowFn = now;
    this.rng = createRng(seed);
    this.state = engine.init(players, this.ctx());
  }

  private ctx(): EngineCtx {
    // now is sampled per-call; the rng instance persists and advances.
    return { now: this.nowFn(), rng: this.rng };
  }

  get meta(): GameMeta {
    return this.engine.meta;
  }

  get seq(): number {
    return this.seqValue;
  }

  view(viewer: PlayerId | null): unknown {
    return this.engine.view(this.state, viewer);
  }

  status(): GameStatus {
    return this.engine.status(this.state);
  }

  /** Apply one action, advancing state + seq. Rethrows engine errors. */
  apply(player: PlayerId, action: Action): ActionResult<unknown> {
    const result = this.engine.applyAction(this.state, player, action, this.ctx());
    this.state = result.state;
    this.seqValue += 1;
    return result;
  }

  /**
   * Start the tick loop, if the game is time-driven. `onTick` is invoked only
   * when a tick actually changed state (engine returned non-null).
   */
  beginTicking(onTick: (events: GameEvent[]) => void): void {
    const ms = this.engine.meta.tickIntervalMs;
    const tick = this.engine.tick;
    if (!ms || !tick) return;
    this.interval = setInterval(() => {
      const result = tick(this.state, this.ctx());
      if (result === null) return;
      this.state = result.state;
      this.seqValue += 1;
      onTick(result.events ?? []);
    }, ms);
  }

  /** Idempotently stop the tick loop. Always called on end/abort. */
  stop(): void {
    if (this.interval !== null) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }
}
