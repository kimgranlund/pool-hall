// Navigation, page links and the first search results share a single order.
const pages = [
  ['index','Overview','Brand and a live break',[
    ['library','Explore the guide'],['brand','Brand'],['product','One shot','aim impact sound referee replay'],['spin','Spin and power']
  ]],
  ['foundations','Foundations','Colours, type, icons and tokens',[
    ['tokens','Design tokens'],['patterns.html#geometry','Geometry and spacing']
  ]],
  ['colours','Colours','Interface roles and physical references',[
    ['ui-colours','Interface palette','UI colors'],['colour-live','Colours in play'],['colour-surfaces','Physical colours'],
    ['colour-balls','Ball sets'],['colour-review','Physical references'],['colour-library','Colour index','color swatches provenance']
  ]],
  ['typography','Typography','Font families and type styles',[
    ['type-faces','Font families','Archivo Inter Paper Mono'],['type-live','Examples in play'],['type-usage','Type guidelines'],
    ['type-scale','Size scale'],['type-examples','Styles at actual size']
  ]],
  ['iconography','Iconography','Drawings, keylines and exports',[
    ['icon-tools','Icon gallery','SVG construction grid'],['icon-usage','Icon guidelines']
  ]],
  ['architecture','CSS Architecture','Selectors, specificity, layers and component ownership',[
    ['css-overview','Specificity','CSS audit distribution'],['css-sources','Stylesheets'],['css-rules','Selector inventory','duplicates overrides media queries'],
    ['css-findings','Review findings','switch focus tab strip'],['css-owners','Component ownership','CSS dependencies'],
    ['css-layers','Cascade layers','CSS architecture migration'],['css-conventions','Selector conventions','classes naming variants']
  ]],
  ['components','Components','28 standalone controls and surfaces',[
    ['anatomy','Control anatomy'],['scale','Geometry guidelines','spacing sizing insets focus targets']
  ]],
  ['patterns','Patterns','136 examples in the game',[
    ['components','Component list'],['phone-layouts','Phone layouts','320 px spin push out replay landscape lessons cue angle controls placement 14.1 decision'],
    ['geometry','Usage and geometry','spacing sizes radius'],['component-examples','Live examples'],
    ['moments','Game states','desktop mobile'],['dialogs','Dialog moments','75 copy language CNL desktop mobile'],['catalogue','Find a state'],['state-guide','Inspect the game']
  ]],
  ['interaction','Interaction','Gestures, shortcuts and feedback',[
    ['review-index','Find an interaction'],['review-nav','Try an action'],['review-method','Usage guidelines'],
    ['review-limits','Known limits'],['interaction-practice','Stroke practice'],['interaction-gestures','Gestures']
  ]],
  ['materials','Materials','Cloth, balls, cues and lighting',[
    ['table','Material inspector','rails pockets cushion slate castings'],['material-play','Materials in play'],['material-notes','Rendering guidelines'],
    ['cloth','Cloth'],['balls','Balls'],['lighting','Lighting and shadows'],['cues','Cues'],['paint','Rendering layers']
  ]],
  ['sound','Sound','Generated audio and room ambience',[
    ['sound-controls','Sound controls','audio speed pan volume'],['sound-contacts','Contact sounds','impact cue tip pocket cushion'],
    ['ambience','Pool hall ambience'],['sound-references','Listening references']
  ]],
  ['playground','Playground','Compare live games side by side',[
    ['glass','Liquid glass controls','current comparison desktop mobile'],['./#product','Play a break']
  ]]
];
const path = id => id === 'index' ? './' : id + '.html';
const subpages = new Set(['colours','typography','iconography','architecture']);
const sectionLink = (id, target) => target.includes('#') ? target : path(id) + '#' + target;

// Keep existing links and their device / example parameters. Resolve them
// before any of the overview's game or measurement code starts.
export function redirectBookmark() {
  const old = location.hash.slice(1);
  if (!old || old === 'icon-size') return false;
  const hash = ({'component-checks':'components',interface:'geometry','type-compare':'type-live'})[old] || old;
  const routes = [
    ['architecture',/^css-/],
    ['playground',/^glass/],
    ['patterns',/^(components?$|component-|by-control|state-|dialog-|dialogs|moments|geometry|picker-proof|scale|ruler|lengths|field-|wide-inset|rtl|unavailable|catalogue|families|browse|moment|find-state|open-moment|close-moment|ordinal|prev-state|next-state)/],
    ['foundations',/^(tokens?|groups|count)/],
    ['iconography',/^(icon|glyph-|trial-|revision-|redraw-|recommended-|concepts$)/],
    ['typography',/^(type|typography|role-|find-type)/],
    ['colours',/^(colour|ui-|paint-)/],
    ['materials',/^(material|table|views|study|measurement|cloth|fabric|ball|turn|lift|cue|angle|elevation|power|pull|light|lamp|pocket|rails|castings|mouth|layers|lit|shadows|foot|finish|friction|paint|layer|declarations)/],
    ['sound',/^(sound|ambience)/],
    ['interaction',/^(interaction|review|try-|fix-)/]
  ];
  const destination = routes.find(([,match]) => match.test(hash));
  if (!destination) return false;
  location.replace(path(destination[0]) + location.search + '#' + hash);
  return true;
}

function link(href, label) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = label;
  return a;
}

function contents(page, menu) {
  const current = pages.findIndex(([id]) => id === page);
  const directory = document.getElementById('library');
  const pager = document.createElement('div');
  pager.className = 'guide-pager';
  const chapters = menu.querySelector('.guide-chapters');
  for (const [i,[id,title,description]] of pages.entries()) {
    const a = link(path(id),title);
    if (subpages.has(id)) a.className = 'guide-child';
    if (id === page) a.setAttribute('aria-current','page');
    chapters.append(a);
    if (directory && i && !subpages.has(id)) {
      const item = link(path(id),title);
      const copy = document.createElement('span');
      copy.textContent = description;
      item.append(copy);
      directory.append(item);
    }
    if (Math.abs(i - current) === 1) pager.append(link(path(id),i < current ? '← ' + title : title + ' →'));
  }
  if (current === 0) pager.prepend(link('../#overview','How Pool Hall works ↗'));
  if (current === pages.length-1) pager.append(link('./','Overview ↑'));
  document.querySelector('main').append(pager);
  const local = document.getElementById('component-nav');
  if (local) {
    menu.append(local);
  } else {
    const section = document.createElement('nav');
    section.className = 'guide-local';
    section.setAttribute('aria-label','On this page');
    const title = document.createElement('strong');
    title.textContent = 'On this page';
    section.append(title);
    for (const [id,label] of pages[current][3]) {
      if (!id.includes('#')) section.append(link('#'+id,label));
    }
    menu.append(section);
  }
}

export function mountGuide(page, game, manifest) {
  const header = document.createElement('header');
  header.className = 'mast';
  header.innerHTML = `
    <div class="guide-bar">
      <button type="button" id="guide-menu" aria-label="Open navigation" aria-haspopup="dialog">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
      </button>
      <a id="identity" href="./" aria-label="Pool Hall design system">Pool Hall</a>
      <a href="./" class="guide-title">Design system</a>
      <button type="button" id="guide-search" aria-label="Search design system" aria-haspopup="dialog">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>
        <span>Search design system</span><kbd>/</kbd>
      </button>
      <a class="guide-game" href="../">Play Pool Hall ↗</a>
    </div>`;
  const rail = document.createElement('aside');
  rail.id = 'guide-rail';
  rail.innerHTML = '<nav class="guide-chapters" aria-label="Design system"></nav>';
  const drawer = document.createElement('dialog');
  drawer.id = 'guide-drawer';
  drawer.setAttribute('aria-label','Navigation');
  drawer.innerHTML = '<div>Design system<button type="button" aria-label="Close navigation">×</button></div>';
  const main = document.querySelector('main');
  const frame = document.createElement('div');
  frame.className = 'guide-layout';
  const skip = link('#guide-content','Skip to content');
  skip.className = 'guide-skip';
  main.tabIndex = -1;
  document.body.prepend(skip,header,frame,drawer);
  frame.append(rail,main);
  contents(page,rail);
  const actions = document.querySelector('.component-actions');
  if (actions) header.append(actions);

  const toggle = header.querySelector('#guide-menu');
  const close = () => drawer.close();
  toggle.onclick = () => {
    drawer.append(rail);
    drawer.showModal();
  };
  drawer.querySelector('button').onclick = close;
  drawer.addEventListener('click',e => {
    if (e.target.closest('a') || e.clientX > drawer.getBoundingClientRect().right) close();
  });
  drawer.addEventListener('close',() => frame.prepend(rail));
  matchMedia('(min-width:1100px)').addEventListener('change',close);

  const pagesAndSections = pages.flatMap(([id,title,keywords,sections]) => [
    {title,href:path(id),group:'Design system',keywords},
    ...sections.map(([target,name,terms='']) => ({title:name,group:title,href:sectionLink(id,target),keywords:terms}))
  ]);
  search(header.querySelector('#guide-search'),pagesAndSections,game,manifest);
}

// Search the product catalogues only when requested. Tokens, role names and
// hyphenated state ids should all be findable with ordinary words.
const normal = text => text.toLowerCase().replace(/colours?/g,'color').replace(/[-_·/]+/g,' ').trim();
function search(trigger, pagesAndSections, game, manifest) {
  const dialog = document.createElement('dialog');
  dialog.id = 'guide-finder';
  dialog.setAttribute('aria-label','Search design system');
  dialog.innerHTML = `
    <div class="finder-field">
      <input type="search" placeholder="Search design system" aria-label="Search design system" autocomplete="off" autofocus
        role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="guide-results">
      <button type="button">Close</button>
    </div>
    <p role="status"></p>
    <div id="guide-results" role="listbox" aria-label="Results"></div>`;
  document.body.append(dialog);
  const field = dialog.querySelector('input');
  const list = dialog.querySelector('#guide-results');
  const hint = dialog.querySelector('[role=status]');
  let selection, entries, loading;
  function highlight(i) {
    list.children[selection]?.setAttribute('aria-selected','false');
    selection = i;
    const item = list.children[i];
    if (!item) return field.removeAttribute('aria-activedescendant');
    item.setAttribute('aria-selected','true');
    field.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({block:'nearest'});
  }
  function update() {
    const term = normal(field.value);
    let hits;
    if (term) {
      if (!entries) {
        list.replaceChildren();
        hint.textContent = 'Loading the index…';
        return;
      }
      const words = term.split(/\s+/);
      const score = item => item.name === term ? 0 : item.name.startsWith(term) || normal(item.group + ' ' + item.title).endsWith(' ' + term) ? 1 :
        item.name.includes(term) ? 2 : words.every(word => item.name.includes(word)) ? 3 :
        normal(item.group).startsWith(term) ? 4 : 5;
      hits = entries.filter(item => words.every(word => item.text.includes(word))).sort((a,b) => score(a)-score(b));
      hint.textContent = hits.length ? (hits.length > 60 ? 'First 60 of ' : '') + hits.length +
        (hits.length === 1 ? ' result' : ' results') : 'No matches. Try a component name, colour or action.';
    } else {
      hits = pagesAndSections.filter(item => item.group === 'Design system');
      hint.textContent = 'Browse pages';
    }
    list.replaceChildren(...hits.slice(0,60).map(({title,href,group},i) => {
      const item = link(href,title);
      item.id = 'guide-result-' + i;
      item.tabIndex = -1;
      item.setAttribute('role','option');
      item.setAttribute('aria-selected','false');
      const label = document.createElement('span');
      label.textContent = group;
      if (term) item.append(label);
      return item;
    }));
    list.scrollTop = 0;
    highlight(0);
  }
  trigger.onclick = () => {
    dialog.showModal();
    field.select();
    update();
    if (!loading) {
      loading = import('./search-index.js').then(m => m.searchIndex(game,manifest)).then(items => {
        entries = [...pagesAndSections,...items].map(item => ({
          ...item, name:normal(item.title), text:normal([item.title,item.group,item.keywords].join(' '))
        }));
        // The list of pages needs no index. Redrawing it would undo an arrow key pressed while this loaded.
        if (dialog.open && normal(field.value)) update();
      }).catch(error => {
        loading = null;
        entries = pagesAndSections.map(item => ({...item,name:normal(item.title),text:normal(item.title)}));
        hint.textContent = 'Only pages are available. Reopen search to retry.';
        console.error(error);
      });
    }
  };
  dialog.querySelector('button').onclick = () => dialog.close();
  field.oninput = update;
  field.onkeydown = event => {
    if (!list.children.length) return;
    if (event.key === 'Enter') list.children[selection].click();
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const n = list.children.length;
      highlight((selection + (event.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else return;
    event.preventDefault();
  };
  dialog.onclick = event => {
    const a = event.target.closest('a');
    if (a) {
      dialog.close();
      if (a.href === location.href && a.hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    }
  };
  addEventListener('keydown',event => {
    if (event.defaultPrevented || document.querySelector('dialog:modal') ||
      event.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (event.key === '/' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k')) {
      event.preventDefault();
      trigger.click();
    }
  });
}
