/** Game metadata, sourced from the engine registry (never duplicated here). */
import type { GameId, GameMeta } from '@parlour/shared';
export declare const gameMetas: Record<GameId, GameMeta>;
/** Games in the order they appear on the lobby wall. */
export declare const orderedGameIds: readonly GameId[];
export declare const playerRange: (m: GameMeta) => string;
//# sourceMappingURL=metas.d.ts.map