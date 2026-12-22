import { deviceView } from './moments.js';
import { roles, target } from './type-measure.js';

const $ = id => document.getElementById(id);
const devices = ['Desktop', 'Phone'];

function metrics(role, indices) {
  const board = $('type-metrics');
  const code = document.createElement('code');
  code.textContent = role.selector + (role.pseudo || '');
  board.replaceChildren(code);
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  for (const label of ['Property', ...indices.map(i => devices[i])]) {
    const th = document.createElement('th');
    th.textContent = label;
    head.append(th);
  }
  const rows = [
    ['Font stack', s => s.style.fontFamily], ['Weight', s => s.style.fontWeight],
    ['Size', s => s.style.fontSize], ['Line height', s => s.style.lineHeight === 'normal' ? 'Normal · ' + s.height : s.height],
    ['Letter spacing', s => s.style.letterSpacing], ['Word spacing', s => s.style.wordSpacing],
    ['Width', s => s.style.fontStretch], ['Numerals', s => s.style.fontVariantNumeric],
    ['Style', s => s.style.fontStyle], ['Case', s => s.style.textTransform],
    ['Alignment', s => s.align], ['Padding', s => s.padding], ['Margin', s => s.margin], ['Parent gap', s => s.gap]
  ];
  const body = table.createTBody();
  for (const [label, read] of rows) {
    const row = body.insertRow();
    const th = document.createElement('th');
    th.textContent = label;
    row.append(th);
    const values = indices.map(i => role.pair[i]).map(s => s ? read(s) : '—');
    for (const value of values) row.insertCell().textContent = value;
  }
  board.append(table);
}

// Reuse the same game frames for the inline example and the style inspector.
export function inspector() {
  const studio = $('type-studio'), menu = $('type-role'), dialog = $('type-detail');
  const toggles = [...$('type-devices').children];
  let view = innerWidth < 720 ? 'phone' : 'both';
  const all = roles.map(role => ({ role }));
  let role = roles.find(r => r.selector === '#endtitle'), list = all, position = 0;
  let previous;
  let cleanup = [], active = false;
  for (const group of new Set(roles.map(r => r.group))) {
    const block = document.createElement('optgroup');
    block.label = group;
    roles.forEach((r, i) => {
      if (r.group === group) block.append(new Option(group + ' · ' + r.name, i));
    });
    menu.append(block);
  }
  function remove() {
    for (const dispose of cleanup) dispose();
    cleanup = [];
    $('type-host').replaceChildren();
  }
  function readings(example) {
    if (!role.pair || (example && role.example !== example)) return;
    const indices = view === 'both' ? [0,1] : [Number(view === 'phone')];
    metrics(role, indices);
    for (const article of $('type-host').querySelectorAll('article')) {
      const i = Number(article.dataset.device === 'phone');
      const sample = role.pair[i];
      const text = article.querySelector('.type-text');
      text.textContent = sample?.text || 'Hidden in this layout';
      if (sample) Object.assign(text.style, sample.style);
    }
  }
  function show() {
    remove();
    if (dialog.open) {
      $('type-title').textContent = role.group + ' · ' + role.name;
      $('type-position').textContent = (position + 1) + ' / ' + list.length;
      dialog.scrollTop = 0;
    }
    menu.value = roles.indexOf(role);
    for (const btn of toggles) btn.ariaPressed = String(view === btn.dataset.view);
    $('type-metrics').replaceChildren();
    $('type-host').dataset.view = view;
    const placeholder = !active && !dialog.open;
    for (const [i, device] of devices.entries()) {
      if (view !== 'both' && view !== device.toLowerCase()) continue;
      const example = { ...role.example, placeholder, specimen: true };
      const selected = role;
      const host = $('type-host');
      cleanup.push(deviceView(example, Boolean(i), host, (article, doc) => {
        const el = target(doc, selected);
        if (!el) return;
        el.style.outline = '2px solid var(--focus)';
        el.style.outlineOffset = '2px';
        // Keep the reader’s place in the guide. Only scroll the game document.
        if (el.closest('#writeup')) {
          const win = doc.defaultView;
          const rect = el.getBoundingClientRect();
          win.scrollBy(0, rect.top + (Math.min(rect.height, win.innerHeight - 150) - win.innerHeight) / 2);
        }
        return el;
      }));
      const text = document.createElement('div');
      text.className = 'type-text';
      text.setAttribute('aria-label', 'Actual size');
      host.lastChild.querySelector('.window').before(text);
    }
    readings();
  }
  function choose(index) {
    position = index;
    const entry = list[index];
    role = entry.role;
    if (entry.device !== undefined) {
      // Start with the chosen style when a role differs across devices.
      const other = role.pair[1 - entry.device];
      if (other && innerWidth >= 720) view = 'both';
      else if (other && !role.changed) view = 'phone';
      else view = devices[entry.device].toLowerCase();
    } else if (role.pair && view !== 'both' && !role.pair[Number(view === 'phone')]) {
      view = role.pair[0] ? 'desktop' : 'phone';
    }
    show();
  }
  menu.onchange = () => { list = all; choose(Number(menu.value)); };
  for (const b of toggles) b.onclick = () => { view = b.dataset.view; show(); };
  $('type-restart').onclick = show;
  const step = shift => choose((position + shift + list.length) % list.length);
  $('type-prev').onclick = () => step(-1);
  $('type-next').onclick = () => step(1);
  $('type-done').onclick = () => dialog.close();
  dialog.onclose = () => {
    remove();
    $('type-live').append(studio);
    $('type-live').style.minHeight = '';
    ({ role, view } = previous);
    $('type-spacing').open = previous.expanded;
    list = all;
    show();
  };
  const watch = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    if (dialog.open) return;
    show();
  }, {rootMargin: '300px'});
  watch.observe($('type-live'));
  show();
  return {
    readings,
    inspect(matches, index) {
      previous = { role, view, expanded: $('type-spacing').open };
      $('type-live').style.minHeight = $('type-live').offsetHeight + 'px';
      remove();
      $('type-inspect').append(studio);
      $('type-spacing').open = true;
      dialog.showModal();
      list = matches;
      choose(index);
    }
  };
}
