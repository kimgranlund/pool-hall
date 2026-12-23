import { wrapSelect } from './guide-style.js';
import { el, icon, button, stableLabel } from './standalone-kit.js';

const looks = ['Default','Hover','Focus','Pressed','Disabled'];
function preview(node, state) {
  if (state === 'Disabled') node.disabled = true;
  if (state === 'Focus') node.dataset.look = 'focus';
  if (state === 'Hover') node.dataset.look = 'hover';
  if (state === 'Pressed') node.dataset.look = 'active';
  return node;
}
const examples = (names, create) => names.map(name => [name,create(name)]);
function named(node, label) {
  node.setAttribute('aria-label',label);
  return node;
}
function iconButton(name, label) {
  const b = named(button('', 'icon-only'),label);
  b.append(icon(name));
  b.title = label;
  return b;
}
function toggle(b, selected) {
  b.ariaPressed = String(selected);
  b.onclick = () => { b.ariaPressed = String(b.ariaPressed !== 'true'); };
  return b;
}

const selectedStates = ['Selected','Selected · hover','Selected · focus','Selected · pressed','Selected · disabled'];

export function action(kind, state) {
  const selected = state.startsWith('Selected');
  const b = actionControl(kind,selected || state === 'Saved');
  b.classList.add('action');
  b.dataset.size = 'compact';
  const look = selected ? state.split(' · ')[1] : state;
  return preview(b,looks.find(name => name.toLowerCase() === look?.toLowerCase()));
}

function actionControl(kind, saved) {
  if (kind === 'Icon') return toggle(iconButton('settings','Settings'),saved);
  if (kind === 'Toggle') return toggle(button('Pin'),saved);
  if (kind === 'Overlay') return toggle(button('Mark','overlay'),saved);
  const b = button('',kind === 'With icon' ? 'with-icon' : kind.toLowerCase());
  if (kind === 'Underlined') {
    b.dataset.variant = 'quiet';
    b.classList.add('link');
  }
  function paint() {
    b.replaceChildren(stableLabel(saved ? 'Saved' : 'Save','Saved'));
    if (kind === 'With icon') b.prepend(icon(saved ? 'pass' : 'plus'));
  }
  b.onclick = () => { saved = !saved; paint(); };
  paint();
  return b;
}

function disclosure(state, underlined = false) {
  const box = el('div','button-disclosure');
  const b = button('Details'), note = el('span','state-name','Saved today');
  b.dataset.size = 'compact';
  if (underlined) {
    b.dataset.variant = 'quiet';
    b.classList.add('link');
  }
  note.id = 'button-details-' + ++serial;
  b.setAttribute('aria-controls',note.id);
  const show = open => { b.ariaExpanded = String(open); note.hidden = !open; };
  b.onclick = () => show(note.hidden);
  show(state.startsWith('Expanded'));
  preview(b,state.replace('Expanded · ',''));
  box.append(b,note);
  return box;
}

function link(state, kind) {
  const a = el('a','ui-link','View cards');
  a.dataset.variant = kind.toLowerCase();
  if (state === 'Disabled') {
    a.setAttribute('role','link');
    a.ariaDisabled = 'true';
  } else {
    a.href = '#card';
    preview(a,state);
  }
  return a;
}

function menu(kind,state) {
  const action = kind === 'Actions', multi = kind === 'Multiple choice';
  const wrap = el('div','menu-example');
  const opener = action ? iconButton('more','Zoom options') : button('');
  opener.classList.add('ui-menu__trigger');
  const label = stableLabel('Options','Options');
  let zoom = action && state === 'Item disabled' ? 25 : 100;
  const reading = el('output','',zoom + '%');
  if (action) {
    const head = el('div','menu-actions');
    head.append(opener,reading);
    wrap.append(head);
  } else {
    const caret = icon('caret');
    caret.classList.add('ui-menu__caret');
    opener.append(label,caret);
    wrap.append(opener);
  }
  const list = named(el('div','ui-menu'),action ? 'Zoom' : multi ? 'Columns' : 'Order');
  list.id = 'menu-items-' + ++serial;
  list.dataset.variant = action ? 'actions' : 'choices';
  list.setAttribute('role','menu');
  opener.setAttribute('aria-haspopup','menu');
  opener.setAttribute('aria-controls',list.id);
  const trigger = kind === 'Trigger' || state === 'Closed' || state === 'Disabled';
  const selected = state.startsWith('Selected');
  const look = selected ? looks.find(l => state.endsWith(l.toLowerCase())) : state;
  if (trigger) preview(opener,look);
  const labels = action ? ['Zoom in','Zoom out','Reset zoom'] : ['Name','Date','Size'];
  const options = labels.map((text,i) => {
    const b = action ? iconButton(['plus','minus','undo'][i],text) : button(text,'quiet');
    b.classList.add('ui-menu__item');
    b.setAttribute('role',action ? 'menuitem' : multi ? 'menuitemcheckbox' : 'menuitemradio');
    b.tabIndex = -1;
    if (action) b.removeAttribute('title');
    else {
      const mark = icon('pass');
      mark.classList.add('ui-menu__check');
      b.append(mark);
      b.ariaChecked = String(multi ? i === 0 || (i === 1 && selected) : i === (selected ? 1 : 0));
      if (!multi && selected) label.firstChild.textContent = 'Date';
    }
    if (!trigger && i === 1) preview(b,look === 'Item disabled' ? 'Disabled' : look);
    b.onclick = () => {
      if (multi) {
        b.ariaChecked = String(b.ariaChecked !== 'true');
        return;
      }
      if (action) {
        zoom = i === 2 ? 100 : Math.min(200,Math.max(25,zoom + (i ? -25 : 25)));
        reading.value = zoom + '%';
        options[0].disabled = zoom === 200;
        options[1].disabled = zoom === 25;
        if (b.disabled) options[2].focus();
        if (i !== 2) return;
      } else {
        for (const item of options) item.ariaChecked = String(item === b);
        label.firstChild.textContent = text;
      }
      show(false);
      opener.focus();
    };
    list.append(b);
    return b;
  });
  function show(open) {
    opener.ariaExpanded = String(open);
    list.toggleAttribute('data-open',open);
    list.hidden = !open;
  }
  function open(last) {
    show(true);
    options.filter(item => !item.disabled).at(last ? -1 : 0).focus();
  }
  opener.onclick = () => list.hidden ? open(false) : show(false);
  wrap.onkeydown = e => {
    if (e.target === opener && ['ArrowDown','ArrowUp'].includes(e.key)) {
      e.preventDefault();
      open(e.key === 'ArrowUp');
    } else if (!list.hidden && e.key === 'Escape') {
      e.preventDefault();
      show(false);
      opener.focus();
    }
  };
  navigate(list,options,true,() => {});
  // Safari can blur the focused item before dispatching a mouse click.
  wrap.onmousedown = e => e.target.closest('button:enabled')?.focus();
  wrap.onfocusout = e => { if (!wrap.contains(e.relatedTarget)) show(false); };
  show(!trigger);
  wrap.append(list);
  return wrap;
}

// Keyboard navigation for groups with a single tab stop.
function navigate(group, items, vertical, activate) {
  group.addEventListener('keydown',e => {
    const live = items.filter(item => !item.disabled);
    const i = live.indexOf(e.target);
    if (i < 0) return;
    const positions = {Home:0,End:live.length-1,
      [vertical ? 'ArrowUp' : 'ArrowLeft']:(i+live.length-1)%live.length,
      [vertical ? 'ArrowDown' : 'ArrowRight']:(i+1)%live.length};
    if (!Object.hasOwn(positions,e.key)) return;
    e.preventDefault();
    const next = live[positions[e.key]];
    activate(next);
    next.focus();
  });
}

function tool(key,label) {
  const item = iconButton(key,label);
  item.classList.add('ui-toolbar__item');
  item.removeAttribute('title');
  return item;
}

function toolbar(kind,state) {
  const vertical = kind === 'Vertical', grouped = kind === 'Grouped';
  const bar = named(el('div','ui-toolbar'),'View');
  bar.setAttribute('role','toolbar');
  bar.ariaOrientation = vertical ? 'vertical' : 'horizontal';
  if (kind === 'Compact') bar.dataset.variant = 'compact';
  const groups = grouped ? ['Position','Display'].map(label => {
    const group = named(el('div','ui-toolbar__group'),label);
    group.setAttribute('role','group');
    bar.append(group);
    return group;
  }) : [bar];
  const tools = [['left','Left'],['right','Right'],['enter','Expand'],['settings','Settings']];
  const overflow = kind === 'More';
  if (overflow) tools.splice(2,2,['more','More']);
  const items = tools.map(([key,label],i) => {
    const b = tool(key,label);
    if (!overflow || i !== 2) toggle(b,i === 2 && state.startsWith('Selected'));
    if (i === 2) preview(b,state.startsWith('Selected') ? looks.find(l => state.endsWith(l.toLowerCase())) : state);
    if (state === 'All disabled') b.disabled = true;
    b.tabIndex = i === 0 && !b.disabled ? 0 : -1;
    b.onfocus = () => { for (const item of items) item.tabIndex = item === b ? 0 : -1; };
    groups[grouped && i >= 2 ? 1 : 0].append(b);
    return b;
  });
  navigate(bar,items,vertical,() => {});
  if (!overflow) return bar;

  // Keep open samples inline so several examples can be compared at once.
  const wrap = el('div','toolbar-disclosure'), trigger = items[2];
  const panel = named(el('div','ui-toolbar__panel ui-menu'),'More tools');
  panel.dataset.variant = 'actions';
  panel.setAttribute('role','group');
  panel.id = 'toolbar-tools-' + ++serial;
  trigger.classList.add('ui-toolbar__overflow','ui-menu__trigger');
  trigger.setAttribute('aria-controls',panel.id);
  const options = [['enter','Expand'],['settings','Settings']].map(([key,label],i) => {
    const option = tool(key,label);
    option.classList.add('ui-menu__item');
    if (i === 0 && state.startsWith('Open · ')) preview(option,state.slice(7));
    option.onclick = () => { show(false); trigger.focus(); };
    panel.append(option);
    return option;
  });
  function show(open) {
    trigger.ariaExpanded = String(open);
    panel.toggleAttribute('data-open',open);
    panel.hidden = !open;
  }
  function open() {
    show(true);
    options.find(item => !item.disabled).focus();
  }
  trigger.onclick = () => panel.hidden ? open() : show(false);
  navigate(panel,options,true,() => {});
  wrap.onkeydown = e => {
    if (e.target === trigger && e.key === 'ArrowDown') { e.preventDefault(); open(); }
    if (e.key === 'Escape' && !panel.hidden) { e.preventDefault(); show(false); trigger.focus(); }
  };
  wrap.onfocusout = e => { if (!wrap.contains(e.relatedTarget)) show(false); };
  show(state.startsWith('Open'));
  wrap.append(bar,panel);
  return wrap;
}

function segments(kind, state) {
  const symbols = kind === 'Icons', compact = kind === 'Compact' || symbols;
  const radio = kind === 'Radio group';
  const labels = symbols ? ['General','Keyboard','Sharing']
    : compact ? ['S','M','L'] : radio ? ['Day','Week','Month','Year'] : ['Day','Week','Month'];
  const box = el('div','ui-group'), row = named(el('div','ui-segmented'),
    symbols ? 'Preferences' : compact ? 'Size' : 'Period');
  row.setAttribute('role',radio ? 'radiogroup' : 'group');
  row.dataset.variant = radio ? 'borderless' : kind.toLowerCase();
  const name = 'period-' + ++serial;
  const selected = state === 'Last selected' ? labels.length - 1 : state === 'Third selected' ? 2
    : ['Second selected','Middle selected'].includes(state) ? 1 : 0;
  const selectedLook = state.split(' · ')[1];
  const target = selectedLook || (radio && state === 'Focus') ? selected : 1;
  const look = selectedLook ? selectedLook[0].toUpperCase() + selectedLook.slice(1) : state;
  labels.forEach((value,i) => {
    const item = el(radio ? 'label' : 'button','ui-segmented__item',symbols ? '' : value);
    const control = radio ? el('input','ui-segmented__input') : item;
    if (radio) {
      control.type = 'radio';
      control.name = name;
      control.value = value;
      control.checked = i === selected;
      item.prepend(control);
    } else {
      item.type = 'button';
      item.ariaPressed = String(i === selected);
      item.onclick = () => {
        for (const button of row.children) button.ariaPressed = String(button === item);
      };
    }
    if (symbols) {
      named(item,value).append(icon(['settings','keys','share'][i]));
      item.title = value;
    }
    if (i === target) preview(control,look);
    if (state === 'All disabled') control.disabled = true;
    row.append(item);
  });
  box.append(row);
  return box;
}

let serial = 0;
function tabs(kind, state) {
  const box = el('div','tab-sample');
  const row = named(el('div','ui-tabs'),'Library');
  row.dataset.variant = kind === 'Chips' ? 'chips' : 'track';
  if (kind === 'Liquid glass') row.dataset.finish = 'glass';
  row.setAttribute('role','tablist');
  box.append(row);
  const panels = [];
  const items = ['Files','Notes','Links'].map((name,i) => {
    const tab = el('button','ui-tabs__tab',name);
    const panel = el('div','ui-tabpanel',['12 files','5 notes','2 links'][i]);
    tab.type = 'button';
    tab.id = 'library-tab-' + ++serial;
    panel.id = tab.id + '-panel';
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls',panel.id);
    panel.setAttribute('role','tabpanel');
    panel.setAttribute('aria-labelledby',tab.id);
    panel.tabIndex = state === 'All disabled' ? -1 : 0;
    if (i === 1) preview(tab,state);
    if (i === 0 && state.startsWith('Selected · ')) preview(tab,state.endsWith('hover') ? 'Hover' : 'Pressed');
    if (state === 'All disabled') tab.disabled = true;
    tab.onclick = () => choose(tab);
    row.append(tab);
    panels.push(panel);
    box.append(panel);
    return tab;
  });
  function choose(active) {
    items.forEach((tab,i) => {
      tab.setAttribute('aria-selected',String(tab === active));
      tab.tabIndex = tab === active && !tab.disabled ? 0 : -1;
      panels[i].hidden = tab !== active;
    });
  }
  choose(items[state === 'Last selected' ? 2 : ['Middle selected','Focus'].includes(state) ? 1 : 0]);
  navigate(row,items,false,choose);
  return box;
}

function check(kind, state) {
  const label = el('label',kind === 'Switch' ? 'ui-switch' : 'ui-check');
  const input = el('input',kind === 'Switch' ? 'ui-switch__input' : 'ui-check__input ui-' + kind.toLowerCase());
  input.type = kind === 'Radio' ? 'radio' : 'checkbox';
  if (kind === 'Switch') input.setAttribute('role','switch');
  input.checked = ['On','Checked','Selected','On · disabled','Checked · disabled','Selected · disabled'].includes(state);
  input.indeterminate = state.startsWith('Mixed');
  preview(input,state.endsWith('disabled') ? 'Disabled' : state);
  if (kind === 'Switch') named(input,'Notifications');
  label.append(input);
  if (kind !== 'Switch') label.append(el('span','',kind === 'Radio' ? 'Option' : 'Include'));
  return label;
}
function radios(selected) {
  const group = named(el('div','ui-radios'),'Layout');
  group.setAttribute('role','radiogroup');
  const name = 'radio-' + ++serial;
  for (const value of ['Grid','List']) {
    const label = check('Radio',selected === value ? 'Selected' : 'Default');
    label.firstChild.name = name;
    label.lastChild.textContent = value;
    group.append(label);
  }
  return group;
}

const inputs = [
  { variant:'Plain', name:'Title', placeholder:'Add a title', value:'Field notes', error:'Enter a title.' },
  { variant:'Prefix', name:'Price in dollars', prefix:'$', placeholder:'0.00', value:'24.00', error:'Enter a price.' },
  { variant:'Suffix', name:'Opacity in percent', suffix:'%', placeholder:'0', value:'75', error:'Enter opacity.' },
  { variant:'Prefix and suffix', name:'Monthly rate in dollars', prefix:'$', suffix:'/ month', placeholder:'0.00', value:'12.00', error:'Enter a rate.' },
  { variant:'Inline label', name:'Title', label:'Title', placeholder:'Add a title', value:'Field notes', error:'Enter a title.' },
  { variant:'Icon as label', name:'Link', icon:'share', placeholder:'Add a link', value:'example.org', error:'Enter a link.', mode:'url' },
  { variant:'Inline label and unit', name:'Width in pixels', label:'Width', suffix:'px', placeholder:'0', value:'320', error:'Enter a width.' },
  { variant:'Icon and unit', name:'Speed in kilometres per hour', icon:'speed', suffix:'km/h', placeholder:'0', value:'80', error:'Enter a speed.' },
  { variant:'Clear action', name:'Title', clear:true, placeholder:'Add a title', value:'Field notes', error:'Enter a title.' }
];

// Keep fixed text out of the value. Labels target the native field so
// tapping either end of a composed input places focus in the editor.
function decorate(wrap,input,spec) {
  wrap.className = 'ui-entry';
  input.id = 'entry-' + ++serial;
  input.inputMode = spec.mode || (spec.prefix || spec.suffix ? 'decimal' : 'text');
  function part(kind,text) {
    const label = el('label',kind,text);
    label.htmlFor = input.id;
    wrap.append(label);
    return label;
  }
  if (spec.prefix) part('ui-entry__prefix',spec.prefix);
  if (spec.label) part('ui-entry__label',spec.label);
  if (spec.icon) {
    const label = part('ui-entry__icon');
    label.title = spec.name;
    label.append(icon(spec.icon));
  }
  if (spec.suffix) part('ui-entry__suffix',spec.suffix);
  if (spec.clear && !input.readOnly) {
    const clear = iconButton('close','Clear title');
    clear.classList.add('ui-entry__clear');
    clear.disabled = input.disabled;
    const update = () => { clear.hidden = !input.value; };
    input.addEventListener('input',update);
    clear.onclick = () => {
      input.value = '';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.focus();
    };
    update();
    wrap.append(clear);
  }
}

function selectField(state, glass = false) {
  const input = named(el('select'), 'View');
  const wrap = wrapSelect(input);
  wrap.classList.add('ui-field');
  if (glass) wrap.classList.add('ui-select--glass');
  if (state === 'Right to left') wrap.dir = 'rtl';
  if (state === 'Wide inset') wrap.style.setProperty('--caret-inset','var(--control-pad)');
  if (state === 'Placeholder') {
    input.required = true;
    const empty = new Option('Choose a view','',true,true);
    empty.disabled = true;
    input.add(empty);
  }
  for (const text of ['Grid','List','Compact list']) input.add(new Option(text,text));
  if (state === 'Selected') input.value = 'Compact list';
  if (state === 'Long value') {
    const text = 'Compact list with file details';
    input.add(new Option(text,text,true,true));
  }
  if (state === 'Grouped options') {
    const group = el('optgroup');
    group.label = 'Layout';
    group.append(...input.options);
    const extra = el('optgroup');
    extra.label = 'By date';
    extra.append(new Option('Timeline','Timeline'),new Option('Calendar','Calendar'));
    input.append(group,extra);
    input.value = 'Timeline';
  }
  if (state === 'Disabled option') {
    input.options[1].disabled = true;
    input.options[1].text = 'List (unavailable)';
  }
  if (state === 'Selected · disabled') {
    input.value = 'Compact list';
    input.disabled = true;
  }
  if (state === 'Open') input.dataset.look = 'open';
  preview(input,state);
  return wrap;
}

function field(kind, state, spec) {
  const multiline = kind === 'Text area';
  const wrap = el('div','ui-field');
  const input = named(multiline ? el('textarea','ui-text-area') : el('input','ui-input'),multiline ? 'Description' : spec.name);
  input.placeholder = multiline ? 'Add a description' : spec.placeholder;
  if (state !== 'Empty' && state !== 'Invalid') input.value = multiline ? 'A collection of field notes.\nLast edited today.' : spec.value;
  input.readOnly = state === 'Read only';
  if (state === 'Invalid') {
    const message = el('span','ui-error',multiline ? 'Enter a description.' : spec.error);
    message.id = 'error-' + ++serial;
    input.required = true;
    input.setAttribute('aria-describedby',message.id);
    input.oninput = () => {
      input.setAttribute('aria-invalid',String(!input.validity.valid));
      message.hidden = input.validity.valid;
    };
    input.oninput();
    wrap.append(message);
  }
  wrap.prepend(preview(input,state));
  if (spec && spec.variant !== 'Plain') decorate(wrap,input,spec);
  return wrap;
}

// Select on entry, as the game does when a clipboard write is unavailable.
// Leave the selection native so both keyboard and touch can adjust it.
function copyField(multiline,state) {
  const input = multiline ? el('textarea','ui-text-area') : el('input','ui-input');
  named(input,multiline ? 'Activity log' : 'Share link');
  input.dataset.variant = 'copy';
  input.readOnly = true;
  input.value = multiline ? '09:30  Created folder\n09:32  Added 3 notes\n09:33  Shared link' : 'https://example.org/notes';
  input.onfocus = () => input.select();
  return preview(input,state);
}

const steppers = [
  { title:'Value', label:'Copies', variant:'value', min:1, start:3, max:10, format:n => n + (n === 1 ? ' copy' : ' copies') },
  { title:'Angle', label:'Angle', variant:'pair', unit:'1°', step:'one degree', start:15, max:80, format:n => n + '°' },
  { title:'Time', label:'Time', variant:'pair', unit:'¼ s', step:'a quarter second', start:8, max:16, format:n => (n / 4).toFixed(2) + ' s' },
  { title:'Percentage', label:'Level', variant:'power', unit:'10%', start:5, max:10, format:n => n * 10 + '%' }
];

function stepper({ label, variant, unit, step = unit, min = 0, start, max, format }, state, inline = false) {
  const row = named(el('div','ui-stepper'),label);
  row.setAttribute('role','group');
  row.dataset.variant = variant;
  if (variant === 'power') row.classList.add('level-example');
  if (inline) row.dataset.layout = 'inline';
  const less = unit ? named(button('−' + unit),'Decrease by ' + step) : iconButton('minus','Decrease');
  const more = unit ? named(button('+' + unit),'Increase by ' + step) : iconButton('plus','Increase');
  if (variant === 'value') less.dataset.size = more.dataset.size = 'compact';
  const reading = named(el('output'),label);
  let count = state === 'Minimum' ? min : state === 'Maximum' ? max : start;
  function limit(control, atEnd) {
    // Copies retains keyboard focus at a limit, like Match length.
    if (variant === 'value' && state !== 'Disabled') control.ariaDisabled = String(atEnd);
    control.disabled = state === 'Disabled' || (variant !== 'value' && atEnd);
  }
  function update(delta) {
    if (count + delta < min || count + delta > max) return;
    count += delta;
    reading.value = format(count);
    limit(less,count === min);
    limit(more,count === max);
  }
  less.onclick = () => update(-1);
  more.onclick = () => update(1);
  preview(more,state);
  update(0);
  if (variant === 'pair') {
    const sample = el('div','step-example');
    row.append(less,more);
    sample.append(reading,row);
    return sample;
  }
  row.append(less,reading,more);
  return row;
}

export function controls(add) {
  for (const kind of ['Primary','Secondary','Quiet','With icon','Icon','Toggle','Underlined','Outline','Return','Overlay','Inverted']) {
    const latch = ['Icon','Toggle','Overlay'].includes(kind);
    const states = examples([...looks,...(latch ? selectedStates : ['Saved'])],s => action(kind,s));
    if (kind === 'Underlined') states[states.length - 1] = ['Expanded', disclosure('Expanded',true)];
    add('Button',kind,states,120);
  }
  add('Button','Disclosure',examples([...looks,'Expanded','Expanded · Hover','Expanded · Focus','Expanded · Pressed','Expanded · Disabled'],disclosure),120);
  for (const kind of ['Inline','Action','Block']) add('Link',kind,examples(looks,s => link(s,kind)),112);
  const menuRows = ['Open','Hover','Focus','Pressed','Item disabled'];
  add('Menu','Trigger',examples(['Closed',...looks.slice(1)],s => menu('Trigger',s)),130);
  for (const kind of ['Single choice','Multiple choice','Actions']) {
    const states = kind === 'Actions' ? ['Closed','Disabled',...menuRows] : [...menuRows,...selectedStates];
    add('Menu',kind,examples(states,s => menu(kind,s)),182);
  }
  for (const kind of ['Horizontal','Grouped','Compact','Vertical','More']) {
    const states = kind === 'More' ? [...looks,'Open','Open · Hover','Open · Focus','Open · Pressed','Open · Disabled']
      : [...looks,...selectedStates,'All disabled'];
    add('Toolbar',kind,examples(states,state => toolbar(kind,state)),
      kind === 'Vertical' ? 116 : kind === 'Compact' ? 188 : kind === 'More' ? 176 : 218);
  }
  for (const kind of ['Standard','Borderless','Compact','Icons','Radio group']) {
    const radio = kind === 'Radio group';
    const choices = radio ? ['Second selected','Third selected','Last selected'] : ['Middle selected','Last selected'];
    const states = [...looks,...choices,'Selected · hover',...(radio ? [] : ['Selected · focus']),
      'Selected · pressed','Selected · disabled','All disabled'];
    add('Segmented control',kind,examples(states,s => segments(kind,s)),
      kind === 'Compact' || kind === 'Icons' ? 144 : radio ? 248 : 230);
  }
  for (const kind of ['Chips','Track','Liquid glass']) {
    add('Tabs',kind,examples([...looks,'Middle selected','Last selected','Selected · hover','Selected · pressed','All disabled'],
      state => tabs(kind,state)),248);
  }
  add('Checkbox','',examples(['Unchecked','Checked','Mixed','Hover','Focus','Pressed','Disabled','Checked · disabled','Mixed · disabled'],s => check('Checkbox',s)),130);
  add('Radio','Individual',examples(['Unselected','Selected','Hover','Focus','Pressed','Disabled','Selected · disabled'],s => check('Radio',s)),118);
  add('Radio','Group',examples(['Grid','List'],radios),180);
  add('Switch','',examples(['Off','On','Hover','Focus','Pressed','Disabled','On · disabled'],s => check('Switch',s)),100);
  const states = ['Empty','Filled','Hover','Focus','Read only','Invalid','Disabled'];
  for (const state of ['Filled',...states.filter(s => s !== 'Filled')]) {
    add('Input',state,inputs.map(spec => [spec.variant,field('Input',state,spec)]),204);
  }
  const copyStates = ['Read only','Hover','Focus','Disabled'];
  add('Input','Copy',examples(copyStates,s => copyField(false,s)),204);
  add('Text area','Editor',examples(states,s => field('Text area',s)),244);
  add('Text area','Copy',examples(copyStates,s => copyField(true,s)),244);
  const triggers = ['Default','Hover','Focus','Pressed','Open','Disabled'];
  add('Select','Standard',examples(triggers,selectField),134);
  add('Select','Values and options',examples(['Placeholder','Selected','Long value','Right to left',
    'Grouped options','Disabled option','Selected · disabled','Wide inset'],selectField),188);
  add('Select','Liquid glass',examples(triggers,state => selectField(state,true)),134);
  const steps = [...looks,'Minimum','Maximum'];
  for (const spec of steppers) {
    add('Stepper',spec.title,examples(steps,s => stepper(spec,s)),spec.variant === 'value' ? 208 : 164);
    if (spec.variant === 'power') add('Stepper','Inline percentage',examples(steps,s => stepper(spec,s,true)),208);
  }
}
