import type { AnyGameEngine, GameId } from '@parlour/shared';
import { engine as codenames } from './games/codenames/engine.js';
import { engine as drawasaurus } from './games/drawasaurus/engine.js';
import { engine as chess } from './games/chess/engine.js';
import { engine as chess4 } from './games/chess4/engine.js';
import { engine as bughouse } from './games/bughouse/engine.js';
import { engine as gartic } from './games/gartic/engine.js';
import { engine as werewolf } from './games/werewolf/engine.js';
import { engine as secretHitler } from './games/secret-hitler/engine.js';
import { engine as tetris } from './games/tetris/engine.js';
import { engine as hanabi } from './games/hanabi/engine.js';
import { engine as sevenWonders } from './games/seven-wonders/engine.js';
import { engine as karts } from './games/karts/engine.js';

export const engines: Record<GameId, AnyGameEngine> = {
  codenames,
  drawasaurus,
  chess,
  chess4,
  bughouse,
  gartic,
  werewolf,
  'secret-hitler': secretHitler,
  tetris,
  hanabi,
  'seven-wonders': sevenWonders,
  karts,
};

export const gameIds = Object.keys(engines) as GameId[];
