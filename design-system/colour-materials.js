// These are crops of production geometry. Keep the table in world coordinates
// so the light map falls on each surface in exactly the same place as in play.
import { createController } from '../src/app/controller.js';
import { makeBall } from '../src/physics/index.js';
import { AMB, B, lamps, Mapping } from '../src/view/scene.js';
import { buildStatic } from '../src/view/table.js';
import { buildCue, buildOverlay, renderOverlay } from '../src/view/overlay.js';

const $ = id => document.getElementById('colour-' + id);
export function materialSamples(sheet) {
  const controller = createController({ game: 'nine', seed: 9 });
  controller.setAim(0);
  controller.setPower(0);
  const model = controller.model();
  const { params: P } = model;
  const lights = lamps(P);
  const patches = ['bed','edge','walnut','nickel','stick'];
  for (const id of patches) {
    const host = $(id);
    const root = host.attachShadow({ mode:'open' });
    root.adoptedStyleSheets = [sheet];
    const draw = () => {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w) return;
      const table = document.createElement('div');
      table.className = 'table';
      const finish = id === 'walnut' || id === 'nickel';
      table.dataset.rail = id === 'nickel' ? 'black' : 'walnut';
      table.dataset.metal = id === 'nickel' ? 'nickel' : 'bronze';
      const k = finish ? Math.min(w / .58, h / .4) : id === 'edge' ? h / .157 : id === 'stick' ? w / .19 : w / 1.25;
      const M = new Mapping(P, k);
      const x = id === 'stick' ? P.L * .75 - .08 : id === 'edge' ? P.L / 3 : P.L / 2;
      const y = id === 'edge' ? P.W + .013 : P.W / 2;
      table.style.cssText = 'width:' + (P.L + 2*B)*k + 'px;height:' + (P.W + 2*B)*k +
        'px;--r:' + M.r + 'px;--b:' + B*k + 'px;left:' + (finish ? 0 : w/2 - M.X(x)) +
        'px;top:' + (finish ? 0 : h/2 - M.Y(y)) + 'px';
      const { lampGroups } = buildStatic(table, M, model.table, lights);
      if (id === 'stick') {
        const overlay = buildOverlay(table, M, model, lampGroups);
        buildCue(overlay, table);
        const balls = [makeBall(0, P.L * .75, P.W / 2)];
        renderOverlay(overlay, M, { ...model, balls }, lights, { guide:false });
      }
      table.querySelector('.lightmap').hidden = !$('lamps').checked;
      root.replaceChildren(table);
    };
    new ResizeObserver(draw).observe(host);
  }
  function update() {
    const lit = $('lamps').checked;
    for (const id of patches) {
      const map = $(id).shadowRoot.querySelector('.lightmap');
      if (map) map.hidden = !lit;
    }
    $('light-note').textContent = lit
      ? 'The three lamps and ' + Math.round(AMB * 100) + '% ambient light shade these crops. Turn lighting off to isolate the weave, cushion gradients and finishes.'
      : 'Table lighting is off for the material crops. The weave and painted gradients remain. The balls and live games keep their own lighting.';
  }
  $('lamps').onchange = update;
  update();
}
