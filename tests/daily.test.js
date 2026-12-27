// The table of the day: the same fair layout for everyone from the date alone, and the rules for clearing it in visits.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { isFair } from '../src/rules/daily.js';
import { GAME_VERSION, parseGame } from '../src/app/savedgame.js';
import { P, check } from './helpers.js';
import { ball, must, off, pot, referee, shot, toGame } from './builders.js';
import { seeded } from '../src/rng.js';

/** @import { DrillGame, Game } from './builders.js' */

const { ctx, table, res, next } = referee(7);
const DAY = '2026-12-27';
const daily = (/** @type {string | undefined} */ day = DAY, seed = 1) =>
  /** @type {DrillGame} */ (toGame(RU.newGame('drill', { params: P, rng: seeded(seed) }, table, { drill: 'daily', day })));
const at = (/** @type {Game} */ g) => JSON.stringify(g.balls.map(b => [b.id, b.x, b.y]));
const days = (/** @type {string} */ from, /** @type {number} */ n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i*864e5).toISOString().slice(0, 10));
const throws = (/** @type {() => void} */ f) => { try { f(); return false; } catch { return true; } };

// --- the layout
// Everyone playing a day must get this table, on every version of the page: if a pin moves, so does every past day.
/** @type {Record<string, [number, number, number][]>} */
const PINNED = {
  '2026-12-27': [[0, 0.3175, 0.3175], [1, 1.1056346638379735, 0.4367458667432191], [2, 1.6105470010827296, 1.151413278571819], [3, 1.7462745061302558, 0.4535093476545764], [4, 2.406602900638699, 0.21504364130278117], [5, 0.8032899767435389, 0.564044597604731], [6, 1.73252069037311, 0.7288579059898737], [7, 0.7932708280717489, 0.997154951695993], [8, 0.5656771114061236, 0.38992649219558806], [9, 2.221002231451019, 0.9969221557964336]],
  '2028-02-29': [[0, 0.3175, 0.3175], [1, 2.3728159779832234, 0.9292984468867769], [2, 0.2028477797848871, 0.46408731985474], [3, 1.2929580220614327, 0.4958880326404585], [4, 0.39385466111974093, 0.8842253281829646], [5, 2.4056208835077237, 0.20458229124015195], [6, 1.4197191493001418, 0.8017974278204607], [7, 2.282213849342463, 0.48674339852010595], [8, 1.0384217485896894, 1.002600965652021], [9, 0.09469632340093376, 0.36169252883269215]],
};
for (const [day, want] of Object.entries(PINNED)) check(`${day} is the table it always was, to the last bit`, () => [JSON.stringify(RU.dailyLayout(day, P)) === JSON.stringify(want)]);
check('the caller\'s random source does not reach the layout, and another day is another table', () => [at(daily(DAY, 1)) === at(daily(DAY, 99)) && at(daily()) !== at(daily('2026-12-28'))]);
{ const all = days('2026-01-01', 3653).map(d => RU.dailyLayout(d, P));
  check('ten years of days: every table is fair and no two are the same', () => [all.every(l => isFair(l, P)) && new Set(all.map(l => JSON.stringify(l))).size === all.length, `${all.length} days`]); }
{ // each edit makes one fault in a layout that is otherwise fair
  const L = P.L, W = P.W, R = P.R, base = () => /** @type {[number, number, number][]} */ ([[0, L/8, W/4], [1, L*0.4, W/2], [2, L*0.8, W*0.7]]);
  const put = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) => { const l = base(); l[i] = [i, x, y]; return l; };
  check('control: a layout with two open balls is fair', () => [isFair(base(), P)]);
  for (const [name, l] of /** @type {const} */ ([['two balls touching', put(2, L*0.4 + 2*R, W/2)], ['a ball on the cue ball', put(2, L/8 + R, W/4)], ['a ball on a cushion', put(2, L*0.3, R)], ['a ball hanging in a corner', put(2, L - 3.1*R, W - 3.1*R)]]))
    check(`not fair: ${name}`, () => [!isFair(l, P)]);
  // six balls, one on each lane from the middle ball; the outer six are open themselves
  const x = L*0.4, y = W/2, ring = [[0, 0], [L, 0], [0, W], [L, W], [L/2, 0], [L/2, W]].map(([px, py], i) => { const d = Math.hypot(px - x, py - y), f = i < 4 ? 0.3 : 0.5; return /** @type {[number, number, number]} */ ([i + 2, x + (px - x)*f*(i < 4 ? 1 : 0.35/d), y + (py - y)*f*(i < 4 ? 1 : 0.6/d)]); });
  const boxed = /** @type {[number, number, number][]} */ ([[0, L/8, W/4], [1, x, y], ...ring]);
  /** The boxed layout with the ball on the bottom-right lane swapped for the cue ball. */
  const cueInLane = () => /** @type {[number, number, number][]} */ (boxed.filter(b => b[0] !== 0).map(b => b[0] === 3 ? [0, b[1], b[2]] : b));
  // the 1 on the long string, its corner lanes blocked, only the side pocket left, met at 45° or not
  const only = (/** @type {number} */ x) => { const y = W/2; return /** @type {[number, number, number][]} */ ([[0, L/8, W/4], [1, x, y],
    ...[[0, 0], [L, 0], [0, W], [L, W]].map(([px, py], i) => /** @type {[number, number, number]} */ ([i + 2, x + (px - x)*0.3, y + (py - y)*0.3]))]); };
  check('a side pocket counts at 45° or less, not past it', () => [isFair(only(L/2 - W*0.45), P) && !isFair(only(L/2 - W*0.55), P)]);
  check('the cue ball blocks no lane, being in hand', () => { return [isFair(cueInLane(), P) && !isFair(boxed, P)]; });
  check('not fair: a ball with every pocket blocked; it is fair with one lane opened', () => [!isFair(boxed, P) && isFair(boxed.filter(b => b[0] !== 3), P)]);
}
check('a day is a real date written YYYY-MM-DD', () => [RU.isDay('2028-02-29') && !['2027-02-29', '2027-2-9', '27-02-09', '2027-13-01', '', '2027-01-01T00:00', undefined, null, 20270101].some(d => RU.isDay(d))]);
check('a table of the day without a day is refused', () => [throws(() => RU.newGame('drill', ctx, table, { drill: 'daily' })) && throws(() => daily('someday'))]);

// --- clearing it
const line = (/** @type {DrillGame} */ g) => RU.GAMES.drill.scoreLine(g.st.players[0], g.st, table);
{ let g = daily();
  check('it opens with nine balls, ball in hand anywhere, on visit 1', () => [g.balls.length === 10 && g.balls.every(b => b.on) && g.st.inHand === 'anywhere' && line(g) === 'visit 1 · 9 balls left', `${line(g)} | ${g.st.msg}`]);
  g = res(g, shot({ first: 4, pots: [pot(g, 4, 0)] })); g = res(g, shot({ first: 1, pots: [pot(g, 1, 2), pot(g, 7, 3)] }));
  check('any ball in any order keeps the visit going, from where the cue ball lies', () => [g.st.inHand === 'none' && g.st.drill.tries === 0 && g.st.drill.score === 3 && g.st.drill.best === 3 && g.st.msg === '6 balls left.', g.st.msg]);
  const lie = at(g); g = res(g, shot({ first: 2 }));
  check('a miss ends the visit: the next starts at once with ball in hand on the same balls', () => [at(g) === lie && !g.st.choice && g.st.inHand === 'anywhere' && g.st.drill.tries === 1 && g.st.turn === 0 && g.st.drill.streak === 0 && line(g) === 'visit 2 · 6 balls left' && g.st.msg === 'No ball went in. Visit 2: ball in hand, 6 balls left.', g.st.msg]);
  g = res(g, shot({ first: 2, pots: [pot(g, 2, 0)] }));
  check('the run starts again with the visit', () => [g.st.run === 1 && g.st.players[0].stats.bestRun === 3 && g.st.drill.best === 3, `run ${g.st.run}`]);
  g = res(g, shot({ first: 3, scratch: true, pots: [pot(g, 3, 1)] }));
  check('a scratch ends the visit and its ball comes back', () => [ball(g, 3).on && g.st.drill.score === 4 && g.st.drill.tries === 2 && g.st.msg === 'Scratch. Visit 3: ball in hand, 5 balls left. The 3 is back on the foot spot.', g.st.msg]);
  off(g, [5]); g = res(g, shot({ first: 5, jumped: [5], pots: [pot(g, 6, 1)] }));
  check('so does a ball knocked off the table: it and the potted ball both come back', () => [ball(g, 5).on && ball(g, 6).on && g.st.drill.score === 4 && g.st.drill.tries === 3 && /^A ball left the table\. Visit 4/.test(g.st.msg), g.st.msg]);
  g = res(g, shot());
  check('hitting nothing ends the visit', () => [g.st.drill.tries === 4 && /^No ball hit\. Visit 5/.test(g.st.msg), g.st.msg]);
  off(g, [5, 6, 8, 9]); const lost = structuredClone(g);
  g = res(g, shot({ first: 3, pots: [pot(g, 3, 0)] }));
  check('the last ball clears the table, and the clearing visit counts', () => [g.st.winner === 0 && RU.matchOver(g.st) && g.st.drill.tries === 5 && g.st.msg === 'Table cleared in 5 visits.' && line(g) === 'visit 5 · 0 balls left', g.st.msg]);
  const s = res(lost, shot({ first: 3, scratch: true, pots: [pot(lost, 3, 0)] }));
  check('a scratch on the last ball does not clear it', () => [s.st.winner == null && ball(s, 3).on && s.st.drill.score === 8, s.st.msg]);
  check('playing it again lays out the same day from visit 1', () => { const n = next(g); return [at(n) === at(daily()) && n.st.drill.day === DAY && n.st.drill.tries === 0 && n.st.winner == null]; }); }
{ let g = daily();
  for (let id = 1; id <= 9; id++) g = res(g, shot({ first: id, pots: [pot(g, id, 2)] }));
  check('nine balls without a miss is one visit', () => [g.st.drill.tries === 1 && g.st.msg === 'Table cleared in 1 visit.', g.st.msg]); }
check('the saved game keeps the day; a table of the day without one, or another drill with one, is refused', () => {
  const g = daily(), save = (/** @type {(d: any) => void} */ edit = () => {}) => { const s = structuredClone(g); edit(s.st.drill); return JSON.stringify({ v: GAME_VERSION, snap: { balls: s.balls, match: s.st, pockets: 'regulation', cloth: 't860', potted: [] }, level: null, rackXp: 0 }); };
  return [parseGame(save())?.snap.match.drill?.day === DAY && ![(/** @type {any} */ d) => { delete d.day; }, (/** @type {any} */ d) => { d.day = '2026-02-30'; }, (/** @type {any} */ d) => { d.key = 'stop'; }].some(e => parseGame(save(e)))];
});

// --- with real physics: a stroke at the ghost ball, from ball in hand straight behind it, pots a ball on the real table
{ const g = daily(), o = ball(g, 9), p = table.pockets[3], d = Math.hypot(p.mx - o.x, p.my - o.y), ux = (p.mx - o.x)/d, uy = (p.my - o.y)/d;
  Object.assign(ball(g, 0), { x: o.x - ux*0.3, y: o.y - uy*0.3 });
  const phi = Math.atan2(uy, ux), w = PP.createWorld({ balls: g.balls.map(PP.cloneBall) });
  const call = RU.buildCall(RU.GAMES.drill, g.st, w.balls, PP.aimQuery(P, w.balls, phi), { ball: null, pocket: null }, false, table.pockets);
  PP.strike(P, must(w.balls[0]), { phi, theta: 0, a: 0, b: 0, V: 1.2 });
  for (let n = 0; PP.anyMoving(w) && n < 60000; n++) PP.step(w);
  const out = res({ st: g.st, balls: w.balls }, RU.shotRecord(w.events, g.st, call));
  check('real physics: the 9 straight into the corner leaves eight', () => [out.st.drill?.score === 1 && out.st.drill.tries === 0, out.st.msg]); }
