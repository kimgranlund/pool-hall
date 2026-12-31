import { deviceView, states } from './moments.js';
import { articleExample } from './type-measure.js';
import { createController } from '../src/app/controller.js';
import { cuesFor } from '../src/app/cues.js';
import { CLOTHS } from '../src/physics/index.js';

const $ = id => document.getElementById('colour-' + id);
const scenes = new Map(states.map(s => [s.id, s]));
const rack = createController({ game:'eight', seed:9 }).snapshot();
for (const id of ['rack', 'table']) scenes.set(id, {
  id, label:'8-ball', target:'#table',
  async run(ctx) {
    ctx.p.controller.restore(rack);
    if (id === 'table' && ctx.phone) await scenes.get('play-standard').run(ctx);
  }
});
scenes.set('article', articleExample);
scenes.set('primary-hover', { ...scenes.get('welcome'), id:'primary-hover', label:'Primary action hover',
  target:'#obwelcome .primary', note:'Start lessons uses the lighter ivory when the pointer rests on it.',
  async run(ctx) {
    await scenes.get('welcome').run(ctx);
    if (!ctx.phone) ctx.doc.querySelector('#obwelcome .primary').dataset.look = 'hover';
  }
});
scenes.set('hover', { ...scenes.get('settings'), target:'#closesettings', id:'hover', label:'Button hover',
  note:'Done shows the pointer hover state, while the phone keeps its resting colour.',
  async run(ctx) {
    await scenes.get('settings').run(ctx);
    if (!ctx.phone) ctx.doc.querySelector('#closesettings').dataset.look = 'hover';
  }
});
scenes.set('focus', { id:'focus', label:'Table focus', target:'#table',
  note:'Ivory corners show when you Tab to the table.',
  async run(ctx) {
    if (ctx.phone) await scenes.get('play-standard').run(ctx);
    ctx.doc.documentElement.dataset.nav = 'keys';
    ctx.doc.querySelector('#table').dataset.look = 'focus-visible';
  }
});

const tokenScenes = {
  '--glow-accent':'aim-called', '--keyline':'aim-called', '--shadow-knob':'spin-angle-jump',
  '--shadow-sheet':'result', '--shadow-pod':'aim-fine',
  '--shadow-bead':'play-ring', '--shadow-ball':'play-ring'
};

const chartTargets = {
  '--chart-known':'.tag.k', '--chart-inferred':'.tag.i', '--chart-unverified':'.tag.u',
  '--chart-cushion':'.fig .cush', '--chart-cushion-edge':'.fig .cush', '--chart-accent':'.fig .dot',
  '--chart-lamp':'.fig .lamp', '--chart-shadow':'.fig .shadow', '--chart-ref':'[style*="--chart-ref"]',
  '--code-face':'pre', '--code-ink':'pre', 'Chart zone':'.fig .band-fill', 'Measured range':'.fig .ref-fill'
};

function sceneFor(item) {
  if (item.scene) return item.scene;
  if (item.shaft || item.tip === 'leather' || item.position) return 'table';
  if (item.token === '--chalk') return 'rack';
  if (tokenScenes[item.token]) return tokenScenes[item.token];
  if (item.name === 'Trace') return 'replay-trace';
  if (item.name.includes('preview')) return 'aim-preview-full';
  if (item.name === 'Head string') return 'aim-place';
  if (item.name === 'Cloth in spin view') return 'spin-swipe';
  if (item.group === 'Charts' || item.token?.startsWith('--code-')) return 'article';
  if (item.group === 'Identity') return 'welcome';
  if (['Rails','Castings','Pockets'].includes(item.group)) return 'table';
  if (item.group === 'Aim guides') return item.name.startsWith('Fine') ? 'aim-fine' : 'aim-called';
  if (item.group === 'Shot controls' || item.group === 'Depictions')
    return item.name.includes('Power') ? 'power-medium' : 'spin-angle-jump';
  if (item.group === 'States') return 'result';
  if (item.group === 'Page' || item.group === 'UI shadows') return 'equipment';
  if (item.group === 'Masks and inherited colour') return 'toolbar';
  return 'rack';
}

export function colourPlay(game) {
  const host = $('host'), menu = $('scene'), toggles = $('devices');
  const controls = ['set','cloth','railfin','metal'];
  const initial = innerWidth < 721 ? 'phone' : 'both';
  let view = initial, active = false, cleanup = [], selected;
  for (const key of controls) {
    for (const option of game.querySelector('#' + key).options) $(key).add(option.cloneNode(true));
    $(key).onchange = () => { selected = null; render(); };
  }
  function render() {
    for (const dispose of cleanup) dispose();
    cleanup = [];
    const scene = scenes.get(menu.value);
    const settings = controls.map(key => [key, $(key).value]);
    const cloth = CLOTHS[$('cloth').value];
    const note = menu.value === 'rack' || menu.value === 'table'
      ? 'Slide μ ' + cloth.muS.toFixed(2) + ' · Roll μ ' + cloth.muR.toFixed(3) +
        ' · All cloth presets use the same blue. Choose Full table and rails to see the whole frame on a phone.'
      : scene.note || 'The diagrams use their own colours for evidence and physical quantities.';
    $('scene-note').textContent = (selected ? selected.name + ' · ' + selected.value + ' — ' : '') + note;
    const equipment = !['article','welcome','primary-hover','setup-eight'].includes(menu.value);
    $('options').hidden = !equipment;
    for (const button of toggles.children) button.ariaPressed = String(button.dataset.view === view);
    host.dataset.view = view;
    const focus = selected?.ballId;
    const chart = chartTargets[selected?.token || selected?.name];
    const shaft = selected?.shaft, position = selected?.position;
    const playingCue = shaft || selected?.tip === 'leather';
    const recipe = { ...scene, specimen:true, placeholder:!active, unlocked:scene.unlocked || !!playingCue, async run(ctx) {
      await scene.run(ctx);
      if (!equipment) return;
      for (const [key, value] of settings) {
        if (ctx.doc.getElementById(key).value !== value) ctx.change('#' + key, value);
      }
      // A fresh rack always picks the break cue. Move into open play to
      // show a playing cue or a light reading away from the break position.
      if (playingCue || position) {
        const controller = ctx.p.controller, setup = controller.snapshot();
        setup.match.brk = false;
        setup.match.msg = 'Open table.';
        if (position) Object.assign(setup.balls.find(b => b.id === 0), position);
        controller.restore(setup);
        if (playingCue) {
          const build = cuesFor('game').find(c => c.shaft === (shaft || 'standard'));
          controller.setCueSlot(0, 'game', build.id);
        }
      }
    }};
    for (const phone of [false,true]) {
      if (view !== 'both' && view !== (phone ? 'phone' : 'desktop')) continue;
      cleanup.push(deviceView(recipe, phone, host, (article, doc, target) => {
        if (scene.id === 'article') {
          const el = chart && doc.querySelector('#writeup ' + chart) || doc.querySelector('#writeup #light');
          doc.defaultView.scrollBy(0, el.getBoundingClientRect().top - 45);
          return el;
        }
        if (selected?.token === '--selection' || selected?.token === '--tile-note') return doc.querySelector('.tile[aria-pressed=true]');
        return focus == null ? target : doc.querySelector('#table .ball[data-id="' + focus + '"]');
      }));
    }
  }
  menu.onchange = () => { selected = null; render(); };
  for (const button of toggles.children) button.onclick = () => { view = button.dataset.view; render(); };
  $('reset').onclick = () => {
    selected = null;
    menu.selectedIndex = 0;
    for (const key of controls) $(key).selectedIndex = 0;
    view = initial;
    render();
  };
  render();
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === active) return;
    active = entry.isIntersecting;
    render();
  }, { rootMargin:'250px' }).observe($('live'));
  return item => {
    selected = item;
    menu.value = sceneFor(item);
    if (item.setKey) $('set').value = item.setKey;
    if (item.name === 'Worn cloth') $('cloth').value = 'worn';
    if (item.group === 'Ball finish') $('set').value = 'aramith';
    if (item.group === 'Rails') $('railfin').value = item.name.startsWith('Black') ? 'black' : 'walnut';
    if (item.group === 'Castings') $('metal').value = item.name.startsWith('Nickel') ? 'nickel' : 'bronze';
    render();
    location.hash = 'colour-live';
    $('live').scrollIntoView();
    menu.focus({preventScroll:true});
  };
}
