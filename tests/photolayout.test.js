// The layout read from a photo, checked by hand: what is flagged, what each correction does, and what confirm refuses.
import { DEFAULT_PARAMS as P, createWorld, makeBall, step } from '../src/physics/index.js';
import { bedOf, createLayoutCheck, rests } from '../src/app/photolayout.js';
import { seeded } from '../src/rng.js';
import { check } from './helpers.js';

const R = P.R, W = 2*R;
/** @param {number} id @param {number} x @param {number} y @param {number} [sure] */
const ball = (id, x, y, sure = 1) => ({ id, x, y, sure });
/** @param {...ReturnType<typeof ball>} balls */
const open = (...balls) => createLayoutCheck({ size: '9ft', balls });
/** @param {ReturnType<typeof open>} c */
const doubts = c => c.model().balls.map(b => b.doubt).join();
const is = (/** @type {unknown} */ a, /** @type {unknown} */ b) => /** @type {[boolean, string]} */ ([JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a)]);
const throws = (/** @type {() => void} */ f) => { try { f(); return false; } catch { return true; } };

check('a clear reading is confirmed as read, number and place', () => {
  const c = open(ball(0, 0.5, 0.6), ball(3, 1.5, 0.4));
  return is(c.confirm(), { checked: true, size: '9ft', balls: [{ id: 0, x: 0.5, y: 0.6 }, { id: 3, x: 1.5, y: 0.4 }] });
});
check('an unsure ball blocks confirm, which selects it, until it is approved', () => {
  const c = open(ball(0, 0.5, 0.6), ball(3, 1.5, 0.4, 0.5)), first = c.confirm(), at = c.model().selected;
  c.approve(); return [first === null && at === 1 && c.confirm() !== null];
});
check('the same number twice is flagged on both and cannot be approved, only relabelled', () => {
  const c = open(ball(0, 0.5, 0.6), ball(5, 1.5, 0.4), ball(5, 1.8, 0.4)), before = doubts(c);
  c.select(2); c.approve(); const still = c.confirm();
  c.select(2); c.label(7);
  return [before === ',same,same' && still === null && doubts(c) === ',,' && c.confirm() !== null, before];
});
check('a number taken from another ball swaps, and that ball is flagged', () => {
  const c = open(ball(1, 0.5, 0.6), ball(2, 1.5, 0.4)); c.select(0); c.label(2);
  return is(c.model().balls.map(b => [b.id, b.doubt]), [[2, null], [1, 'unsure']]);
});
check('touching balls read a little inside each other are set apart; read far inside they are flagged', () => {
  const near = open(ball(1, 1, 0.6), ball(2, 1 + W*0.85, 0.6)), far = open(ball(1, 1, 0.6), ball(2, 1 + W*0.5, 0.6));
  const [a, b] = near.model().balls;
  return [doubts(near) === ',' && b.x - a.x >= W && doubts(far) === 'overlap,overlap', doubts(far)];
});
check('a ball read a little inside a cushion is set on it; read far outside it is flagged', () => {
  const near = open(ball(1, 1, R*0.8)), far = open(ball(1, 1, -R));
  return [near.model().balls[0].y === R && doubts(near) === '' && doubts(far) === 'place'];
});
check('a ball hanging in a pocket mouth keeps its place; one past the slate edge or in a jaw does not rest', () => {
  const NINE = bedOf('9ft'), p = NINE.table.pockets[0], at = (/** @type {number} */ d) => ({ x: p.mx + p.ax*d, y: p.my + p.ay*d }), hang = at(p.shelf*0.9), c = open(ball(9, hang.x, hang.y));
  return [hang.x < R && rests(hang, NINE) && c.model().balls[0].x === hang.x && !rests(at(p.shelf*1.1), NINE) && !rests({ x: 0.01, y: 0.07 }, NINE) && !rests({ x: 0.07, y: 0.01 }, NINE)];
});
check('a drag stops beside a ball in the way and one undo takes the whole drag back', () => {
  const c = open(ball(1, 1, 0.6), ball(2, 2, 0.6)); c.select(0); c.begin();
  for (let i = 0; i <= 20; i++) c.move(1 + i*0.05, 0.6);
  const [a, b] = c.model().balls, gap = Math.hypot(a.x - b.x, a.y - b.y); c.undo();
  return [gap >= W && c.model().balls[0].x === 1 && !c.model().canUndo, `gap ${gap}`];
});
check('add, remove and start over; a change takes the confirmation back', () => {
  const c = open(ball(0, 0.5, 0.6), ball(1, P.L/2, P.W/2)); c.confirm(); c.select(0); c.move(0.6, 0.6); const moved = c.model().confirmed;
  c.confirm(); const was = c.model().confirmed;
  c.add(); const added = c.model(); c.remove(); const gone = c.model(); c.add(); c.reset();
  return [moved === null && !!was && added.confirmed === null && added.balls[2].id === 2 && added.selected === 2 && gone.balls.length === 2 && gone.missing[0] === 2 && c.model().balls.length === 2];
});
check('undo brings back the ball that was selected, not another in its place', () => {
  const c = open(ball(1, 0.5, 0.6), ball(2, 1, 0.6), ball(3, 1.5, 0.6)); c.select(1); c.remove(); c.select(0); c.undo();
  return is([c.model().selected, c.model().balls.length], [1, 3]);
});
check('a ball pressed against a cushion by its neighbour still finds the room beside it', () => {
  const c = open(ball(1, 1, R + 0.05), ball(2, 1, R)); c.select(1); c.approve(); const [a, b] = c.model().balls;
  return [doubts(c) === ',' && b.y >= R && Math.hypot(a.x - b.x, a.y - b.y) >= W && Math.abs(b.x - 1) < 0.03, JSON.stringify(b)];
});
check('no cue ball is ball in hand; no object ball cannot be confirmed', () => [open(ball(4, 1, 0.5)).confirm() !== null && open(ball(0, 1, 0.5)).confirm() === null]);
check('an unknown table size, a number off the rack, a broken place or no balls is refused', () => [
  throws(() => createLayoutCheck({ size: /** @type {any} */ ('6ft'), balls: [ball(1, 1, 0.5)] })) && throws(() => open(ball(16, 1, 0.5))) && throws(() => open(ball(1, NaN, 0.5))) && throws(() => open())]);
check('a ball read past the end of a 7 ft bed is flagged, and one hung in its pocket stays', () => {
  const bed = bedOf('7ft'), p = bed.table.pockets[3], hung = { x: p.mx + p.ax*p.shelf*0.9, y: p.my + p.ay*p.shelf*0.9 };
  const c = createLayoutCheck({ size: '7ft', balls: [ball(0, 0.5, 0.5), ball(3, 2.2, 0.5), ball(9, hung.x, hung.y)] }), m = c.model().balls;
  return [c.bed.params.L === 1.9304 && m[1].doubt === 'place' && m[1].x === 1.9304 - R && m[2].doubt === null && m[2].x === hung.x, JSON.stringify(m)];
});
check('another size moves the balls with the bed and keeps their numbers; trying all three comes back exactly, and undo and Start over go back', () => {
  const c = open(ball(0, 1.27, 0.635), ball(3, 2.54 - R, 0.4), ball(4, 0.5, 0.5), ball(5, 0.5 + W, 0.5)); c.select(2); c.label(7); const was = JSON.stringify(c.model().balls);
  c.size('7ft'); const small = c.model(), mid = small.balls[0], rail = small.balls[1];
  const moved = small.size === '7ft' && Math.abs(mid.x - 1.9304/2) < 1e-9 && Math.abs(rail.x - (1.9304 - R)) < 1e-9 && small.balls[2].id === 7 && Math.abs(small.balls[3].x - small.balls[2].x - W) < 2e-4;
  c.size('8ft'); c.size('9ft'); const round = JSON.stringify(c.model().balls) === was;
  c.undo(); const undone = c.model().size === '8ft' && c.bed.params.size === '8ft' && Math.abs(c.model().balls[0].x - 2.2352/2) < 1e-9; c.size('7ft'); c.reset(); const m = c.model();
  return [moved && round && undone && m.size === '9ft' && m.balls[2].id === 4, JSON.stringify([moved, round, undone, small.balls])];
});
check('a ball moved between two changes of size keeps its new place, in the bed\'s own measure', () => {
  const c = open(ball(0, 1, 0.5), ball(3, 1.6, 0.4)); c.size('8ft'); c.select(1); c.begin(); c.move(2.2352/4, 0.3); c.size('7ft'); const b = c.model().balls[1];
  return [Math.abs(b.x - 1.9304/4) < 1e-9 && Math.abs(b.y - 0.3*1.9304/2.2352) < 1e-9, JSON.stringify(b)];
});
/** Checked apart from the module: the engine leaves the ball on the table, and it is a radius clear of every cushion and jaw. @param {{ id: number, x: number, y: number }} b @param {import('../src/contracts').Params} [params] */
const stays = (b, params = P) => {
  const w = createWorld({ params, balls: [makeBall(1, b.x, b.y)] }), t = w.table;
  step(w, 1/1000);
  return w.balls[0].on && !w.events.length && t.points.every(p => Math.hypot(p.x - b.x, p.y - b.y) >= p.r + R - 1e-9)
    && t.segs.every(s => { const u = (b.x - s.ax)*s.tx + (b.y - s.ay)*s.ty; return u < 0 || u > s.len || Math.abs((b.x - s.ax)*s.nx + (b.y - s.ay)*s.ny) >= R - 1e-9; });
};
for (const size of /** @type {const} */ (['7ft', '8ft', '9ft'])) check(`${size}: whatever is dragged, relabelled, added or resized, a confirmed layout is one that can lie on the table`, () => {
  const rng = seeded(7); let done = 0;
  for (let n = 0; n < 200; n++) {
    const c = createLayoutCheck({ size, balls: Array.from({ length: 1 + Math.floor(rng()*15) }, () => ball(Math.floor(rng()*16), rng()*P.L*1.1 - 0.1, rng()*P.W*1.1 - 0.1, rng())) });
    if (n % 2) { c.size(size === '9ft' ? '7ft' : '9ft'); if (n % 4 > 1) { c.select(0); c.begin(); c.move(rng()*2, rng()); c.size(size); } }
    for (let k = 0; k < 60; k++) {
      c.next(); const i = c.model().selected; if (i == null) break;
      const free = c.model().missing[0];
      if (c.model().balls[i].doubt === 'same' && free !== undefined) c.label(free);
      else if (rng() < 0.1) c.remove(); else if (rng() < 0.1) c.add(); else if (rng() < 0.5) { c.begin(); c.move(rng()*3 - 0.2, rng()*1.7 - 0.2); } else c.approve();
    }
    const out = c.confirm(); if (!out) continue;
    done++;
    const ok = out.size === c.bed.params.size && out.balls.every((b, i) => stays(b, c.bed.params) && out.balls.every((o, j) => j <= i || (o.id !== b.id && Math.hypot(o.x - b.x, o.y - b.y) >= W)));
    if (!ok) return [false, JSON.stringify(out)];
  }
  return [done > 150, `${done} of 200 confirmed`];
});
