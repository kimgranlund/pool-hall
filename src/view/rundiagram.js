// A planned run-out as a pool book draws it, for the coach's chat: the table as the player stands at it, one shot at a time, with the balls
// drawn larger than life so their numbers can be read at this size. The list beside it changes the shot.

import { ballPicture } from './ballpicture.js';
import { el } from './scene.js';

/** @typedef {import('../app/tablerun.js').TableRun} TableRun */

const NS = 'http://www.w3.org/2000/svg';
/** The rails' width and a ball's drawn radius, m. */
const RAIL = 0.1, BALL = 0.068;

/** @param {HTMLElement} into @param {TableRun} run @param {number} step the shot shown, or -1 for the balls as they lie @param {() => import('./scene.js').BallSet} set */
function draw(into, run, step, set) {
  const { seen, bed: { params: P, table } } = run, shot = run.plan.shots[step], svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${-RAIL} ${-RAIL} ${seen.w + 2*RAIL} ${seen.h + 2*RAIL}`); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', shot ? `Shot ${step + 1}: ${run.words[step].pot}.` : 'The balls as they lie.');
  const add = (/** @type {string} */ tag, /** @type {Record<string, string | number>} */ at) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); svg.append(e); return e; };
  const at = (/** @type {readonly [number, number]} */ [x, y]) => seen.at(x, y);
  /** A path has a point every fiftieth of a second; those too near each other to see are left out. */
  const thin = (/** @type {readonly [number, number][]} */ way) => way.reduce((out, p, i) => {
    const q = out.at(-1); if (!q || i === way.length - 1 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02) out.push(p); return out;
  }, /** @type {[number, number][]} */ ([]));
  const path = (/** @type {readonly [number, number][]} */ way, /** @type {string} */ cls) => add('polyline', { class: cls, points: thin(way).map(p => at(p).map(v => v.toFixed(3)).join()).join(' ') });
  add('rect', { class: 'runrail', x: -RAIL, y: -RAIL, width: seen.w + 2*RAIL, height: seen.h + 2*RAIL, rx: RAIL }); add('rect', { class: 'runcloth', x: 0, y: 0, width: seen.w, height: seen.h });
  for (const i of [1, 2, 3, 5, 6, 7]) for (const y of [-RAIL/2, P.W + RAIL/2]) { const [cx, cy] = at([P.L*i/8, y]); add('circle', { class: 'runsight', cx, cy, r: 0.012 }); }
  for (const i of [1, 2, 3]) for (const x of [-RAIL/2, P.L + RAIL/2]) { const [cx, cy] = at([x, P.W*i/4]); add('circle', { class: 'runsight', cx, cy, r: 0.012 }); }
  table.pockets.forEach((p, i) => { const [cx, cy] = at([p.mx, p.my]); add('circle', { class: shot?.stroke.pocket === i ? 'runpocket on' : 'runpocket', cx, cy, r: 0.07 }); });
  if (shot) { path(shot.way, 'runway runobj'); path(shot.cue, 'runway'); const [cx, cy] = at(shot.to); add('circle', { class: 'runend', cx, cy, r: BALL }); }
  for (const b of shot?.balls ?? run.layout.balls) { const pic = ballPicture(b.id, set(), 2*BALL), [x, y] = at([b.x, b.y]); pic.setAttribute('x', String(x - BALL)); pic.setAttribute('y', String(y - BALL)); svg.append(pic); }
  into.replaceChildren(svg);
}

/** @param {HTMLElement} into @param {TableRun} run @param {{ set: () => import('./scene.js').BallSet, busy: boolean }} how busy: more shots are coming, so the newest is shown */
export function writeRun(into, run, { set, busy }) {
  const at = el('runplan', into), fig = el('runfig', at), list = el('runshots', at, 'ol'), say = el('runsay', into, 'p'), { words } = run;
  at.toggleAttribute('data-upright', run.seen.h > run.seen.w);
  const show = (/** @type {number} */ i) => {
    draw(fig, run, i, set); list.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    say.replaceChildren(); const w = words[i]; if (!w) return;
    el('', say, 'b').textContent = `${w.pot}. `.replace(/^/, 'The '); say.append(`${w.how[0].toUpperCase()}${w.how.slice(1)}. ${w.cue[0].toUpperCase()}${w.cue.slice(1)}.${w.tough && !busy ? ' This is the one to get right.' : ''}`);
  };
  words.forEach((w, i) => {
    const b = el('ui-button', el('', list, 'li'), 'button'); b.setAttribute('type', 'button'); b.dataset.variant = 'quiet'; b.append(ballPicture(w.ball, set(), 22)); el('', b, 'span').textContent = w.pocket; if (w.tough && !busy) b.dataset.tough = '';
    b.setAttribute('aria-label', `Shot ${i + 1}: the ${w.pot}`); b.addEventListener('click', () => show(i));
  });
  show(busy ? words.length - 1 : words.length ? 0 : -1);
}
