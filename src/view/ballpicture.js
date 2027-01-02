// A flat picture of one ball, to choose it by: its colours from the game's own set, and its number upright.

import { colorOf, endsOf } from './scene.js';

const NS = 'http://www.w3.org/2000/svg';
let made = 0;
export const ballName = (/** @type {number} */ id) => id ? `The ${id}` : 'Cue ball';

/** @param {number} id @param {import('./scene.js').BallSet} set @param {number} px how wide it is drawn */
export function ballPicture(id, set, px) {
  const svg = document.createElementNS(NS, 'svg'), clip = `ballpic${made++}`;
  /** @param {string} tag @param {Record<string, string | number>} at @param {Element} [into] */
  const add = (tag, at, into = svg) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); into.append(e); return e; };
  for (const [k, v] of Object.entries({ viewBox: '0 0 32 32', width: px, height: px, 'aria-hidden': 'true' })) svg.setAttribute(k, String(v));
  svg.classList.add('ballpic');
  add('circle', { cx: 16, cy: 16, r: 15, fill: id > 8 ? endsOf(set) : id ? colorOf(set, id) : set.ivory });
  if (id > 8 && set.dart) { add('circle', { cx: 16, cy: 16, r: 15, fill: colorOf(set, id) }); add('circle', { cx: 16, cy: 16, r: 12, fill: set.ivory }); }   // seen from the end, where its number is
  else if (id > 8) { add('circle', { cx: 16, cy: 16, r: 15 }, add('clipPath', { id: clip })); add('rect', { x: 0, y: 8, width: 32, height: 16, fill: colorOf(set, id), 'clip-path': `url(#${clip})` }); }
  if (set.ends && id >= 8) add('circle', { class: 'rim', cx: 16, cy: 16, r: 15 });   // black at the edge: a hairline keeps its outline on a dark panel
  if (id) { add('circle', { cx: 16, cy: 16, r: 7.5, fill: set.ivory }); add('text', { x: 16, y: 20, 'text-anchor': 'middle' }).textContent = String(id); }
  return svg;
}
