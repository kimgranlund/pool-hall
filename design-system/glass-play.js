import { applyGlass } from './glass.js';
import { deviceView, states } from './moments.js';

const scenes = [
  ['welcome', 'Welcome'],
  ['setup', 'Match setup', '#oblenv'],
  ['settings-play', 'Game settings'],
  ['equipment', 'Equipment'],
  ['toolbar', 'Toolbar'],
  ['play-more', 'More tools'],
  ['spin-offset', 'Spin and cue angle'],
  ['power-medium', 'Shot power'],
  ['replay-seek-500', 'Paused replay'],
  ['choice', 'Pocket choice'],
  ['result', 'Rack won']
];

async function paint({ doc, phone }, status) {
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./game-glass.css', import.meta.url);
  await new Promise((resolve, reject) => {
    link.onload = resolve;
    link.onerror = () => reject(new Error('Glass stylesheet unavailable'));
    doc.head.append(link);
  });
  if (!doc.defaultView) return;
  Object.assign(doc.documentElement.dataset, {
    material:'glass', finish:'glass', lighting:'lit', chroma:'colour', delineation:'fill', pointer:phone ? 'coarse' : 'fine'
  });
  const panes = new Map();
  for (const node of doc.querySelectorAll('#gamebar,#moremenu,.right,#stroke-actions,#settings,.obpanel,#obwelcome,#endcard,#choicecard')) {
    const id = 'pool-lens-' + panes.size;
    panes.set(node, id);
    node.dataset.pane = id;
    node.style.setProperty('--lens', 'url(#' + id + ')');
  }
  applyGlass(doc, () => panes, (clear, lens) => {
    status.textContent = !clear ? 'Opaque fallback' : lens ? 'Glass with refraction' : 'Glass with blur';
  });
}

export function glassPlay() {
  const host = document.getElementById('glass-host');
  const menu = document.getElementById('glass-scene');
  const status = document.getElementById('glass-status');
  const devices = document.querySelectorAll('#glass-devices button');
  const scales = document.querySelectorAll('#glass-scale button');
  const query = new URLSearchParams(location.search);
  const layout = query.get('glass');
  let phone = layout ? layout === 'phone' : matchMedia('(max-width:760px)').matches;
  let active = false, actual = false, dispose = [];
  for (const [id,label] of scenes) menu.add(new Option(label,id,false,id === query.get('scene')));

  function zoom() {
    for (const button of scales) button.ariaPressed = String(actual === (button.dataset.zoom === 'actual'));
    for (const button of host.querySelectorAll('.view-heading button')) {
      if (button.ariaPressed !== String(actual)) button.click();
    }
  }

  function render() {
    dispose.forEach(stop => stop());
    status.textContent = '';
    const [id,label,focus] = scenes[menu.selectedIndex];
    const scene = states.find(item => item.id === id);
    host.dataset.view = phone ? 'phone' : 'desktop';
    for (const button of devices) button.ariaPressed = String(button.dataset.view === host.dataset.view);
    dispose = ['Current','Liquid glass'].map((name, index) => {
      const stop = deviceView({
        ...scene, label:name + ' · ' + label, specimen:true, keepFocus:true, placeholder:!active,
        async run(ctx) {
          if (index) await paint(ctx, status);
          await scene.run(ctx);
        }
      }, phone, host, (_,doc,target) => focus ? doc.querySelector(focus) : target);
      const heading = host.lastElementChild.querySelector('.view-heading');
      heading.querySelector('h3').textContent = name;
      heading.querySelector('button').hidden = true;
      return stop;
    });
    zoom();
  }
  for (const button of devices) button.onclick = () => {
    if (button.ariaPressed === 'true') return;
    phone = button.dataset.view === 'phone';
    render();
  };
  for (const button of scales) button.onclick = () => {
    actual = button.dataset.zoom === 'actual';
    zoom();
  };
  menu.onchange = document.getElementById('glass-reset').onclick = render;
  // Reserve the pair's height before navigation, without running offscreen games.
  render();
  new IntersectionObserver(([entry]) => {
    if (active === entry.isIntersecting) return;
    active = entry.isIntersecting;
    render();
  }, {rootMargin:'600px 0px'}).observe(host);
}
