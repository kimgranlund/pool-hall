import { deviceView, states } from './moments.js';
import { cssDimensions } from './guide-style.js';
import { setupInteractions } from './interaction-setup.js';
import { playInteractions } from './interaction-play.js';
import { toolbarInteractions } from './interaction-toolbar.js';
import { matchInteractions } from './interaction-match.js';

const $ = id => document.getElementById('review-' + id);
const slug = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const examples = new Map(states.map(state => [state.id, state]));
const rows = [...playInteractions, ...toolbarInteractions, ...setupInteractions, ...matchInteractions];
// Keep existing bookmarks when the game renames an action.
const actionIds = new Map([
  ['lessons-get-help-after-a-miss', 'lessons-ask-for-a-demonstration'],
  ['welcome-choose-a-game', 'welcome-skip-to-a-game'],
  ['toolbar-restart-the-match', 'toolbar-restart-the-rack'],
  ['match-settings-change-player-2', 'match-settings-hand-over-the-second-seat'],
  ['equipment-set-pocket-widths', 'equipment-set-pocket-sizes']
]);
function actionId(group, label) {
  const key = slug(group + '-' + label);
  return actionIds.get(key) ?? key;
}
export const interactions = rows.map(([group, label, ids, desktop, phone, response, usage, rules]) => ({
  id:actionId(group, label),
  group, label, states:ids.split(' '), desktop, phone, response, usage, rules
}));

function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

// Observe the game's own events and status regions. Avoid echoing keys typed into fields or
// announcing messages twice. Don't record startup events from the state recipe.
function observe(article, doc, target, item) {
  const input = node('span', 'Waiting for input');
  const message = node('span', 'No new message');
  const trace = node('div', '');
  trace.className = 'review-trace';
  trace.append(node('b', 'Input'), input, node('b', 'Status'), message);
  // Surface the game's accessible values even when the visible mark moves
  // less than a pixel. Observe only the relevant controls in this example.
  function value(id, label, read = el => el.getAttribute('aria-valuetext')) {
    const control = doc.getElementById(id);
    const text = node('span', read(control));
    trace.append(node('b', label), text);
    const watch = new MutationObserver(() => { text.textContent = read(control); });
    watch.observe(control, { childList:true, attributes:true,
      attributeFilter:['aria-valuetext','aria-pressed','aria-expanded','disabled','hidden'] });
  }
  if (item.group === 'Spin') {
    value('tipx', 'Tip');
    value('angle', 'Angle');
  }
  if (item.group === 'Power') value('power', 'Power');
  if (item.id === 'power-pull-back-and-shoot') {
    // Report raw movement inside the game. Only the game decides when a stroke starts.
    const delta = node('span', '0 px');
    trace.append(node('b', 'Travel'), delta);
    let press;
    doc.addEventListener('pointerdown', event => {
      if (!event.isPrimary) return;
      press = event;
      delta.textContent = '0 px';
    }, true);
    doc.addEventListener('pointermove', event => {
      if (press?.pointerId !== event.pointerId) return;
      const x = Math.round(event.clientX - press.clientX), y = Math.round(event.clientY - press.clientY);
      delta.textContent = x + ' px across · ' + y + ' px down';
    }, true);
    const end = event => { if (event.pointerId === press?.pointerId) press = null; };
    doc.addEventListener('pointerup', end, true);
    doc.addEventListener('pointercancel', end, true);
  }
  if (item.id === 'toolbar-wait-for-a-shot-to-settle') {
    for (const [id, label] of [['replaybtn','Replay'],['spinbtn','Spin']]) {
      value(id, label, el => el.disabled ? 'Unavailable' : 'Available');
    }
  }
  if (item.id === 'toolbar-show-shot-controls') {
    value('spinbtn', 'Spin', el => el.hasAttribute('aria-expanded')
      ? el.ariaExpanded === 'true' ? 'Expanded' : 'Collapsed'
      : el.ariaPressed === 'true' ? 'Pressed' : 'Released');
  }
  if (item.group === 'Replay') {
    value('replaypause', 'Table', el => el.hidden ? 'Live' : el.textContent === 'Resume' ? 'Paused' : 'Playing');
    value('undo', 'Undo', el => el.disabled ? 'Unavailable' : 'Available');
  }
  if (item.id === 'results-change-games' || item.id === 'results-read-a-rack-result' || item.id === 'toolbar-open-more') {
    const focus = node('span', '');
    const update = () => {
      const el = doc.activeElement;
      focus.textContent = !el || el === doc.body ? 'Page' : el.ariaLabel || el.title || el.innerText.trim() || el.id;
    };
    update();
    doc.addEventListener('focusin', update);
    doc.addEventListener('focusout', () => queueMicrotask(update));
    trace.append(node('b', 'Focus'), focus);
  }
  article.append(trace);
  function record(event) {
    const el = event.target.closest('button, input, select, textarea, [role=slider], #table') || event.target;
    const name = el.id === 'table' ? 'Pool table' : el.ariaLabel || el.labels?.[0]?.innerText || el.title || (el.matches('button') && el.innerText) || el.id || el.localName;
    const rect = el.getBoundingClientRect();
    const size = rect.width ? ' · ' + cssDimensions(Math.round(rect.width), Math.round(rect.height)) : '';
    const key = el.matches('input:not([type=range]), textarea, [contenteditable]') ? 'Key' : event.key === ' ' ? 'Space' : event.key;
    const action = event.type === 'keydown' ? key : event.type === 'pointercancel' ? 'Cancelled' : event.pointerType || 'Wheel';
    input.textContent = action + ' · ' + name.trim().replace(/\s+/g, ' ') + size;
  }
  for (const type of ['pointerdown','pointercancel','keydown','wheel']) {
    doc.addEventListener(type, record, { capture:true, passive:true });
  }
  const observer = new MutationObserver(changes => {
    for (const { target } of changes) {
      const el = target.nodeType === 1 ? target : target.parentElement;
      const region = el?.closest('[role=status],[role=alert],[aria-live=polite],[aria-live=assertive]');
      const text = region?.innerText?.trim().replace(/\s+/g, ' ');
      if (text && !region.hidden) message.textContent = text;
    }
  });
  for (const region of doc.querySelectorAll('[role=status],[role=alert],[aria-live]')) {
    observer.observe(region, { childList:true, subtree:true, characterData:true, attributes:true, attributeFilter:['hidden'] });
  }
  return target;
}

function directory() {
  const groups = new Map();
  for (const item of interactions) {
    if (!groups.has(item.group)) {
      const group = node('div', '');
      group.append(node('h3', item.group));
      groups.set(item.group, group);
      $('list').append(group);
    }
    const link = node('a', item.label);
    link.href = '#try-' + item.id;
    const states = item.states.map(id => examples.get(id).label);
    link.dataset.search = [item.group, item.label, item.desktop, item.phone, item.response, item.usage, ...states].join(' ').toLowerCase();
    groups.get(item.group).append(link);
  }
  $('search').oninput = () => {
    const term = $('search').value.trim().toLowerCase();
    let count = 0;
    for (const group of groups.values()) {
      for (const a of group.querySelectorAll('a')) {
        a.hidden = !a.dataset.search.includes(term);
        if (!a.hidden) count++;
      }
      group.hidden = !group.querySelector('a:not([hidden])');
    }
    $('matches').textContent = !term ? '' : count ? count + (count === 1 ? ' action' : ' actions') : 'No matches. Try a different action or key.';
  };
}

export function reviewInteractions() {
  const layout = $('devices'), menu = $('action'), filter = $('category'), start = $('state');
  const host = $('tables');
  let view = innerWidth < 781 ? 'phone' : 'both';
  let disposers = [], current, results;
  $('count').textContent = interactions.length;
  $('total').textContent = interactions.length + ' actions · ' + examples.size + ' states';
  directory();
  const groups = [...new Set(interactions.map(item => item.group))];
  filter.add(new Option('All actions', ''));
  for (const group of groups) filter.add(new Option(group, group));
  function list(group) {
    filter.value = group;
    results = interactions.filter(item => !group || item.group === group);
    menu.replaceChildren();
    let section;
    for (const item of results) {
      if (section?.label !== item.group) {
        section = document.createElement('optgroup');
        section.label = item.group;
        menu.append(section);
      }
      section.append(new Option(item.label, item.id));
    }
  }

  function render() {
    for (const dispose of disposers) dispose();
    host.replaceChildren();
    disposers = [];
    const item = current;
    const recipe = { ...examples.get(start.value), specimen:true, defer:true };
    recipe.compact = ['welcome-start-the-lessons','choices-inspect-a-pending-decision','results-inspect-the-final-table'].includes(item.id);
    recipe.resize = ['toolbar-open-more','toolbar-cycle-live-speed'].includes(item.id);
    recipe.standard = item.id === 'welcome-start-the-lessons';
    if (item.id === 'replay-copy-a-shot-link' && recipe.id === 'replay-ready') {
      // Full bleed shows only the face. Use the standard panel to try Spin while
      // a copy confirmation is visible. Open More again after changing layouts.
      const prepare = recipe.run;
      recipe.run = async ctx => {
        await prepare(ctx);
        if (!ctx.phone) return;
        ctx.click('#fullbtn');
        await ctx.wait('.game:not([data-bleed]) #morebtn');
        if (ctx.doc.querySelector('#spinbtn').ariaPressed === 'true') ctx.click('#spinbtn');
        ctx.click('#morebtn');
      };
    }
    $('steps').dataset.view = view;
    host.dataset.view = view;
    for (const b of layout.children) b.ariaPressed = String(view === b.dataset.view);
    for (const device of view === 'both' ? ['desktop', 'phone'] : [view]) {
      disposers.push(deviceView(recipe, device === 'phone', host,
        (article, doc, target) => observe(article, doc, target, item)));
    }
    $('inspect').href = 'patterns.html#state-' + recipe.id;
    $('note').hidden = recipe.id === current.states[0];
    $('note').textContent = 'Alternate state · ' + recipe.note;
  }
  function bookmark() {
    const suffix = start.value === current.states[0] ? '' : '/' + start.value;
    history.replaceState(null, '', '#try-' + current.id + suffix);
  }
  function choose(item, state) {
    current = item;
    menu.value = item.id;
    $('number').textContent = (results.indexOf(item) + 1) + ' / ' + results.length;
    $('group').textContent = item.group;
    $('title').textContent = item.label;
    for (const key of ['desktop','phone','response','usage']) $(key).textContent = item[key];
    start.replaceChildren(...item.states.map(id => new Option(examples.get(id).label, id)));
    $('start').classList.toggle('single', item.states.length === 1);
    if (item.states.includes(state)) start.value = state;
    render();
  }
  function go(item) {
    choose(item);
    bookmark();
  }
  const step = n => go(results[(menu.selectedIndex + n + results.length) % results.length]);
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('continue').onclick = () => {
    step(1);
    menu.focus({ preventScroll:true });
    $('nav').scrollIntoView();
  };
  filter.onchange = () => {
    list(filter.value);
    go(results[0]);
  };
  menu.onchange = () => go(results[menu.selectedIndex]);
  start.onchange = () => { render(); bookmark(); };
  $('reset').onclick = render;
  for (const b of layout.children) b.onclick = () => {
    if (view === b.dataset.view) return;
    view = b.dataset.view;
    render();
  };

  function follow() {
    const [hash, state] = location.hash.split('/');
    const item = interactions.find(i => hash === '#try-' + i.id);
    if (!item) return;
    if (!results.includes(item)) list('');
    choose(item, state);
    $('index').open = false;
    menu.focus({ preventScroll:true });
    $('nav').scrollIntoView();
  }
  $('list').onclick = $('limits').onclick = $('method').onclick = event => {
    const hash = event.target.closest('a')?.hash;
    if (hash?.startsWith('#try-') && hash === location.hash && !event.metaKey && !event.ctrlKey) follow();
  };
  list('');
  addEventListener('hashchange', follow);
  follow();
  if (!current) choose(results[0]);
}
