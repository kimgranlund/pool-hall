// The steps from a photo to the best play, as a list: an icon, a name and a score each. The photo dialog, the plays screen's
// wait and its answer each hold one. Drawn when a step changes, never per frame.

import { drawIcon, icons } from './icons.js';
import { el } from './scene.js';

/** @typedef {import('../app/photosteps.js').Step} Step */

/** @type {Readonly<Record<Step['key'], keyof typeof icons>>} */
const ICON = { open: 'photo', table: 'stepTable', balls: 'stepBalls', numbers: 'stepNumber', sights: 'stepSight', camera: 'stepAngle', size: 'stepSize', places: 'stepPlace', check: 'pass', shots: 'stepShot', playouts: 'stepRepeat', best: 'stepBest' };
/** @param {Step} s */
export const scoreText = ({ state, score }) => state === 'done' ? typeof score === 'number' ? `${Math.round(100*score)}%` : score ?? 'Done' : state === 'now' ? 'Working' : '–';

/** @param {readonly HTMLElement[]} roots lists that show the same steps; one with data-means says under each name what its score counts */
export function createStepsView(roots) {
  return {
    /** @param {readonly Step[]} steps */
    render(steps) {
      for (const root of roots) {
        if ([...root.children].map(e => /** @type {HTMLElement} */ (e).dataset.step).join() !== steps.map(s => s.key).join()) root.replaceChildren(...steps.map(s => {
          const row = document.createElement('li'); row.dataset.step = s.key; row.append(drawIcon(icons[ICON[s.key]]));
          const name = el('stepname', row, 'span'); name.textContent = s.name; if ('means' in root.dataset) el('', name, 'small').textContent = s.means;
          el('stepscore', row, 'span'); return row;
        }));
        steps.forEach((s, i) => {
          const row = /** @type {HTMLElement} */ (root.children[i]), score = /** @type {HTMLElement} */ (row.lastElementChild), text = scoreText(s);
          if (score.textContent !== text) score.textContent = text;
          if (row.dataset.state === s.state) return;
          row.dataset.state = s.state;
          if (s.state === 'now') { row.setAttribute('aria-current', 'step'); if (root.checkVisibility()) row.scrollIntoView({ block: 'nearest' }); } else row.removeAttribute('aria-current');
        });
      }
    },
  };
}
