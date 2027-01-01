// A planned run-out in words (src/app/ai/runout.js), for the coach's chat: pockets named as the player sees the table, position in
// diamonds, and spin as players of their level say it. Claude is given these words, and the page shows the same ones.

import { centreBallSpeed } from '../physics/index.js';

/** @typedef {import('./ai/runout.js').RunPlan} RunPlan */
/** @typedef {import('./ai/runout.js').RunShot} RunShot */
/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').SkillKey} SkillKey */
/** The table as it lies before the player: w across and h away from them, m; at: a place on it, from its far left corner. @typedef {{ w: number, h: number, at: (x: number, y: number) => [number, number] }} Seen */
/** pot: the ball and its pocket; how: speed and spin; cue: what the cue ball does and what it leaves; tough: the one most often missed.
 * @typedef {{ ball: number, pocket: string, pot: string, how: string, cue: string, tough: boolean }} ShotWords */
/** The rail the player stands nearest, by the table's own axes. @typedef {'x0' | 'xL' | 'y0' | 'yW'} Near */

/** The rail nearest the camera: a ball there shows widest. @param {Params} P @param {(at: { x: number, y: number }) => { d: number }} place where a ball shows in the photo, and how wide @returns {Near} */
export function nearRail({ L, W }, place) {
  const at = /** @type {[Near, number, number][]} */ ([['y0', L/2, 0], ['yW', L/2, W], ['x0', 0, W/2], ['xL', L, W/2]]);
  return at.map(([k, x, y]) => ({ k, d: place({ x, y }).d })).reduce((a, b) => b.d > a.d ? b : a).k;
}
/** @param {Params} P @param {Near} near @returns {Seen} */
export function seenFrom({ L, W }, near) {
  if (near === 'y0') return { w: L, h: W, at: (x, y) => [x, W - y] };
  if (near === 'yW') return { w: L, h: W, at: (x, y) => [L - x, y] };
  return near === 'x0' ? { w: W, h: L, at: (x, y) => [W - y, L - x] } : { w: W, h: L, at: (x, y) => [y, x] };
}
/** @param {Seen} seen @param {{ mx: number, my: number }} pocket */
export function pocketSeen(seen, { mx, my }) {
  const [x, y] = seen.at(mx, my), across = x < seen.w*0.25 ? 'left' : x > seen.w*0.75 ? 'right' : '', away = y < seen.h*0.25 ? 'far' : y > seen.h*0.75 ? 'near' : '';
  return across && away ? `${away} ${across} corner` : `${away || across} side`;
}

const DEG = 180/Math.PI;
/** Cue ball speeds a word stands for, m/s: the game's own steps (src/view/hud.js, `powerText`). */
const PACE = /** @type {const} */ ([[1.34, 'soft'], [3.13, 'medium'], [6.26, 'firm'], [Infinity, 'hard']]);
/** A cut under this reads as straight, degrees; the cue ball rolling less than this stays put, diamonds. */
const STRAIGHT = 4, STAYS = 0.4;
/** Tip offsets under the first read as none; from the second on, as full (fractions of the ball's radius). */
const LITTLE = 0.08, FULL = 0.45;
const halves = (/** @type {number} */ n) => { const h = Math.round(n*2)/2, whole = Math.floor(h); return h < 1 ? 'half a diamond' : `${whole}${h > whole ? '½' : ''} diamond${h === 1 ? '' : 's'}`; };
const cutOf = (/** @type {RunShot} */ s) => Math.round(Math.abs(s.cut)*DEG);

/** @param {RunShot} s @param {boolean} plain for a player who may not know the terms */
function spin({ stroke: { a, b }, side, cut }, plain) {
  const high = Math.abs(b) < LITTLE ? '' : plain ? `a ${Math.abs(b) >= FULL ? 'good way' : 'little'} ${b > 0 ? 'above' : 'below'} centre` : `${Math.abs(b) >= FULL ? '' : 'a touch '}${b > 0 ? 'high' : 'low'}`;
  const hand = a > 0 ? 'right' : 'left', english = Math.abs(a) < LITTLE ? '' : plain ? `a little to the ${hand}` : Math.abs(cut)*DEG < STRAIGHT ? `${hand} english` : `${(side === 'left') === (a > 0) ? 'outside' : 'inside'} english`;
  return [high, english].filter(Boolean).join(plain ? ' and ' : ' with ') || (plain ? 'centre of the cue ball' : 'centre ball');
}

/** Each shot of a plan in words. @param {RunPlan} plan @param {Params} P @param {readonly { mx: number, my: number }[]} pockets @param {Seen} seen @param {SkillKey} level @returns {ShotWords[]} */
export function runWords({ shots }, P, pockets, seen, level) {
  const plain = level === 'beginner' || level === 'club', diamond = P.L/8, worst = Math.min(...shots.map(s => s.made.hits));
  return shots.map((s, i) => {
    const pocket = pocketSeen(seen, pockets[s.stroke.pocket]), deg = cutOf(s), next = shots[i + 1];
    const cut = s.kind === 'bank' ? 'a bank' : s.kind === 'combo' ? 'a combination' : deg < STRAIGHT ? 'straight in' : plain ? `${deg < 20 ? 'a slight' : deg < 45 ? 'a medium' : 'a thin'} cut to the ${s.side}` : `${deg}° cut to the ${s.side}`;
    const speed = centreBallSpeed(P, s.stroke.V), pace = /** @type {readonly [number, string]} */ (PACE.find(([v]) => speed < v))[1];
    const rolls = s.rolls/diamond, off = [...(s.rails ? [s.rails === 1 ? 'one rail' : `${s.rails} rails`] : []), ...s.bumps.map(id => `the ${id}`)], moves = rolls < STAYS && !s.bumps.length ? 'stops where it hits' : `rolls ${halves(rolls)}${off.length ? ` off ${off.join(' and ')}` : ''}`;
    const leaves = !next ? '' : cutOf(next) < STRAIGHT ? `, straight in on the ${next.stroke.ball}` : plain ? `, for the ${next.stroke.ball}` : `, leaving ${cutOf(next)}° on the ${next.stroke.ball}`;
    return { ball: s.stroke.ball, pocket, pot: `${s.stroke.ball} in the ${pocket}, ${cut}`, how: `${pace}, ${spin(s, plain)}`, cue: `cue ball ${moves}${leaves}`, tough: shots.length > 1 && s.made.hits === worst && shots.findIndex(x => x.made.hits === worst) === i };
  });
}
