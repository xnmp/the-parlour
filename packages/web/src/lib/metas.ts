/** Game metadata, sourced from the engine registry (never duplicated here). */
import type { GameId, GameMeta } from '@parlour/shared';
import { engines, gameIds } from '@parlour/games';

export const gameMetas: Record<GameId, GameMeta> = Object.fromEntries(
  gameIds.map((id) => [id, engines[id].meta]),
) as Record<GameId, GameMeta>;

/** Games in the order they appear on the lobby wall. */
export const orderedGameIds: readonly GameId[] = gameIds;

export const playerRange = (m: GameMeta): string =>
  m.minPlayers === m.maxPlayers ? `${m.minPlayers}` : `${m.minPlayers}–${m.maxPlayers}`;
