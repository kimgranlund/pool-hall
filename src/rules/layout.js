// Table layouts the rules own: spots, rack shapes and the racks for each game.
// Positions come from the params' table size; randomness comes from the caller's Rng.

import { makeBall, randomOrientation } from '../physics/ball.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').Board} Board */
/** @typedef {import('../contracts').RuleCtx} RuleCtx */
/** @typedef {import('../contracts').Rng} Rng */

/** @param {Params} P */
export const footSpot = P => ({ x: 3*P.L/4, y: P.W/2 });
/** @param {Params} P */
export const headSpot = P => ({ x: P.L/4, y: P.W/2 });
/** Head string: ball in hand "in the kitchen" stays left of it. @param {Params} P */
export const kitchenX = P => P.L/4;
/** bottom-right and top-right corners (the foot end is on the right) */
export const FOOT_POCKETS = /** @type {const} */ ([1, 3]);

/** @param {readonly BallState[]} balls */
export const objOn = balls => balls.filter(b => b.on && b.id !== 0);
/** @param {readonly BallState[]} balls */
export const lowest = balls => Math.min(...objOn(balls).map(b => b.id));
/** @param {readonly BallState[]} balls @param {number} id */
export const ballById = (balls, id) => balls.find(b => b.id === id);
/** @param {readonly BallState[]} balls */
export function cueOf(balls) {
  const c = ballById(balls, 0);
  if (!c) throw new Error('no cue ball on the board');
  return c;
}

/** @param {Params} P @param {readonly BallState[]} balls @param {number} x @param {number} y @param {BallState} skip */
const occupied = (P, balls, x, y, skip) => balls.some(b => b.on && b !== skip && Math.hypot(b.x - x, b.y - y) < 2*P.R + 1e-4);

/** Spot a ball on the foot spot, or the nearest free point behind it on the long string (WPA). */
/** @param {Board} board @param {number} id @param {Params} P */
export function spot(board, id, P) {
  const b = ballById(board.balls, id); if (!b) return;
  const FOOT = footSpot(P), step = 2*P.R + 2e-4;
  let x = FOOT.x;
  while (occupied(P, board.balls, x, FOOT.y, b) && x < P.L - P.R) x += step;
  if (x >= P.L - P.R) { x = FOOT.x; while (occupied(P, board.balls, x, FOOT.y, b) && x > P.R) x -= step; }
  Object.assign(b, { on: true, x, y: FOOT.y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, pocket: null });
}
/** @param {Board} board @param {readonly {id: number}[]} pots @param {Params} P */
export function spotAll(board, pots, P) { for (const p of pots) spot(board, p.id, P); }

/** @template T @param {T[]} a @param {Rng} rng @returns {T[]} */
export const shuffle = (a, rng) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng()*(i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Space between the rack's outer balls and the drawn outline, m: the outline is traced round the rack frame. */
export const RACK_MARGIN = 0.004;
/**
 * The outline traced round a triangle rack on the cloth (14.1 reracks into it): the triangle through the
 * outer slots' centres, pushed out by R + RACK_MARGIN on every side. An equilateral triangle's vertex moves
 * twice the side offset, away from the centroid. @param {Params} P @param {readonly number[]} rows
 * @returns {[number, number][]}
 */
export function rackOutline(P, rows) {
  const s = slots(P, rows), last = rows[rows.length - 1], n = s.length;
  if (rows.some((k, i) => k !== i + 1)) throw new Error('rackOutline needs a triangle rack (rows 1, 2, 3, ...)');
  const v = [s[0], s[n - last], s[n - 1]], cx = (v[0].x + v[1].x + v[2].x)/3, cy = (v[0].y + v[1].y + v[2].y)/3, d = 2*(P.R + RACK_MARGIN);
  return v.map(p => { const dx = p.x - cx, dy = p.y - cy, l = Math.hypot(dx, dy); return /** @type {[number, number]} */ ([p.x + dx/l*d, p.y + dy/l*d]); });
}

/** Rack positions (apex on the foot spot, rows toward the foot rail). rows: slot count per row. */
/** @param {Params} P @param {readonly number[]} rows */
export function slots(P, rows) {
  const gap = 5e-5, FOOT = footSpot(P), R = P.R;
  /** @type {{x: number, y: number}[]} */ const out = [];
  rows.forEach((n, r) => { for (let j = 0; j < n; j++) out.push({ x: FOOT.x + r*Math.sqrt(3)*(R + gap), y: FOOT.y + (j - (n - 1)/2)*2*(R + gap) }); });
  return out;
}
export const TRI15 = [1, 2, 3, 4, 5], TRI10 = [1, 2, 3, 4], DIAMOND = [1, 2, 3, 2, 1];

/**
 * Place balls: order[i] goes into slot i; null leaves a slot empty. Keeps the cue ball and `keep`.
 * @param {Board} board @param {readonly number[]} rows @param {readonly (number | null)[]} order @param {RuleCtx} ctx @param {BallState[]} [keep]
 */
export function placeRack(board, rows, order, ctx, keep = []) {
  const P = ctx.params, sl = slots(P, rows), H = headSpot(P);
  const cue = ballById(board.balls, 0) || makeBall(0, H.x, H.y);
  const balls = [cue, ...keep];
  sl.forEach((s, i) => { const id = order[i]; if (id == null) return; const b = makeBall(id, s.x, s.y); randomOrientation(b, ctx.rng); balls.push(b); });
  board.balls = balls.sort((a, b) => a.id - b.id);
}
/** @param {Board} board @param {Params} P */
export function resetCue(board, P) {
  const H = headSpot(P);
  Object.assign(cueOf(board.balls), { on: true, x: H.x, y: H.y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, pocket: null });
}

/** @type {Record<'eight' | 'nine' | 'ten' | 'straight' | 'random15' | 'bank9', (board: Board, ctx: RuleCtx, keep?: BallState[]) => void>} */
export const racks = {
  eight(board, ctx) {   // 8 in the centre, a solid and a stripe in the back corners (WPA)
    const rng = ctx.rng;
    const solids = shuffle([1, 2, 3, 4, 5, 6, 7], rng), stripes = shuffle([9, 10, 11, 12, 13, 14, 15], rng);
    const cornerS = /** @type {number} */ (solids.pop()), cornerT = /** @type {number} */ (stripes.pop());
    const rest = shuffle([...solids, ...stripes], rng);
    const order = /** @type {number[]} */ (new Array(15)); order[4] = 8; order[10] = rng() < 0.5 ? cornerS : cornerT; order[14] = order[10] === cornerS ? cornerT : cornerS;
    for (let i = 0; i < 15; i++) if (order[i] == null) order[i] = /** @type {number} */ (rest.pop());
    placeRack(board, TRI15, order, ctx);
  },
  nine(board, ctx) { const rest = shuffle([2, 3, 4, 5, 6, 7, 8], ctx.rng); placeRack(board, DIAMOND, [1, ...rest.splice(-3).reverse(), 9, ...rest.reverse()], ctx); },
  ten(board, ctx) { const rest = shuffle([2, 3, 4, 5, 6, 7, 8, 9], ctx.rng); placeRack(board, TRI10, [1, ...rest.splice(-3).reverse(), 10, ...rest.reverse()], ctx); },
  straight(board, ctx, keep = []) {   // 14.1: 1 and 5 on the back corners
    const rest = shuffle([2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], ctx.rng);
    placeRack(board, TRI15, rest.slice(0, 10).concat([1, rest[10], rest[11], rest[12], 5]), ctx, keep);
  },
  random15(board, ctx) { placeRack(board, TRI15, shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], ctx.rng), ctx); },
  bank9(board, ctx) { placeRack(board, DIAMOND, shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], ctx.rng), ctx); },
};
