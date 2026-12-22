import { typeFaces } from './type-faces.js';
import { inspector } from './type-inspector.js';
import { roles, measurePair } from './type-measure.js';

const $ = id => document.getElementById(id);
function node(tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}
const devices = ['Desktop', 'Phone'];
const faces = ['Archivo', 'Inter', 'Paper Mono'];
const short = value => value === 'normal' ? '0' : String(+parseFloat(value).toFixed(2));

function specimen(sample, device) {
  const cell = node('span', '', 'type-cell');
  if (device) cell.append(node('span', device, 'type-device'));
  if (!sample) {
    cell.append(node('span', 'Hidden in this layout', 'caption'));
    return cell;
  }
  const { text, style, family, height } = sample;
  const proof = node('span', text, 'type-text');
  Object.assign(proof.style, style);
  const size = short(style.fontSize) + ' / ' + short(height) + ' px';
  const tracking = style.letterSpacing === 'normal' ? 'Normal spacing'
    : short(parseFloat(style.letterSpacing) / parseFloat(style.fontSize)) + ' em spacing';
  const metrics = [family + ' ' + style.fontWeight, size, tracking, style.fontStretch + ' width'];
  if (style.fontVariantNumeric === 'tabular-nums') metrics.push('Tabular');
  const settings = node('span', metrics.join(' · '), 'type-values');
  cell.append(proof);
  if (!device) return [cell, settings];
  cell.append(settings);
  return cell;
}

function sizeScale(tokens) {
  const board = $('type-tokens');
  board.replaceChildren();
  for (const { name, value, sizes } of tokens) {
    const row = node('div', '', 'type-row');
    const title = node('div', '');
    title.append(node('code', name), node('span', value, 'caption'));
    row.append(title);
    sizes.forEach((size, i) => {
      const cell = node('div', '', 'type-cell');
      const sample = node('span', 'Aa 89');
      sample.style.fontFamily = name.startsWith('--text-h') ? 'var(--font-display)' : 'var(--font-body)';
      sample.style.fontSize = size;
      cell.append(sample, node('span', devices[i] + ' · ' + size, 'caption'));
      row.append(cell);
    });
    board.append(row);
  }
}

function fontInfo() {
  const sources = [...document.fonts];
  $('type-loaded').textContent = faces.map(name => {
    const loaded = new Set(sources.filter(f => f.family.replace(/["']/g, '') === name && f.status === 'loaded')
      .map(f => f.weight.replace(' ', '–')));
    return name + ' · ' + (loaded.size ? [...loaded].join(', ') : 'using fallback');
  }).join('  /  ');
}

const signature = s => JSON.stringify(s.style);

// Filter placements before grouping so any use of a shared style is searchable.
function catalogue(ready, surface, family, query) {
  const unique = surface === 'styles';
  const styles = new Map(), entries = [];
  for (const role of ready) {
    if (surface === 'changes' && !role.changed) continue;
    if (surface && !['styles', 'changes', role.group].includes(surface)) continue;
    for (const [device, sample] of role.pair.entries()) {
      if (!sample || (family && sample.family !== family)) continue;
      const words = [role.group, role.name, role.selector, sample.text, sample.family, sample.height,
        ...Object.values(sample.style)];
      if (!words.join(' ').toLowerCase().includes(query)) continue;
      if (!unique) {
        entries.push({role});
        break;
      }
      const key = signature(sample);
      // Prefer a complete phrase to an isolated punctuation mark.
      if (!styles.has(key) || role.name === 'Paragraph') styles.set(key, {role, device, sample});
    }
  }
  if (!unique) return entries;
  return [...styles.values()].sort(({sample: a}, {sample: b}) =>
    a.family.localeCompare(b.family) || parseFloat(b.style.fontSize) - parseFloat(a.style.fontSize) ||
    b.style.fontWeight - a.style.fontWeight);
}

export function typography(tokens) {
  typeFaces();
  const studio = inspector();
  const surface = $('type-surface'), search = $('find-type'), board = $('typeproof'), family = $('type-family');
  for (const group of new Set(roles.map(r => r.group))) surface.append(new Option(group, group));
  const ready = () => roles.filter(r => r.pair?.some(Boolean));
  let finished = false;
  function render() {
    const measured = ready();
    const unique = surface.value === 'styles';
    const entries = catalogue(measured, surface.value, family.value, search.value.trim().toLowerCase());
    const count = entries.length;
    $('type-status').textContent = finished
      ? count + (unique ? ' style' : ' role') + (count === 1 ? '' : 's') +
        (unique ? ' · One example per style' : ' · Desktop and phone') +
        (measured.length < roles.length ? ' · ' + (roles.length - measured.length) + ' unavailable. Reload to retry.' : '')
      : 'Reading game text… ' + measured.length + ' of ' + roles.length + ' roles';
    board.classList.toggle('styles', unique);
    const header = node('div', '', 'type-row type-head');
    for (const label of unique ? ['Usage', 'Example', 'Type settings'] : ['Usage', ...devices]) header.append(node('span', label));
    board.replaceChildren(header);
    entries.forEach(({role, device, sample}, index) => {
      const row = node('button', '', 'type-row');
      row.dataset.type = role.selector + (role.pseudo || '');
      row.setAttribute('aria-haspopup', 'dialog');
      const title = node('span', '', 'type-name');
      title.append(node('span', role.group, 'caption'), node('span', role.name));
      row.append(title);
      if (unique) {
        const other = role.pair[1 - device];
        const shared = other && signature(other) === signature(sample);
        title.append(node('span', shared ? 'Desktop and phone' : devices[device], 'type-device'));
        row.append(...specimen(sample));
      } else {
        role.pair.forEach((s, i) => row.append(specimen(s, devices[i])));
      }
      row.onclick = () => studio.inspect(entries, index);
      board.append(row);
    });
    if (!count && finished) board.append(node('p', 'No matches. Try another weight or reset the filters.'));
  }
  surface.onchange = family.onchange = search.oninput = render;
  $('type-all').onclick = $('type-reset').onclick = () => {
    family.value = search.value = '';
    surface.value = 'styles';
    render();
  };
  document.fonts.addEventListener('loadingdone', fontInfo);
  // The same text style can appear in many roles. Open its exact use in
  // the live example, even before all other roles have been measured.
  const roleMenu = $('type-role');
  let linked;
  function follow() {
    linked = roles.find(role => location.hash === '#' + role.id);
    if (!linked) return;
    roleMenu.value = roles.indexOf(linked);
    roleMenu.onchange();
    $('type-live').scrollIntoView();
  }
  addEventListener('hashchange', follow);
  follow();
  async function load() {
    const examples = [...document.querySelectorAll('.face-example')].map(button =>
      ({role: roles.find(r => r.selector === button.dataset.selector), button}));
    const priority = [...examples.map(e => e.role), ...roles];
    if (linked) priority.unshift(linked);
    for (const example of new Set(priority.map(r => r.example))) {
      try {
        await measurePair(roles.filter(r => r.example === example), tokens);
        if (!$('type-tokens').childElementCount) sizeScale(tokens);
        // Use the inspector's layout fallback for a one-device role.
        const view = $('type-host').dataset.view;
        if (linked?.example === example && roles[roleMenu.value] === linked &&
            view !== 'both' && !linked.pair[Number(view === 'phone')]) roleMenu.onchange();
        studio.readings(example);
        examples.forEach(({role, button}, index) => {
          if (role.example !== example) return;
          const sample = role.pair[0] || role.pair[1];
          if (!sample) return;
          const text = node('span', sample.text, 'type-text');
          Object.assign(text.style, sample.style);
          button.replaceChildren(node('span', role.name + ' ↗', 'caption'), text);
          button.onclick = () => studio.inspect(examples, index);
          button.disabled = false;
        });
        $('type-status').textContent = 'Reading game text… ' + ready().length + ' of ' + roles.length + ' roles';
      } catch (error) { console.error(example.id, error); }
    }
    finished = true;
    const styles = catalogue(ready(), 'styles', '', '');
    const count = key => new Set(styles.map(({sample}) => sample.style[key])).size;
    $('type-all').textContent = 'All ' + styles.length + ' styles ↓';
    $('type-summary').textContent = count('fontSize') + ' sizes · ' + count('fontWeight') +
      ' weights · ' + count('lineHeight') + ' line heights across desktop and phone';
    render();
    fontInfo();
    board.dataset.ready = 'true';
  }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    observer.disconnect();
    load().catch(error => { $('type-status').textContent = error.message; });
  }, { rootMargin: '300px' });
  observer.observe($('typography'));
}
