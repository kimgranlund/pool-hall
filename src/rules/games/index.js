import { eight } from './eight.js';
import { rotation } from './rotation.js';
import { straight } from './straight.js';
import { onepocket } from './onepocket.js';
import { bank } from './bank.js';
import { drill } from '../drills.js';

/** @type {Record<import('../../contracts').GameKey, import('../../contracts').GameDef>} */
export const GAMES = { eight, nine: rotation(9, false), ten: rotation(10, true), straight, onepocket, bank, drill };
