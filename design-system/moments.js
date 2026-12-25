import { changes, forMoment } from './dialog-review.js';
import { setupStates } from './setup-states.js';
import { cssDimensions, cssPixels } from './guide-style.js';
import { playStates } from './play-states.js';
import { matchStates } from './match-states.js';

export const states = [...setupStates, ...playStates, ...matchStates];
// Include the hidden and reopened cards. Push-out declarations and the
// table after a result are live play, outside the dialog sequence.
export const dialogStates = [...setupStates, ...matchStates.filter(({ id }) =>
  id === 'score-winner' || /^(choice|result)(-|$)/.test(id))];
const $ = id => document.getElementById(id);
const controls = 'button,input,textarea,select,.writeup-link,[role=slider],[role=tab],[tabindex="0"]';
const visible = el => el?.getClientRects().length && el.checkVisibility({ visibilityProperty: true });
const next = () => new Promise(resolve => requestAnimationFrame(resolve));
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

function name(el) {
  if (el.matches('.ui-menu')) return el.matches(':popover-open') ? 'More menu' : 'Inline actions';
  // A label may start with a decorative icon and end with a smaller hint.
  const title = [...el.labels?.[0]?.childNodes || []].find(n=>n.nodeType===Node.TEXT_NODE && n.textContent.trim());
  return (el.ariaLabel || title?.textContent || el.textContent.trim() || el.id || el.tagName).trim().slice(0, 65);
}

function menuExpanded(el) {
  return el.matches('.ui-menu__trigger') && el.popoverTargetElement?.matches(':popover-open');
}

function describe(el) {
  const flags = [];
  if (el.matches('.ui-menu')) flags.push(el.matches(':popover-open') ? 'Open' : 'Inline');
  if (el.matches('.ui-menu__trigger')) flags.push(menuExpanded(el) ? 'Expanded' : 'Collapsed');
  if (el.disabled || el.ariaDisabled === 'true') flags.push('Disabled');
  if (el.readOnly) flags.push('Read only');
  if (el.matches('kbd')) flags.push(el.matches('.hit') ? 'Held' : 'Released');
  if (el.matches('.pmark.on')) flags.push('Called');
  if (el.type === 'checkbox' || el.type === 'radio') flags.push(el.checked ? 'On' : 'Off');
  if (el.ariaSelected) flags.push(el.ariaSelected === 'true' ? 'Selected' : 'Unselected');
  if (el.matches('.tile')) flags.push(el.ariaPressed === 'true' ? 'Selected' : 'Unselected');
  else if (el.ariaPressed) flags.push(el.ariaPressed === 'true' ? 'Pressed' : 'Released');
  if (el.ariaExpanded) flags.push(el.ariaExpanded === 'true' ? 'Expanded' : 'Collapsed');
  if (el.ariaValueText || el.ariaValueNow) flags.push(el.ariaValueText || el.ariaValueNow);
  if (el.selectedOptions) flags.push(el.selectedOptions[0]?.text || 'Empty');
  if (el.dataset.look) flags.push(el.dataset.look);
  else if (el.matches(':focus-visible')) flags.push('Focused');
  return flags.join(' · ') || 'Resting';
}

function reveal(el) {
  const shelf = el.closest('.obscroll');
  if (shelf) {
    const y = el.getBoundingClientRect().top - shelf.getBoundingClientRect().top;
    if (y < 0 || y + el.offsetHeight > shelf.clientHeight) shelf.scrollTop += y - shelf.clientHeight / 3;
  }
  const dialog = el.closest('#settings,#lessonlist,#recordpage');
  if (!dialog || el === dialog) return;
  const top = dialog.querySelector('.sethead').getBoundingClientRect().bottom;
  const bottom = dialog.getBoundingClientRect().bottom;
  const box = el.getBoundingClientRect();
  if (!el.closest('.sethead') && (box.top < top || box.bottom > bottom)) {
    dialog.querySelector('.setbody').scrollTop += box.top - top - Math.max(0, (bottom - top - box.height) / 2);
  }
}

// Settings can cover the game shelf, and Lessons or the record can cover Settings.
export function activeDialog(doc) {
  return doc.querySelector('#lessonlist[open],#recordpage[open]') || doc.querySelector('#settings[open]') || doc.querySelector('dialog[open]');
}

// Keep measurements in unscaled game pixels. Exclude controls behind a modal.
function inspect(article, doc, target) {
  const panel = article.querySelector('.probe'), list = panel.querySelector('select'), output = panel.querySelector('dl');
  const buttons = panel.querySelectorAll('[data-look]');
  const hover = doc.defaultView.matchMedia('(hover:hover)').matches;
  let active, items = [], pending = false;
  function refresh() {
    pending = false;
    if (!article.isConnected) return;
    const scope = activeDialog(doc) || doc;
    const found = [...scope.querySelectorAll(controls)].filter(visible);
    if (visible(target) && !found.includes(target) && scope.contains(target)) found.unshift(target);
    if (!found.length) { panel.hidden = true; return; }
    panel.hidden = false;
    if (!found.includes(active)) select(found[0]);
    if (found.length !== items.length || found.some((el, i) => el !== items[i] || name(el) !== list.options[i]?.text)) {
      items = found;
      list.replaceChildren(...items.map((el, i) => new Option(name(el), i)));
    }
    list.value = items.indexOf(active);
    const canHover = hover && !menuExpanded(active) &&
      !active.matches(':checked,[aria-pressed=true],[aria-expanded=true],[aria-selected=true]');
    // The match length buttons retain keyboard focus at a limit.
    const unavailable = look => active.matches(':disabled,.ui-menu') ||
      (active.ariaDisabled === 'true' && look !== 'focus-visible') || (look === 'hover' && !canHover);
    if (active.dataset.look && unavailable(active.dataset.look)) delete active.dataset.look;
    const css = doc.defaultView.getComputedStyle(active), rect = active.getBoundingClientRect();
    const corner = css.borderTopLeftRadius;
    const radius = corner.endsWith('px') ? cssPixels(Math.min(parseFloat(corner), rect.width / 2, rect.height / 2)) : corner;
    const metrics = [
      ['State', describe(active)], ['Box', cssDimensions(Math.round(rect.width), Math.round(rect.height))],
      ['Corner', radius], ['Padding', cssPixels(css.padding.replaceAll('px', ''))],
      ['Type', css.fontFamily.split(',')[0] + ' · ' + cssPixels(parseFloat(css.fontSize))],
      ['Source', active.id ? '#' + active.id : active.localName + (active.classList.length ? '.' + active.classList[0] : '')]
    ];
    output.replaceChildren(...metrics.map(([key, value]) => {
      const group = node('div', '');
      group.append(node('dt', key), node('dd', value));
      return group;
    }));
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String((active.dataset.look || '') === b.dataset.look));
      b.disabled = !!b.dataset.look && unavailable(b.dataset.look);
    }
  }
  function update() {
    if (!pending) requestAnimationFrame(refresh);
    pending = true;
  }
  function select(el) {
    if (active) delete active.dataset.look;
    active = el;
    update();
  }
  list.onchange = () => { select(items[list.value]); reveal(active); };
  for (const b of buttons) b.onclick = () => {
    active.dataset.look = b.dataset.look;
    reveal(active);
    update();
  };
  for (const event of ['focusin','click','change','input','focusout']) {
    doc.addEventListener(event, e => {
      const el = e.target.closest(controls);
      // Live speed also changes the hidden Settings select. Keep inspecting
      // the visible menu row as its label changes.
      if (event !== 'focusout' && visible(el)) select(el);
      else update();
    }, true);
  }
  // CSS can reflow the active field without changing any state attributes.
  doc.defaultView.addEventListener('resize', update);
  // Native popovers can close without a click or an aria-expanded mutation.
  doc.addEventListener('toggle', update, true);
  doc.fonts.ready.then(update);
  // A card can still be scaled during its entrance when inspect() runs.
  for (const event of ['animationend','transitionend']) {
    doc.addEventListener(event, e => { if (e.target.contains(active)) update(); });
  }
  const observer = new MutationObserver(update);
  observer.observe(doc.body, { subtree: true, attributes: true, attributeFilter:
    ['hidden','open','disabled','aria-disabled','aria-pressed','aria-selected','aria-expanded','data-controls','data-face','data-shot','data-active'] });
  // A held key, pocket call or moving replay can update without user
  // input. Keep the state text current without remeasuring every frame.
  if (target.matches('kbd,.pmark,#scrub')) {
    const readout = new MutationObserver(() => {
      const field = output.querySelector('dd');
      if (active === target && field) field.textContent = describe(target);
    });
    readout.observe(target, {attributeFilter:['class','aria-valuetext']});
  }
  active = target;
  refresh();
  return target;
}

// Use the same production controls for the state directory and icon examples.
export async function runState(frame, phone, example) {
  const doc = frame.contentDocument, win = frame.contentWindow;
  const find = q => doc.querySelector(q);
  async function wait(q) {
    const end = performance.now() + 4000;
    while (frame.isConnected) {
      const el = find(q);
      if (visible(el)) return el;
      if (performance.now() >= end) break;
      // WebKit pauses games below the fold. Give the game a render before
      // checking the deadline, even when the guide itself has kept drawing.
      await new Promise(resolve => win.requestAnimationFrame(resolve));
    }
    throw new Error('Waiting for ' + q);
  }
  await next();
  await example.run({
    p: win.__pool, doc, phone, wait, click: q => find(q).click(),
    change(q, value) {
      const el = find(q);
      if (el.type === 'checkbox') el.checked = value;
      else el.value = value;
      el.dispatchEvent(new win.Event('change', { bubbles: true }));
    }
  });
  await next();
  const selector = typeof example.target === 'function' ? example.target(phone) : example.target;
  const counterpart = await wait(selector);
  const preferred = example.selector && find(example.selector);
  const target = preferred && visible(preferred) ? preferred : counterpart;
  return target;
}

// A modal can take focus across an inert iframe boundary. Keep focus in
// the gallery while running the recipe, including its deferred autofocus.
export async function prepareSample(frame, phone, example) {
  const doc = frame.contentDocument;
  const paused = [...doc.querySelectorAll('body:not([inert]),dialog:not([inert])')];
  for (const el of paused) el.inert = true;
  try {
    const target = await runState(frame, phone, example);
    await next();
    return target;
  } finally {
    for (const el of paused) el.inert = false;
  }
}

export function phoneSize(narrow, landscape = false) {
  const [width,height] = narrow ? [320,640] : [390,844];
  return landscape ? [height,width] : [width,height];
}

export function gameFrame(example, phone) {
  const frame = document.createElement('iframe');
  const device = phone ? 'phone' : 'desktop', title = phone ? (example.phoneSize?.[0] === 600 ? 'Tablet' : 'Phone') : 'Desktop';
  const [width, height] = phone ? example.phoneSize ?? [390, 844] : example.desktopSize ?? [1280, 800];
  frame.title = title + ' · ' + example.label;
  frame.allow = "fullscreen 'none'";
  frame.style.width = width + 'px';
  frame.style.height = height + 'px';
  frame.src = 'table.html?device=' + device + (example.unlocked ? '&unlocked=1' : '') +
    (example.specimen ? '&seeded' : '') + (example.standard ? '' : '#play');
  return { frame, device, title, width, height };
}

// Every live study uses the same viewport, including controls for actual size.
let viewport;
function makeViewport() {
  if (!viewport) {
    viewport = document.createElement('template');
    viewport.innerHTML = `
      <article>
        <div class="view-heading"><h3></h3><span></span><button type="button" aria-pressed="false">1∶1</button></div>
        <div class="window"><div class="canvas"></div></div>
        <p role="status" class="caption"></p>
        <div class="probe" hidden>
          <label>Inspect <span class="ui-select"><select class="ui-select__input"></select></span></label>
          <div class="tools" role="group" aria-label="Preview control styling">
            <button data-look="" aria-pressed="true">Live</button><button data-look="hover" aria-pressed="false">Hover</button><button data-look="focus-visible" aria-pressed="false">Focus</button><button data-look="active" aria-pressed="false">Hold</button>
          </div>
          <dl></dl>
        </div>
      </article>`;
  }
  return viewport.content.firstElementChild.cloneNode(true);
}

export function deviceView(example, phone, host = $('moment-host'), show = inspect) {
  const initial = gameFrame(example, phone);
  const { frame, device } = initial;
  let { width, height } = initial;
  const article = makeViewport();
  const box = article.querySelector('.window'), canvas = article.querySelector('.canvas');
  const zoom = article.querySelector('button'), status = article.querySelector('[role=status]');
  article.dataset.device = device;
  if (example.specimen) article.querySelector('.probe').remove();
  function labelViewport() {
    const title = phone && width === 320 ? 'Phone' : initial.title;
    article.querySelector('h3').textContent = title;
    article.querySelector('.view-heading span').textContent = cssDimensions(width, height);
    frame.title = title + ' · ' + example.label;
    article.querySelector('select')?.setAttribute('aria-label', title + ' control');
    zoom.setAttribute('aria-label', title + ' at actual size');
  }
  labelViewport();
  function fit() {
    if (!box.clientWidth) return;
    const factor = zoom.ariaPressed === 'true' ? 1 : Math.min(1, box.clientWidth / width);
    canvas.style.width = width * factor + 'px';
    canvas.style.height = height * factor + 'px';
    frame.style.transform = 'scale(' + factor + ')';
    const limit = example.specimen ? Math.min(innerHeight * .42, 460) : innerHeight * .7;
    box.style.height = Math.min(height * factor, zoom.ariaPressed === 'true' ? limit : height) + 'px';
  }
  // A switch between one game and a pair changes the viewport width.
  // Fit outside the observer so writing its height can't re-enter delivery.
  let pendingFit, previousWidth;
  const observer = new ResizeObserver(([entry]) => {
    if (previousWidth === entry.contentRect.width) return;
    previousWidth = entry.contentRect.width;
    cancelAnimationFrame(pendingFit);
    pendingFit = requestAnimationFrame(fit);
  });
  observer.observe(box);
  let selected;
  function centerSelection() {
    if (!selected || zoom.ariaPressed !== 'true') return;
    const rect = selected.getBoundingClientRect();
    // Centre short labels. For a paragraph or log wider than the pane, start
    // at the first line to keep the opening words in view at actual size.
    const left = rect.width > box.clientWidth && getComputedStyle(selected).textAlign !== 'center'
      ? rect.left - 8 : rect.left + (rect.width - box.clientWidth) / 2;
    const top = rect.top + (Math.min(rect.height, box.clientHeight - 16) - box.clientHeight) / 2;
    box.scrollTo(left, top);
  }
  zoom.onclick = () => {
    zoom.ariaPressed = String(zoom.ariaPressed !== 'true');
    fit();
    box.scrollTo((canvas.clientWidth - box.clientWidth) / 2, 0);
    centerSelection();
    if (example.specimen) zoom.textContent = zoom.ariaPressed === 'true' ? 'Fit' : '1∶1';
  };
  // Change the actual viewport without replacing the game or dismissing its menu.
  if (example.resize || (phone && example.compact)) {
    const resize = document.createElement('button');
    const nextSize = () => example.compact
      ? phoneSize(Math.min(width,height) !== 320, width > height)
      : width !== initial.width ? [initial.width, initial.height] : phone ? [1280, 800] : [390, 844];
    const label = () => (nextSize()[0] < width ? 'Narrow to ' : 'Widen to ') + cssPixels(nextSize()[0]);
    resize.className = 'review-resize';
    resize.textContent = label();
    resize.disabled = true;
    function setSize(size) {
      [width, height] = size;
      frame.style.width = width + 'px';
      frame.style.height = height + 'px';
      labelViewport();
      resize.textContent = label();
      fit();
      box.scrollTo(0, 0);
    }
    resize.onclick = () => setSize(nextSize());
    article.querySelector('.view-heading').after(resize);
    frame.addEventListener('table-ready', () => { resize.disabled = false; }, { once:true });
    if (phone && example.rotate) {
      const rotate = document.createElement('button');
      rotate.className = 'review-rotate';
      rotate.textContent = 'Rotate phone';
      rotate.disabled = true;
      rotate.onclick = () => setSize([height, width]);
      resize.after(rotate);
      frame.addEventListener('table-ready', () => { rotate.disabled = false; }, { once:true });
    }
  }
  status.textContent = 'Preparing ' + example.label + '…';
  frame.addEventListener('table-ready', async () => {
    try {
      const doc = frame.contentDocument;
      const prepare = example.keepFocus ? prepareSample : runState;
      const target = await prepare(frame, phone, example);
      reveal(target);
      if (!frame.isConnected) return;
      // A desktop-only component has no phone box to measure. Keep the
      // narrow game visible without labelling an unrelated control as its peer.
      if (phone && example.phoneNotice) {
        status.textContent = example.phoneNotice;
        article.dataset.ready = example.id;
        return;
      }
      selected = show(article, doc, target);
      if (selected) {
        reveal(selected);
        centerSelection();
      }
      status.hidden = true;
      article.dataset.ready = example.id;
    } catch (error) {
      if (!frame.isConnected) return;
      article.dataset.error = example.id;
      status.textContent = 'Could not prepare ' + example.label + '. ' + error.message;
      console.error(example.id, device, error);
    }
  }, { once: true });
  // Keep the same dimensions while the specimen is offscreen.
  if (example.placeholder) status.hidden = true;
  else if (!example.defer) canvas.append(frame);
  // WebKit can suspend the game loop below the fold while the guide's setup
  // deadline keeps running. Start the recipe only when this viewport is visible.
  let visibility;
  if (example.defer && !example.placeholder) {
    visibility = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      visibility.disconnect();
      canvas.append(frame);
    });
    visibility.observe(box);
  }
  host.append(article);
  fit();
  return () => { observer.disconnect(); cancelAnimationFrame(pendingFit); visibility?.disconnect(); article.remove(); };
}

export function wireMoments(shortcuts) {
  const menu = $('moment'), families = $('families'), all = $('state-list');
  const buttons = new Map();
  let cleanup = [];
  let items;
  const fragment = item => (items === dialogStates ? '#dialog-' : '#state-') + item.id;
  $('state-total').textContent = states.length;
  $('dialog-total').textContent = dialogStates.length;
  const review = $('dialog-review');
  const updated = dialogStates.filter(item => forMoment(item.id).length);
  $('review-count').textContent = `Review ${changes.length} fixes across ${updated.length} moments`;
  for (const f of changes) {
    const link = node('a', f.title);
    const id = f.ids.split(' ')[0];
    link.href = '#dialog-' + id;
    link.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      $('dialog-findings').open = false;
      open(dialogStates.find(item => item.id === id));
      const detail = $('moment-findings').children[forMoment(id).indexOf(f)];
      detail.open = true;
      detail.querySelector('summary').focus({preventScroll:true});
      $('browse').scrollIntoView();
    };
    const row = node('li', '');
    row.append(link);
    if (f.device) row.append(node('small', ' · ' + f.device));
    $('finding-links').append(row);
  }
  function populate(list) {
    if (list === items) return;
    items = list;
    menu.replaceChildren();
    families.replaceChildren();
    all.replaceChildren();
    buttons.clear();
    $('find-state').value = '';
    review.hidden = items !== dialogStates;
    for (const link of $('dialogs').children) {
      if (link.hash === (items === dialogStates ? '#dialogs' : '#moments')) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    for (const group of new Set(items.map(s => s.group))) {
      const members = items.filter(s => s.group === group);
      const button = node('button', group);
      button.append(node('span', members.length));
      button.onclick = () => open(members[0]);
      families.append(button);
      buttons.set(group, button);
      const options = document.createElement('optgroup');
      options.label = group;
      const section = node('div', '');
      section.append(node('h3', group));
      for (const item of members) {
        const marked = items === dialogStates && updated.includes(item);
        options.append(new Option(item.label + (marked ? ' · Updated' : ''), item.id));
        const link = node('a', item.label);
        if (marked) link.append(node('span', ' · Updated'));
        link.href = fragment(item);
        link.dataset.search = (group + ' ' + link.textContent + ' ' + item.note + ' ' + item.id).toLowerCase();
        link.onclick = event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          open(item);
          $('browse').scrollIntoView();
        };
        section.append(link);
      }
      menu.append(options);
      all.append(section);
    }
  }
  $('dialog-guide').addEventListener('click', e => {
    const link = e.target.closest('a');
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
    $('dialog-guide').open = false;
    if (link.hash === location.hash) follow();
  });
  $('find-state').oninput = e => {
    const term = e.target.value.trim().toLowerCase();
    for (const section of all.children) {
      for (const a of section.querySelectorAll('a')) a.hidden = !a.dataset.search.includes(term);
      section.hidden = !section.querySelector('a:not([hidden])');
    }
  };
  const current = () => items.find(s => s.id === menu.value);
  function describe(item) {
    menu.value = item.id;
    $('ordinal').textContent = (items.findIndex(s => s.id === item.id) + 1) + ' / ' + items.length;
    const back = $('component-back');
    back.hidden = !item.component;
    if (item.component) {
      back.href = '#' + item.card;
      back.textContent = '↑ ' + item.component;
    }
    $('moment-description').textContent = (item.component ? item.component + ' · ' : '') + item.note;
    const notes = $('moment-findings');
    notes.replaceChildren();
    if (items === dialogStates) for (const f of forMoment(item.id)) {
      const detail = node('details', '');
      detail.append(node('summary', f.title + (f.device ? ' · ' + f.device : '')), node('p', f.check));
      notes.append(detail);
    }
    for (const [group, b] of buttons) b.setAttribute('aria-pressed', String(item.group === group));
    const selected = buttons.get(item.group);
    families.scrollLeft += selected.getBoundingClientRect().left - families.getBoundingClientRect().left -
      (families.clientWidth - selected.offsetWidth) / 2;
  }
  function close() {
    for (const remove of cleanup) remove();
    cleanup = [];
    $('open-moment').textContent = 'Open pair';
    $('close-moment').hidden = true;
  }
  function open(item) {
    close();
    describe(item);
    history.replaceState(null, '', item.fragment || fragment(item));
    const rotate = item.id === 'score-winner' || item.id.startsWith('result');
    cleanup = [deviceView(item, false), deviceView({...item,compact:true,rotate}, true)];
    $('open-moment').textContent = 'Restart pair';
    $('close-moment').hidden = false;
  }
  const step = n => open(items[(items.indexOf(current()) + n + items.length) % items.length]);
  $('prev-state').onclick = () => step(-1);
  $('next-state').onclick = () => step(1);
  $('close-moment').onclick = () => { close(); history.replaceState(null, '', items === dialogStates ? '#dialogs' : '#moments'); };
  $('open-moment').onclick = () => open(shortcuts.get(location.hash) || current());
  menu.onchange = () => open(current());
  function follow() {
    const hash = location.hash;
    const dialogs = hash === '#dialogs' || hash.startsWith('#dialog-');
    const list = dialogs ? dialogStates : states;
    const start = dialogs ? '#dialogs' : '#moments';
    const item = shortcuts.get(hash) || list.find(s => hash === (dialogs ? '#dialog-' : '#state-') + s.id);
    if (!item && hash !== start) return;
    const changed = items !== list;
    populate(list);
    if (item || changed || !cleanup.length) open(item || current());
    $(dialogs ? 'dialogs' : item ? 'families' : 'moments').scrollIntoView();
  }
  populate(states);
  describe(items[0]);
  addEventListener('hashchange', follow);
  follow();
}
