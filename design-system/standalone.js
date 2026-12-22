import { findings } from './geometry-review.js';
import { setupAnatomy } from './standalone-geometry.js';
import { setupGlass } from './standalone-glass.js';
import { el, icon } from './standalone-kit.js';
import { components, componentIndex, componentSlug } from './component-library.js';
import { wrapSelect } from './guide-style.js';
import { controls } from './standalone-controls.js';
import { surfaces } from './standalone-surfaces.js';
import { spatial } from './standalone-spatial.js';

const $ = id => document.getElementById(id);
const slug = name => name.toLowerCase().replaceAll(' ', '-');
const groups = {
  Actions: ['Button','Link','Menu','Toolbar'],
  Selection: ['Segmented control','Tabs','Select','Checkbox','Radio','Switch'],
  Fields: ['Input','Text area','Stepper','Slider','Dial'],
  Surfaces: ['Card','Dialog','Panel','Tile','List','Table'],
  Feedback: ['Callout','Status message','Indicator','Keycap','Scoreboard'],
  Spatial: ['Marker','Play area']
};

const buttonExamples = {
  Primary:'Start', Secondary:'Done', Quiet:'More options', 'With icon':'Restart', Icon:'Settings',
  Toggle:'Fine pull', Underlined:'Device hints', Outline:'Choice buttons', Return:'Show choice',
  Overlay:'Place cue ball', Inverted:'Raise to 40°', Disclosure:'Keys'
};

function buttonHeading(row,kind) {
  const name = buttonExamples[kind];
  const [,,states] = components.flatMap(([,items]) => items).find(([label]) => label === name);
  const head = el('div','button-heading');
  const link = el('a','',name + ' ↗');
  const path = kind === 'Disclosure' ? 'play-standard/keys/collapsed' : states.split(' ')[0] + '/' + componentSlug(name);
  link.href = 'patterns.html#state-' + path;
  head.append(row.querySelector('h3'),link);
  row.prepend(head);
}

function addFinish(section) {
  const options = el('div','sample-options');
  if (section.id === 'button') {
    const size = el('select');
    size.setAttribute('aria-label','Button face height');
    for (const [label,value] of [['40 px · Compact','compact'],['44 px · Short','short'],['48 px · Standard','standard']]) {
      size.append(new Option(label,value));
    }
    size.onchange = () => {
      for (const button of section.querySelectorAll('.ui-button')) button.dataset.size = size.value;
    };
    options.append(wrapSelect(size));
  }
  const label = el('label','ui-switch sample-finish'), toggle = el('input','ui-switch__input');
  toggle.type = 'checkbox';
  toggle.setAttribute('role','switch');
  toggle.onchange = () => { section.dataset.finish = toggle.checked ? 'glass' : 'standard'; };
  label.append(toggle,'Liquid glass');
  options.append(label);
  section.append(options);
}

const finishes = new Set(['Button','Menu','Toolbar','Segmented control','Stepper']);
const references = {
  Stepper: {
    note:'Use a stepper for fixed increments. Put the value between the buttons or show the step on each button. At a limit, only the direction back into range stays available.',
    links:[
      ['All game steppers','patterns.html#component-stepper'],
      ['Match length','patterns.html#state-setup/match-stepper'],
      ['Cue angle','patterns.html#state-spin-angle-jump/angle-steps'],
      ['Power','patterns.html#state-power-medium/power-steps'],
      ['Replay','patterns.html#state-replay-seek-500/replay-steps'],
      ['Compare glass','playground.html?scene=setup#glass'],
      ['Shared CSS','architecture.html?file=shared&filter=Stepper#css-rules']
    ]
  },
  Menu: {
    note:'Choose one sort order, toggle several columns or adjust the zoom. Use ↑ and ↓ to move between items and Escape to return to the button. In the game, More holds the actions that no longer fit in the toolbar.',
    links:[
      ['Game states','patterns.html#component-menu'],
      ['Desktop and phone','patterns.html#state-play-more/more-menu'],
      ['Both open','patterns.html#state-play-more/more-menu/open'],
      ['Keyboard focus','patterns.html#state-play-more/more-menu/focus'],
      ['Landscape','patterns.html#state-play-more/more-menu/landscape'],
      ['320 px phone','patterns.html#state-play-more/more-menu/narrow'],
      ['Compare glass','playground.html?scene=play-more#glass'],
      ['Shared CSS','architecture.html?file=shared&filter=Menu#css-rules']
    ]
  },
  Toolbar: {
    note:'Group related actions. The focus ring surrounds the group and the focused tool lights up. Use the arrow keys here. In the game, press H to reach the controls and Tab to move between them.',
    links:[
      ['Game controls','patterns.html#component-toolbar'],
      ['Desktop and phone','patterns.html#state-toolbar/game-controls'],
      ['Landscape','patterns.html#state-toolbar/game-controls/vertical'],
      ['320 px phone','patterns.html#state-toolbar/game-controls/nudge'],
      ['More open','patterns.html#state-play-more/game-controls'],
      ['Compare glass','playground.html?scene=toolbar#glass'],
      ['Shared CSS','architecture.html?file=shared&filter=Toolbar#css-rules']
    ]
  },
  Button: {
    note:'Use a primary button for the main action. A press lasts until release. A toggle stays selected. Compact buttons keep a 48 px tap target.',
    links:[
      ['All game buttons','patterns.html#component-button'],
      ['Desktop and phone','patterns.html#state-setup/start'],
      ['Compare glass','playground.html?scene=setup#glass'],
      ['Shared CSS','architecture.html?file=shared&filter=Button#css-rules']
    ]
  },
  'Segmented control': {
    note:'Choose one value without changing panels. Use Tab and Space for buttons or the arrow keys for radios. The focus ring surrounds the group.',
    links:[
      ['All game states','patterns.html#component-segmented-control'],
      ['Opponent','patterns.html#state-setup/opponent'],
      ['Replay speed','patterns.html#state-replay-seek-500/speed-segments'],
      ['Compare glass','playground.html?scene=setup#glass'],
      ['Shared CSS','architecture.html?file=shared&filter=Segmented%20control#css-rules']
    ]
  },
  Tabs: {
    note:'Use chips for short labels or a track for a full row. Arrow keys switch panels. Home and End jump to the first and last available tabs.',
    links:[
      ['Game tabs','patterns.html#component-tabs'],
      ['Desktop and phone','patterns.html#state-settings-play/tab-strip'],
      ['Compare glass','playground.html?scene=settings-play#glass'],
      ['Shared CSS','architecture.html?file=shared&filter=Tabs#css-rules']
    ]
  },
  Select: {
    note:'Open shows the caret position. Choose a field to use your device’s native menu.',
    links:[
      ['All game selects','patterns.html#component-select'],
      ['Desktop and phone','patterns.html#state-settings-play/game'],
      ['Caret geometry','patterns.html#picker-proof'],
      ['Shared CSS','architecture.html?file=shared&filter=Select#css-rules']
    ]
  },
  Switch: {
    note:'Track 50 × 30 px · Tap target 50 × 48 px',
    links:[
      ['Game states','patterns.html#component-switch'],
      ['Desktop and phone','patterns.html#state-view-off'],
      ['Inspect shared CSS','architecture.html?file=shared&filter=Switch#css-rules']
    ]
  }
};

// Link to the very same starting states as the live, paired samples.
const usage = {
  Link:'Use inline links for destinations in text and a separate link for navigation. Keyboard focus thickens the underline.',
  Checkbox:'Use a checkbox for independent choices. Mixed means only part of a group is selected. The game uses switches for settings that take effect immediately.',
  Radio:'Group mutually exclusive choices under one label. Arrow keys move the selection. Opponent uses radios inside a segmented control.',
  Input:'Use a prefix for context and a suffix for units. Keep labels visible when the value changes. A read-only copy field still supports selection.',
  'Text area':'Use a text area for multiple lines. Keep errors below the focus ring. The game log stays selectable when clipboard access is unavailable.',
  Slider:'Use a horizontal track for elapsed time or a vertical one for power. Give the thumb keyboard focus and display the current value.',
  Dial:'Use a dial for a bounded angle. Arrow keys make small adjustments. The game limits the cue angle to 80°.',
  Card:'Keep one decision and its actions together. Leave enough space for the actions to wrap on a phone.',
  Dialog:'Open a dialog for a task that needs the player’s full attention. Keep focus inside until dismissal, then return it to the opener.',
  Panel:'Group related controls or supporting information in a panel. A disclosure keeps its heading visible when collapsed.',
  Tile:'Use a tile when an option needs an icon and a description. Selection stays visible after the press ends.',
  List:'Pair each shortcut or gesture with its action. Align the descriptions so players can scan down the list.',
  Table:'Align numbers by column and keep units in the headings. A sortable heading uses the full cell as its target.',
  Callout:'Show one instruction at a time. Keep the action in place as the step and label change.',
  'Status message':'Describe the outcome near the action that caused it. Keep a recovery action available after an error.',
  Indicator:'Use a dot or a short sequence of marks beside its label. Provide a text equivalent for the current state.',
  Keycap:'Keep key names consistent with the active keyboard. Show a held key only for the duration of the press.',
  Scoreboard:'Show whose turn it is beside the player name. Keep the score centred when the names have different lengths.',
  Marker:'Show the selected target without obscuring the aiming point. The game keeps pocket targets reachable near the edge of the table.',
  'Play area':'Use separate X and Y readings for two-axis input. Moving along one axis keeps the other value in place.'
};
const gameRows = new Map(components.flatMap(([,items]) => items.map(row => [row[0],row])));
for (const [name,note] of Object.entries(usage)) {
  const [label] = componentIndex[name];
  const scene = gameRows.get(label)[2].split(' ')[0];
  references[name] = {note,links:[
    ['Game states','patterns.html#component-' + slug(name)],
    [label,'patterns.html#state-' + scene + '/' + componentSlug(label)],
    ['Shared CSS','architecture.html?file=shared&filter=' + encodeURIComponent(name) + '#css-rules']
  ]};
}

function reviewIndex() {
  const summary = $('findings').querySelector('summary');
  const count = new Set(findings.flatMap(issue => issue.families)).size;
  summary.textContent = `Geometry review · ${count} of ${Object.keys(componentIndex).length} need work`;
  document.querySelector('.introduction a[href="#findings"]').textContent = `Review ${findings.length} geometry findings ↓`;
  const list = $('findings').querySelector('.review-list');
  const total = selector => $('catalog').querySelectorAll(selector).length;
  $('findings').querySelector('.review-scope').textContent =
    `${total('.variant')} variants · ${total('.example')} examples · ${findings.length} findings. Checked at 1280, 390 and 320 px. Game links open both layouts.`;
  for (const issue of findings) {
    const row = el('article','review-item');
    row.id = 'review-' + issue.id;
    row.append(el('span','review-mark',issue.scope),el('h3','',issue.title),
      el('p','',issue.note),el('span','review-families',issue.families.join(' · ')));
    const links = el('div','review-links');
    function add(label,href) {
      const link = el('a','',label);
      link.href = href;
      links.append(link);
    }
    for (const id of issue.samples || []) {
      const sample = $(id);
      const family = sample.closest('.component').querySelector('h2').textContent;
      const variant = sample.querySelector(':scope > h3')?.textContent;
      add(variant ? family + ' · ' + variant : family,'#' + id);
    }
    for (const [label,path] of issue.game || []) add(label + ' ↗','patterns.html#state-' + path);
    row.append(links);
    list.append(row);
  }
}

function specimens(variant, states, width = 180) {
  const row = el('div','variant');
  if (variant) row.append(el('h3','',variant));
  const grid = el('div','examples');
  grid.style.setProperty('--minimum',width + 'px');
  for (const [label,sample] of states) {
    const cell = el('div','example');
    cell.setAttribute('role','group');
    cell.setAttribute('aria-label',label);
    const stage = el('div','stage');
    stage.append(sample);
    cell.append(el('span','state-name',label),stage);
    grid.append(cell);
  }
  row.append(grid);
  return row;
}

// Construct fresh controls on reset so native values, selection, focus
// previews and each specimen's event handlers all return to their defaults.
function populate(only) {
  const rows = new Map();
  function add(name, ...args) {
    if (only && name !== only) return;
    if (!rows.has(name)) rows.set(name,[]);
    const row = specimens(...args);
    if (name === 'Button') buttonHeading(row,args[0]);
    if (args[0]) row.id = slug(name) + '-' + componentSlug(args[0]);
    for (const issue of findings) {
      if (!issue.samples?.includes(row.id || slug(name))) continue;
      for (const cell of row.querySelectorAll('.example')) {
        if (issue.states && !issue.states.includes(cell.ariaLabel)) continue;
        cell.setAttribute('aria-describedby','review-' + issue.id);
        cell.querySelector('.state-name').classList.add('review-mark');
      }
    }
    rows.get(name).push(row);
  }
  controls(add);
  surfaces(add);
  spatial(add);
  for (const [name, variants] of rows) {
    const section = $(slug(name));
    section.querySelector('.variants').replaceChildren(...variants);
    if (name === 'Button') section.querySelector('.sample-options select').value = 'compact';
    if (finishes.has(name)) {
      section.querySelector('.sample-finish input').checked = false;
      delete section.dataset.finish;
    }
  }
}

export function build() {
  const nav = $('contents'), jump = $('jump'), catalog = $('catalog');
  const overview = el('div'), anatomy = el('a','','Control anatomy');
  anatomy.href = '#anatomy';
  overview.append(anatomy);
  nav.append(overview);
  jump.append(new Option('Control anatomy','anatomy'));
  const links = new Map([[$('anatomy'),anatomy]]);
  for (const [group,names] of Object.entries(groups)) {
    const list = el('div'), options = el('optgroup');
    list.append(el('h2','',group));
    options.label = group;
    for (const name of names) {
      const id = slug(name), link = el('a','',name);
      link.href = '#' + id;
      list.append(link);
      options.append(new Option(name,id));
      const section = el('section','component');
      section.id = id;
      section.tabIndex = -1;
      const head = el('div','section-heading');
      const title = el('h2'), anchor = el('a','',name);
      anchor.href = link.href;
      title.append(anchor);
      const reset = el('button','restore-one','Reset');
      reset.prepend(icon('undo'));
      reset.setAttribute('aria-label','Reset ' + name);
      reset.onclick = () => populate(name);
      head.append(title,reset);
      section.append(head);
      for (const issue of findings.filter(item => item.families.includes(name))) {
        link.classList.add('review-nav');
        const scope = issue.samples?.some(id => id === section.id || id.startsWith(section.id + '-'))
          ? 'Needs work' : 'Needs work in game';
        const note = el('a','review-mark review-link',scope + ' · ' + issue.title);
        note.href = '#review-' + issue.id;
        section.append(note);
      }
      const reference = references[name];
      if (reference) {
        const links = el('nav','input-states');
        links.setAttribute('aria-label',name + ' examples and source');
        for (const [title,path] of reference.links) {
          const link = el('a','',title + ' ↗');
          link.href = path;
          links.append(link);
        }
        section.append(el('p','state-name',reference.note),links);
        if (finishes.has(name)) addFinish(section);
      }
      section.append(el('div','variants'));
      catalog.append(section);
      links.set(section,link);
    }
    nav.append(list);
    jump.append(options);
  }
  populate();
  reviewIndex();
  const resetGlass = setupGlass();
  const resetDrawing = setupAnatomy();
  function setWidth(phone) {
    catalog.classList.toggle('phone',phone);
    $('full-width').ariaPressed = String(!phone);
    $('phone-width').ariaPressed = String(phone);
  }
  setWidth(new URLSearchParams(location.search).get('width') === 'phone');
  // Direct links can arrive before the rows exist, so :target alone misses
  // the highlight. The guide opens the disclosure and handles scrolling.
  function highlightFinding() {
    $('findings').querySelector('[aria-current]')?.removeAttribute('aria-current');
    const row = $(location.hash.slice(1));
    if (row?.matches('.review-item')) row.setAttribute('aria-current','location');
  }
  highlightFinding();
  window.addEventListener('hashchange',highlightFinding);
  for (const name of Object.keys(componentIndex)) {
    const section = $(slug(name));
    const rows = section.querySelectorAll('.variant[id]');
    if (rows.length < 2) continue;
    const states = el('nav','input-states');
    states.setAttribute('aria-label',name + (name === 'Input' ? ' states' : ' variants'));
    for (const row of rows) {
      const link = el('a','',row.querySelector('h3').textContent);
      link.href = '#' + row.id;
      states.append(link);
    }
    section.querySelector('.variants').before(states);
  }
  // Release a preview as soon as its example is used, so a pinned focus
  // ring or pressed background never masks the player's next interaction.
  function release(e) {
    const sample = e.target.closest('.stage');
    for (const node of sample?.querySelectorAll('[data-look]') || []) delete node.dataset.look;
  }
  for (const event of ['pointerdown','focusin','click']) catalog.addEventListener(event,release,true);
  $('restore').onclick = () => { populate(); resetDrawing(); resetGlass(); };
  jump.onchange = () => {
    if (location.hash === '#' + jump.value) $(jump.value).scrollIntoView();
    else location.hash = jump.value;
  };
  $('find').oninput = e => {
    const term = e.target.value.trim().toLowerCase();
    for (const link of links.values()) link.hidden = !link.textContent.toLowerCase().includes(term);
    for (const list of nav.children) list.hidden = !list.querySelector('a:not([hidden])');
    $('no-results').hidden = !!nav.querySelector('a:not([hidden])');
    nav.scrollTop = 0;
  };
  $('find').onkeydown = e => {
    if (e.key === 'Enter') nav.querySelector('a:not([hidden])')?.click();
  };
  // Reflow the existing controls. Keep the first visible example in view
  // even when the sections above it gain several rows.
  for (const control of document.querySelectorAll('.width-choice button')) {
    control.onclick = () => {
      if (control.ariaPressed === 'true') return;
      const top = document.querySelector('.mast').offsetHeight;
      const anchor = [...catalog.querySelectorAll('.component,.variant,.example')].find(node => {
        const box = node.getBoundingClientRect();
        return box.top >= top && box.top < innerHeight;
      });
      const before = anchor?.getBoundingClientRect().top;
      const phone = control.id === 'phone-width';
      setWidth(phone);
      const url = new URL(location.href);
      if (phone) url.searchParams.set('width','phone');
      else url.searchParams.delete('width');
      history.replaceState(null,'',url);
      if (anchor) window.scrollBy(0,anchor.getBoundingClientRect().top - before);
    };
  }
  let current, pending;
  function update() {
    pending = false;
    let next = $('anatomy');
    const line = document.querySelector('.mast').offsetHeight + 32;
    for (const section of links.keys()) {
      if (section.getBoundingClientRect().top > line) break;
      next = section;
    }
    if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 1) next = catalog.lastElementChild;
    if (current === next) return;
    links.get(current)?.removeAttribute('aria-current');
    current = next;
    jump.value = next.id;
    const link = links.get(next);
    link.setAttribute('aria-current','location');
    if (!link.hidden && document.activeElement !== $('find')) {
      const r = link.getBoundingClientRect(), box = nav.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) nav.scrollTop += r.top - box.top - box.height/3;
    }
  }
  function schedule() {
    if (!pending) requestAnimationFrame(update);
    pending = true;
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  schedule();
}
