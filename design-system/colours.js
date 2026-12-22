import { gameStyles } from './style-sources.js';
import { families } from './ui-palette.js';
import { colourInventory } from './colour-inventory.js';
import { colourBalls } from './colour-balls.js';
import { materialSamples } from './colour-materials.js';
import { colourPlay } from './colour-play.js';

const $ = id => document.getElementById('colour-' + id);
const groups = ['Cloth','Ball sets','Ball finish','Rails','Castings','Pockets','Cue','Light and shadow',
  'Aim guides','Shot controls','Depictions','Identity','Page','States','UI shadows','Charts','Masks and inherited colour'];

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function chip(item, open) {
  const button = node('button', '', 'paint-chip');
  button.setAttribute('aria-haspopup','dialog');
  button.style.setProperty('--paint', item.value);
  const value = node('code');
  item.value.split(/(?<=,)/).forEach((part, index) => {
    if (index) value.append(node('wbr'));
    value.append(part);
  });
  button.append(node('span','','paint-swatch'), node('span',item.name), value);
  button.onclick = open;
  return button;
}

function catalogue(items, play) {
  const group = $('group'), search = $('search'), grid = $('grid'), dialog = $('detail');
  const ordered = [...new Set([...groups, ...items.map(x => x.group)])];
  for (const name of ordered) group.add(new Option(name, name));
  let selected, sequence, ballId;
  function reveal(item, list = items) {
    sequence = list;
    selected = item;
    ballId = item.ballId;
    const board = $('detail-content');
    const swatch = node('div', '', 'paint-swatch');
    swatch.style.setProperty('--paint', item.value);
    const title = node('h3', item.name);
    title.id = 'colour-name';
    const sources = node('ul');
    for (const source of item.sources) sources.append(node('li',source));
    const uses = items.filter(other => other !== item && other.value === item.value);
    const action = $('open');
    board.replaceChildren(swatch, node('p',item.group,'caption'), title, node('code',item.value), node('p',item.usage), action);
    if (uses.length) {
      const related = node('div', '', 'paint-related');
      for (const other of uses) {
        const link = node('button', other.group + ' · ' + other.name);
        link.onclick = () => reveal(other);
        related.append(link);
      }
      board.append(node('h4','Same value elsewhere'), related);
    }
    board.append(node('h4','Sources and uses'), sources);
    $('position').textContent = (list.indexOf(item) + 1) + ' / ' + list.length;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  const step = n => reveal(sequence[(sequence.indexOf(selected) + n + sequence.length) % sequence.length], sequence);
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  $('done').onclick = () => dialog.close();
  $('open').onclick = () => { dialog.close(); play({ ...selected, ballId }); };
  function render() {
    const query = search.value.toLowerCase().trim();
    const filtered = items.filter(item => (!group.value || item.group === group.value) &&
      [item.name,item.group,item.value,item.usage,...item.sources].join(' ').toLowerCase().includes(query));
    const matches = [];
    grid.replaceChildren();
    for (const name of ordered) {
      const rows = filtered.filter(item => item.group === name);
      if (!rows.length) continue;
      matches.push(...rows);
      const chips = node('div','','paint-list');
      grid.append(node('h4', name + ' · ' + rows.length), chips);
      for (const item of rows) {
        const button = chip(item, () => reveal(item, matches));
        button.id = item.id;
        chips.append(button);
      }
    }
    $('count').textContent = filtered.length ?
      filtered.length + ' of ' + items.length + ' entries · ' + new Set(filtered.map(i => i.value)).size + ' distinct CSS values'
      : 'No matches. Search for a colour value, material, selector or file.';
  }
  group.onchange = search.oninput = render;
  $('clear').onclick = () => { group.value = search.value = ''; render(); };
  render();
  function follow() {
    const item = items.find(entry => location.hash === '#' + entry.id);
    if (!item) {
      if (dialog.open) dialog.close();
      return;
    }
    if (!document.getElementById(item.id)) $('clear').click();
    const button = document.getElementById(item.id);
    button.scrollIntoView({ block:'center' });
    button.click();
  }
  addEventListener('hashchange', follow);
  follow();

  const token = name => items.find(i => i.token === name);
  const palette = document.getElementById('ui-list');
  for (const [title, guide, rows] of families) {
    const intro = node('div'), swatches = node('div','','ui-swatches');
    intro.append(node('h4',title), node('p',guide));
    const family = rows.map(([id]) => token('--' + id));
    rows.forEach(([,label,origin], i) => {
      const item = family[i];
      const button = chip(item, () => reveal(item, family));
      button.dataset.role = item.token;
      button.querySelector('span:nth-child(2)').textContent = label;
      button.append(node('small',origin));
      button.title = item.token + ' · ' + item.value;
      swatches.append(button);
    });
    palette.append(intro,swatches);
  }
  const samples = {
    '--felt': token('--felt'),
    Cloth: token('--felt'),
    Cushions: items.find(i => i.name.startsWith('Cushion top')),
    Rails: items.find(i => i.name.startsWith('Walnut') && i.value.startsWith('#')),
    Castings: items.find(i => i.name.startsWith('Nickel') && i.value.startsWith('#')),
    Cue: token('--chalk')
  };
  $('felt').parentElement.querySelector('code').textContent = samples['--felt'].value;
  for (const btn of document.querySelectorAll('[data-paint]')) {
    const item = samples[btn.dataset.paint];
    btn.setAttribute('aria-haspopup','dialog');
    btn.onclick = () => reveal(item, items.filter(i => i.group === item.group));
  }
  return (setKey, id) => {
    const set = items.filter(item => item.setKey === setKey);
    const item = set.find(i => i.ballId === (id > 8 ? id - 8 : id));
    reveal(item, set);
    if (id > 8) {
      $('name').textContent += ' · stripe ' + id;
      ballId = id;
    }
  };
}

export async function colours(game, manifest) {
  const sheet = await gameStyles(game);
  const play = colourPlay(game);
  materialSamples(sheet);
  const ready = colourInventory(game, manifest).then(items => {
    const select = catalogue(items, play);
    $('grid').dataset.ready = 'true';
    return select;
  }).catch(error => {
    $('count').textContent = 'Could not load the colour index. ' + error.message;
    console.error(error);
  });
  colourBalls(game, sheet, (set, id) => ready.then(select => select?.(set, id)));
}
