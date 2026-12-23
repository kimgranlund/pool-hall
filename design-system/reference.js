import { cssDimensions, guideStyle } from './guide-style.js';
import { mountGuide, redirectBookmark } from './guide.js';
import { drawIcon, icons } from '../src/view/icons.js';

const $ = selector => document.querySelector(selector);
const page = document.body.dataset.page;

async function overview(value) {
  const { watchShot } = await import('./shot.js');
  const { SETS } = await import('../src/view/scene.js');
  // The same disc run and ball colours as tools/social-preview.js.
  const set = SETS.aramith;
  const run = $('#disc-run');
  for (let i = 8; i >= 0; i--) {
    const disc = document.createElementNS(run.namespaceURI, 'circle');
    disc.setAttribute('cx', 190 + 88 * i);
    disc.setAttribute('cy', 480 - 50 * i);
    disc.setAttribute('r', 150);
    disc.setAttribute('fill', i ? set.colors[i] : set.ivory);
    run.append(disc);
  }
  const frame = $('#live');
  $('#icon-size').textContent = value('--icon');
  $('#height').textContent = value('--control-h');
  for (const name of ['--bg', '--felt', '--ivory', '--accent']) {
    const swatch = document.createElement('i');
    swatch.style.background = 'var(' + name + ')';
    swatch.title = name + ' · ' + value(name);
    $('#palette').append(swatch);
  }
  function observeTable() {
    const doc = frame.contentDocument;
    if (!doc.body?.dataset.ready || doc.body.dataset.observed) return;
    doc.body.dataset.observed = 'true';
    watchShot(frame);
    const game = doc.querySelector('.game'), spin = doc.querySelector('#spinbtn');
    function update() {
      const bleed = game.hasAttribute('data-bleed');
      const open = bleed ? game.dataset.face === 'open' : spin.getAttribute('aria-pressed') === 'true';
      const box = spin.getBoundingClientRect();
      $('#layout').textContent = bleed ? 'Full bleed' : 'Standard layout';
      $('#target').textContent = box.width ? 'Spin · ' + cssDimensions(Math.round(box.width), Math.round(box.height)) : 'Toolbar hidden';
      const state = open ? 'Spin open' : 'Spin closed';
      if ($('#state').textContent !== state) $('#state').textContent = state;
    }
    const observer = new frame.contentWindow.MutationObserver(update);
    observer.observe(game, { attributeFilter: ['data-face', 'data-bleed', 'data-controls'] });
    observer.observe(spin, { attributeFilter: ['aria-pressed'] });
    new frame.contentWindow.ResizeObserver(update).observe(spin);
    update();
  }
  frame.addEventListener('table-ready', observeTable);
  observeTable();
  $('#reset').onclick = () => {
    frame.inert = false;
    $('#play').disabled = $('#audio').disabled = true;
    frame.src = 'table.html?reset=' + Date.now() + '#play';
  };
}

function foundations({ tokens, groups, runtime, material }, value) {
  for (const id of ['spin','nine','keys']) $('#foundation-icons').append(drawIcon(icons[id]));
  $('#count').textContent = `${tokens.length} tokens in ${groups.length} groups. The game tracks ${runtime.length} runtime properties and ${material.selectors.length} material selectors separately.`;
  for (const group of groups) {
    const entries = tokens.filter(t => t.group === group.id);
    const section = document.createElement('details');
    section.id = 'tokens-' + group.id;
    const title = document.createElement('summary');
    const number = document.createElement('small');
    number.textContent = entries.length;
    title.append(group.id[0].toUpperCase() + group.id.slice(1), number);
    section.append(title);
    for (const token of entries) {
      const row = document.createElement('div');
      row.className = 'row';
      row.dataset.token = token.name;
      row.id = 'token-' + token.name.slice(2);
      const sample = document.createElement('i');
      sample.setAttribute('aria-hidden', 'true');
      const v = value(token.name);
      if (CSS.supports('background', v)) sample.style.background = v;
      else if (group.id === 'corner') sample.style.borderRadius = v;
      else if (group.id === 'shadow') sample.style.boxShadow = v;
      else if (group.id === 'type-spacing') {
        sample.textContent = 'Aa';
        sample.style[token.name === '--caps-space' ? 'letterSpacing' : 'lineHeight'] = v;
      }
      else if (group.id === 'size') sample.style.height = v;
      else {
        sample.textContent = group.id === 'text' ? 'A' : 'Aa';
        sample.style[group.id === 'font' ? 'fontFamily' : 'fontSize'] = v;
      }
      const name = document.createElement('code'), literal = document.createElement('code');
      name.textContent = token.name;
      literal.textContent = token.value;
      row.append(sample, name, literal);
      section.append(row);
    }
    $('#groups').append(section);
  }
}

async function interaction() {
  const { interactionDesign } = await import('./interaction.js');
  const { reviewInteractions } = await import('./interaction-review.js');
  interactionDesign();
  // Retired review links lead to the same action and starting position.
  function canonicalAction() {
    if (location.hash === '#review-findings') history.replaceState(null, '', '#interaction');
    if (!location.hash.startsWith('#fix-')) return;
    const id = location.hash.slice(5);
    const state = {
      'spin-adjust-beside-the-cue-ball':'spin-follow-2',
      'settings-move-between-tabs':'equipment-balls',
      'equipment-find-the-cue-in-hand':'settings-play',
      'replay-pause-and-resume':'replay-seek-500',
      'results-inspect-the-final-table':'result-hidden',
      'toolbar-cycle-live-speed':'replay-ready'
    }[id];
    history.replaceState(null, '', '#try-' + id + (state ? '/' + state : ''));
  }
  canonicalAction();
  addEventListener('hashchange', canonicalAction);
  reviewInteractions();
}

// Each page loads just its own examples. The game and manifest still own the
// identity, palette and measurements on every page.
const initialise = {
  index: ({ value }) => overview(value),
  foundations: ({ manifest, value }) => foundations(manifest, value),
  architecture: async ({ manifest }) => (await import('./architecture.js')).architecture(manifest),
  components: async ({ manifest }) => (await import('./standalone.js')).build(manifest),
  patterns: async ({ value, game }) => (await import('./interface.js')).buildInterface(value, game),
  iconography: async () => (await import('./icon-sheet.js')).iconSheet(),
  typography: async ({ manifest }) => (await import('./typography.js')).typography(manifest.tokens.filter(t => t.group === 'text')),
  colours: async ({ game, manifest }) => (await import('./colours.js')).colours(game, manifest),
  materials: async ({ game }) => (await import('./materials.js')).buildMaterials(game),
  sound: async () => (await import('./sound-design.js')).soundDesign(),
  interaction,
  playground: async () => (await import('./glass-play.js')).glassPlay()
};

// Old component review bookmarks point to the permanent examples.
const componentBookmarks = new Map([
  ['findings','scale'],['review-toolbar','toolbar'],['review-column','slider'],
  ['review-resize','text-area'],['review-actions','menu-actions'],
  ['review-gap','stepper-angle'],['review-inset','card']
]);

function follow() {
  let id = location.hash.slice(1);
  if (page === 'components' && componentBookmarks.has(id)) {
    id = componentBookmarks.get(id);
    history.replaceState(null, '', '#' + id);
  }
  if (!id) return;
  const target = document.getElementById(id) ??
    (page === 'iconography' && /^(icon-|icons-|trial-|revision-|redraw-|recommended-|concepts$)/.test(id) ? $('#iconography') :
      id.startsWith('try-') ? $('#review-nav') : id.startsWith('dialog-') ? $('#dialogs') : id.startsWith('state-') ? $('#families') : null);
  if (!target || target.closest('dialog')) return;
  for (let node = target; node; node = node.parentElement) {
    if (node.matches('details')) node.open = true;
  }
  target.scrollIntoView();
}

async function start() {
  if (page === 'index') {
    if (redirectBookmark()) return;
    addEventListener('hashchange',redirectBookmark);
  }
  const [source, json] = await Promise.all([fetch('../index.html'), fetch('../tokens.json')]);
  if (!source.ok || !json.ok) throw Error('Missing design sources');
  const html = await source.text();
  const game = new DOMParser().parseFromString(html,'text/html');
  const manifest = await json.json();
  mountGuide(page, game, manifest);
  guideStyle(game);
  const styles = getComputedStyle(document.documentElement);
  const value = key => styles.getPropertyValue(key).trim();
  await initialise[page]({ game, manifest, value, html });
  document.body.dataset.guideReady = '';
  addEventListener('hashchange', follow);
  if (!location.hash) return;
  follow();
  // Keep the target in view through font loading unless the reader moved on.
  const events = new AbortController();
  const stop = () => events.abort();
  for (const event of ['wheel','touchstart','pointerdown','keydown','hashchange']) {
    addEventListener(event,stop,{passive:true,signal:events.signal});
  }
  requestAnimationFrame(() => document.fonts.ready.then(() => {
    if (!events.signal.aborted) follow();
    stop();
  }));
}

start().catch(error => {
  $('#error,#load-error').hidden = false;
  console.error(error);
});
