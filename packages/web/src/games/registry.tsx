import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ChatMessage, GameId } from '@parlour/shared';

/**
 * The contract every game UI implements. `V`/`A` are the game's view and
 * action types; the shell treats them opaquely. `you` is your playerId, or
 * null when you're on the bench (spectating).
 */
export interface GameUIProps<V = unknown, A = { type: string }> {
  view: V;
  send: (action: A) => void; // wraps { type: 'gameAction', action }
  you: string | null;
  players: { id: string; name: string; seat: number }[];
  onEvent: (cb: (e: { type: string; [k: string]: unknown }) => void) => () => void;
  sendChat: (text: string) => void;
  chat: ChatMessage[];
}

export interface GameUIEntry {
  Component: LazyExoticComponent<ComponentType<GameUIProps>>;
  /** Games where chat IS the game (drawasaurus) hide the shell's chat panel. */
  hideShellChat?: boolean;
}

/** Stable per-game registry. Game agents replace the modules, not this map. */
export const gameUIs: Record<GameId, GameUIEntry> = {
  codenames: { Component: lazy(() => import('./codenames/Codenames')) },
  drawasaurus: { Component: lazy(() => import('./drawasaurus/Drawasaurus')), hideShellChat: true },
  chess: { Component: lazy(() => import('./chess/Chess')) },
  chess4: { Component: lazy(() => import('./chess4/Chess4')) },
  bughouse: { Component: lazy(() => import('./bughouse/Bughouse')) },
  gartic: { Component: lazy(() => import('./gartic/Gartic')) },
  werewolf: { Component: lazy(() => import('./werewolf/Werewolf')) },
  'secret-hitler': { Component: lazy(() => import('./secret-hitler/SecretHitler')) },
  tetris: { Component: lazy(() => import('./tetris/Tetris')) },
  hanabi: { Component: lazy(() => import('./hanabi/Hanabi')) },
  'seven-wonders': { Component: lazy(() => import('./seven-wonders/SevenWonders')) },
  karts: { Component: lazy(() => import('./karts/Karts')) },
};
