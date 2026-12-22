import { band, conventions, gameSheet, guideFiles, inventory, scope } from './css-inventory.js';
import { readShared } from './style-sources.js';
import { ownership } from './css-ownership.js';
import { components, componentId, componentIndex } from './component-library.js';

const $ = id => document.getElementById(id);
const number = n => n.toLocaleString('en-US');
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
function link(text, href, cls) {
  const a = el('a', text, cls);
  a.href = href;
  return a;
}
const inspect = (text, params, cls) => link(text, '?' + new URLSearchParams(params) + '#css-rules', cls);
const game = 'index.html';
const scopes = [['game','Game'],['guide','Guide'],['shared','Shared']];
const bands = ['0–1 class', '2 classes', '3+ classes', 'ID weight'];
const filters = {
  all:['All selectors', () => true],
  ids:['Uses an ID', r => /#[-\w]/.test(r.selector)],
  has:['Relational :has()', r => r.selector.includes(':has(')],
  media:['Media queries', r => r.context.includes('@media')],
  important:['!important', r => r.declarations.some(d => d.important)],
  duplicates:['Duplicate blocks', r => r.block.copies.length > 1],
  repeated:['Repeated property', r => r.repeated.length > 0],
  overrides:['Override candidates', r => r.overlaps.length > 0],
  layers:['Named layers', r => !!r.layer],
  baseline:['Outside conventions', r => conventions(r).length > 0]
};
bands.forEach((name, i) => { filters['band'+i] = [name, r => band(r.specificity) === i]; });
for (const item of ownership) {
  filters[item.name] = [item.name, r => (scope(r.file) !== 'guide' || r.file.startsWith('standalone')) &&
    item[scope(r.file)].some(term => r.selector.includes(term))];
}

const responsibilities = {
  reset:'Box sizing and browser defaults.',
  tokens:'Shared properties from tokens.json.',
  base:'Fonts, text, links and document defaults.',
  materials:'Cloth, balls, rails, cues and lighting.',
  components:'Reusable control parts, variants and states.',
  patterns:'Compositions such as Settings and the scoreboard.',
  layout:'Placement, breakpoints and full-bleed geometry.',
  themes:'Optional finishes such as liquid glass.',
  utilities:'Single-purpose helpers such as visually hidden text.'
};

function summary({rows, blocks}, manifest, order, shared) {
  $('audit-source').textContent = number(blocks.length) + ' rules · ' + number(rows.length) + ' selectors';
  const percentages = bands.map(() => []);
  for (const [file, label] of scopes) {
    const slice = rows.filter(r => scope(r.file) === file);
    const head = el('div',null,'audit__head');
    head.append(inspect(label,{file}),el('span', number(slice.length) + ' selectors','audit__meta'));
    const bar = el('div',null,'audit__bar');
    bands.forEach((name,i) => {
      const count = slice.filter(r => band(r.specificity) === i).length;
      const pct = Math.round(100 * count / slice.length);
      const a = inspect(null,{file,filter:'band'+i},'audit__band');
      a.hidden = !count;
      a.append(el('span',pct + '%'));
      a.dataset.band = i;
      a.style.flexGrow = count;
      a.title = label + ' · ' + name + ' · ' + number(count) + ' selectors';
      a.setAttribute('aria-label',a.title + ' (' + pct + '%)');
      const value = count ? inspect(pct + '%',{file,filter:'band'+i},'audit__percent') : el('span','0%','audit__percent');
      value.setAttribute('aria-label',a.getAttribute('aria-label'));
      percentages[i].push(value);
      bar.append(a);
    });
    $('audit-chart').append(head,bar);
  }
  const legend = $('audit-legend');
  for (const text of ['',...scopes.map(([,label]) => label)]) legend.append(el('span',text,'audit__meta'));
  bands.forEach((name,i) => {
    const item = inspect(name,{filter:'band'+i});
    item.dataset.band = i;
    legend.append(item,...percentages[i]);
  });
  for (const [filter,label] of [['ids','With an ID'],['overrides','Possible overrides'],['duplicates','Duplicate blocks'],['important','With !important']]) {
    const count = blocks.filter(b => b.rows.some(filters[filter][1])).length;
    const a = inspect(null,{filter});
    a.append(el('strong',number(count)),el('span',label + ' ↓'));
    $('audit-stats').append(a);
  }
  for (const name of [...shared.keys(),game,...guideFiles]) {
    const file = name === game ? 'game' : name;
    const group = blocks.filter(b => b.file === name);
    const tr = el('tr'), title = el('th');
    title.scope = 'row';
    title.append(group.length ? inspect(name,{file}) : link(name + ' ↗','../' + name));
    tr.append(title);
    for (const [filter,label] of [['all','Rules'],['ids','IDs'],['duplicates','Copies'],['overrides','Overrides']]) {
      const count = group.filter(b => b.rows.some(filters[filter][1])).length;
      const td = el('td');
      td.dataset.label = label;
      td.append(count ? inspect(number(count),{file,filter}) : '0');
      tr.append(td);
    }
    $('audit-sources').append(tr);
  }
  $('audit-scope').textContent = 'Shared covers the ' + shared.size + ' files imported by styles/shared.css. Game covers ' +
    blocks.filter(b => b.file === game).length + ' rules in index.html. Guide covers ' + guideFiles.length +
    ' local stylesheets, including the glass experiment and this page. The manifest lists ' +
    manifest.tokens.length + ' design tokens and ' + manifest.runtime.length + ' runtime properties.';
  $('audit-bleed').textContent = blocks.filter(b => b.file === game && b.rows.some(r => r.selector.includes('data-bleed'))).length +
    ' game rules reference data-bleed. Some combine table position, toolbar visibility and a decision card in one selector.';
  for (const name of order) {
    const li = el('li');
    li.append(el('code',name),el('span',responsibilities[name]));
    $('audit-layers').append(li);
  }
}

function owners(rows) {
  const paths = new Map(components.flatMap(([family,items]) =>
    items.map(([label]) => [label, 'patterns.html#' + componentId(family,label)])));
  for (const item of ownership) {
    const details = el('details'), title = el('summary',item.name);
    const matches = rows.filter(filters[item.name][1]);
    title.append(el('small',matches.length + ' selectors'));
    details.append(title,el('p',item.note));
    for (const [file,label] of [['shared','Shared'],['game','Game'],['guide','Standalone']]) {
      if (!item[file].length) continue;
      const line = el('p');
      line.append(inspect(label + ' ↑',{filter:item.name,file}), '  ',el('code',item[file].join(', ')));
      details.append(line);
    }
    const links = el('div',null,'audit__links');
    links.append(link('View component ↗','components.html#' + item.name.toLowerCase().replaceAll(' ','-')));
    for (const example of componentIndex[item.name]) links.append(link(example + ' ↗', paths.get(example)));
    details.append(links);
    $('audit-owners').append(details);
  }
}

function ruleView(r) {
  const entry = el('details','', 'audit__rule');
  const head = el('summary',null,'audit__columns');
  head.append(el('code',r.selector),el('span', r.file + ' · ' + r.line),el('code',r.specificity.join(' / ')));
  entry.append(head);
  if (r.context) entry.append(el('p',r.context,'audit__meta'));
  const declarations = r.declarations.map(d => '  ' + d.property + ': ' + d.value + (d.important ? ' !important' : '') + ';');
  const pre = el('pre',null,'audit__code');
  pre.append(el('code',[r.selector + ' {',...declarations,'}'].join('\n')));
  entry.append(pre);
  const flags = conventions(r);
  if (flags.length) entry.append(el('p','Migration review · ' + flags.join(' · ')));
  if (r.repeated.length) entry.append(el('p','Repeated in this block · ' + r.repeated.join(', ')));
  const evidence = new Set();
  for (const other of r.block.copies) {
    if (other !== r.block) evidence.add('Same declarations · ' + other.file + ' line ' + other.line + ' · ' + other.rows[0].selector);
  }
  for (const {property,other} of r.overlaps) {
    const d = other.declarations.find(d => d.property === property);
    evidence.add('Line ' + other.line + ' · ' + (other.context || 'Base rule') + ' · ' + property + ': ' + d.value + (d.important ? ' !important' : ''));
  }
  for (const text of evidence) entry.append(el('p',text,'audit__meta'));
  return entry;
}

function explorer(rows) {
  const file = $('audit-file'), filter = $('audit-filter'), query = $('audit-query'), sort = $('audit-sort');
  const files = new Set(rows.map(row => row.file));
  files.delete(game);
  for (const [id,name] of [['all','All files'],...scopes,...Array.from(files,f=>[f,f])]) {
    file.add(new Option(name,id));
  }
  const group = el('optgroup');
  group.label = 'Component families';
  for (const [key,[label]] of Object.entries(filters)) {
    const host = ownership.some(item => item.name === key) ? group : filter;
    host.append(new Option(label,key));
  }
  filter.append(group);
  const params = new URLSearchParams(location.search);
  for (const [select,key] of [[file,'file'],[filter,'filter'],[sort,'sort']]) {
    const value = params.get(key);
    if ([...select.options].some(o => o.value === value)) select.value = value;
  }
  query.value = params.get('q') || '';
  const size = 10;
  let page = Math.max(1,parseInt(params.get('page'),10) || 1);
  const index = new Map(rows.map(r => [r, [r.selector,r.context,r.file,...r.declarations.map(d => d.property + ': ' + d.value)].join(' ').toLowerCase()]));
  function draw() {
    const words = query.value.trim().toLowerCase().split(/\s+/);
    const results = rows.filter(r =>
      (file.value === 'all' || scope(r.file) === file.value || r.file === file.value) &&
      filters[filter.value][1](r) && words.every(word => index.get(r).includes(word)));
    if (sort.value === 'weight') results.sort(({specificity:a},{specificity:b}) =>
      b[0]-a[0] || b[1]-a[1] || b[2]-a[2]);
    const pages = Math.max(1,Math.ceil(results.length / size));
    page = Math.min(page,pages);
    const start = (page-1) * size;
    const slice = results.slice(start,start+size);
    $('audit-list').replaceChildren(...slice.map(ruleView));
    $('audit-count').textContent = results.length ?
      (start+1) + '–' + (start+slice.length) + ' of ' + number(results.length) + ' selectors' : 'No matches. Try fewer filters.';
    $('audit-page').textContent = page + ' / ' + pages;
    $('audit-pager').hidden = pages === 1;
    $('audit-prev').disabled = page === 1;
    $('audit-next').disabled = page === pages;
  }
  function update(next) {
    page = next;
    draw();
    const url = new URL(location.href);
    for (const [key,value] of Object.entries({q:query.value,file:file.value,filter:filter.value,sort:sort.value,page})) {
      if (value === '' || value === 'all' || value === 'weight' || value === 1) url.searchParams.delete(key);
      else url.searchParams.set(key,value);
    }
    url.hash = 'css-rules';
    history.replaceState(null,'',url);
  }
  $('audit-filters').oninput = () => update(1);
  $('audit-filters').onsubmit = e => e.preventDefault();
  for (const [id,step] of [['audit-next',1],['audit-prev',-1]]) {
    $(id).onclick = () => {
      update(page+step);
      $('audit-list').querySelector('summary').focus({preventScroll:true});
      $('css-rules').scrollIntoView();
    };
  }
  $('audit-reset').onclick = () => {
    query.value = '';
    filter.value = file.value = 'all';
    sort.value = 'weight';
    update(1);
    query.focus();
  };
  draw();
}

export async function architecture(html, manifest) {
  async function read(path) {
    const response = await fetch(path);
    if (!response.ok) throw Error('Missing stylesheet ' + path);
    return response.text();
  }
  const [shared,...sheets] = await Promise.all([readShared(),...guideFiles.map(read)]);
  const layers = shared.get('styles/layers.css');
  const sources = new Map([...shared,[game,gameSheet(html)],...guideFiles.map((file,i) => [file,sheets[i]])]);
  const audit = inventory(sources);
  summary(audit,manifest,layers.match(/@layer\s+([^;]+)/)[1].split(/,\s*/),shared);
  explorer(audit.rows);
  owners(audit.rows);
}
