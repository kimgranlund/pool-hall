import { DEFAULT_PARAMS as P, buildTable, makeBall } from '../src/physics/index.js';
import { B, Mapping, SETS, colorOf, lamps } from '../src/view/scene.js';
import { buildStatic } from '../src/view/table.js';
import { makeBallView, renderBall } from '../src/view/balls.js';

// Every set occupies the same crop of the real table. Keep each number in the
// same position under the same light so only the ball finish changes.
function draw(root, set, width, height, button) {
  const lights = lamps(P), table = buildTable(P);
  const cell = button.getBoundingClientRect();
  const free = button.querySelector('code').getBoundingClientRect().top - cell.top;
  const radius = Math.min(cell.width * .34, free * .38);
  const map = new Mapping(P, radius / P.R);
  const left = width / 2 - map.X(P.L / 2), top = height / 2 - map.Y(P.W / 2);
  const scene = document.createElement('div');
  scene.className = set === SETS.traditional ? 'table nospots' : 'table';
  scene.dataset.plain = '';   // sixteen still balls don't need the light pass: they keep the plain shadows
  scene.style.cssText = `width:${(P.L + 2 * B) * map.k}px;height:${(P.W + 2 * B) * map.k}px;
    left:${left}px;top:${top}px;--r:${radius}px;--b:${B * map.k}px`;
  const { casts } = buildStatic(scene, map, table, lights);
  const columns = Math.round(width / cell.width);
  for (let id = 0; id < 16; id++) {
    const x = (id % columns + .5) * cell.width;
    const y = Math.floor(id / columns) * cell.height + free / 2;
    const ball = makeBall(id, ...map.toWorld(x - left, y - top));
    const view = makeBallView(id, map, set, casts);
    scene.append(view.ball);
    renderBall(view, ball, map, table, lights, 0, true);
  }
  root.replaceChildren(scene);
}

export function colourBalls(game, sheet, select) {
  const host = document.getElementById('colour-balls');
  for (const { value: key, text: label } of game.querySelector('#set').options) {
    const set = SETS[key];
    const panel = document.createElement('article');
    panel.dataset.set = key;
    const title = document.createElement('h4');
    title.textContent = label;
    const grid = document.createElement('div');
    grid.className = 'ball-sheet';
    const crop = document.createElement('div');
    crop.className = 'ball-sheet-cloth';
    crop.setAttribute('aria-hidden', 'true');
    const root = crop.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [sheet];
    grid.append(crop);
    for (let id = 0; id < 16; id++) {
      const colour = id ? colorOf(set, id) : set.ivory;
      const button = document.createElement('button');
      button.dataset.ball = id;
      button.ariaLabel = [label, id ? 'Ball ' + id : 'Cue ball', colour].join(' · ');
      const code = document.createElement('code');
      code.textContent = colour;
      code.style.setProperty('--swatch', colour);
      button.append(code);
      button.onclick = () => select(key, id);
      grid.append(button);
    }
    panel.append(title, grid);
    host.append(panel);
    new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width) draw(root, set, width, height, grid.querySelector('button'));
    }).observe(grid);
  }
}
