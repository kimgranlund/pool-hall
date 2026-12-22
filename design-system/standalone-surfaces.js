import { el, icon, button, stableLabel } from './standalone-kit.js';

function row(...items) {
  const group = el('div','ss-row');
  group.append(...items);
  return group;
}

function heading(text) {
  return el('strong','ss-title',text);
}

function callout(step) {
  const box = el('div','ss-callout');
  const title = heading(''), count = el('span'), message = el('p'), next = button('Next','inverted');
  next.dataset.size = 'short';
  message.setAttribute('aria-live','polite');
  box.append(row(title,count),message,next);
  const steps = [
    ['Folders','A folder keeps related notes together.','Next'],
    ['Titles','Use a short title for each note.','Finish'],
    ['All set','You can revisit these tips anytime.','Start over']
  ];
  function show() {
    const [name,text,action] = steps[step];
    title.textContent = name;
    if (step === 2) title.prepend(icon('pass'));
    count.textContent = step === 2 ? 'Done' : (step + 1) + ' of 2';
    message.textContent = text;
    next.textContent = action;
  }
  next.onclick = () => { step = (step + 1) % steps.length; show(); };
  show();
  return box;
}

function card(kind) {
  const box = el('div','ss-card');
  const body = el('p');
  body.setAttribute('aria-live','polite');
  if (kind === 'choice') {
    const actions = row();
    body.textContent = 'Choose a layout';
    for (const name of ['Grid','List']) {
      const choice = button(name);
      choice.ariaPressed = 'false';
      choice.onclick = () => {
        for (const option of actions.children) option.ariaPressed = String(option === choice);
        body.textContent = name + ' selected';
      };
      actions.append(choice);
    }
    box.append(heading('View options'),body,actions);
  } else {
    const summary = kind === 'summary';
    const action = button(summary ? 'Details' : 'Pin folder','primary');
    action.ariaPressed = 'false';
    function paint() {
      const active = action.ariaPressed === 'true';
      body.textContent = summary
        ? active ? '8 notes and 4 photos' : '12 items added'
        : active ? 'Pinned to the sidebar' : '12 items · Updated today';
      action.textContent = summary ? active ? 'Hide details' : 'Details' : active ? 'Unpin folder' : 'Pin folder';
    }
    action.onclick = () => { action.ariaPressed = String(action.ariaPressed !== 'true'); paint(); };
    paint();
    if (summary) box.append(el('span','ss-caption','Import'));
    box.append(heading(summary ? 'Complete' : 'Field notes'),body,action);
  }
  return box;
}

// A non-modal preview shows the open state on the sheet. Reopening it uses
// the native modal, including focus containment and Escape.
function dialog(open) {
  const frame = el('div','ss-dialog-wrap');
  const trigger = button('Open dialog'), modal = el('dialog','ss-dialog');
  modal.setAttribute('aria-label','Save changes?');
  trigger.setAttribute('aria-haspopup','dialog');
  const cancel = button('Cancel'), save = button('Save','primary');
  const result = el('span','ss-result');
  result.setAttribute('role','status');
  modal.append(heading('Save changes?'),el('p','','Keep your edits to Field notes.'),row(cancel,save));
  trigger.onclick = () => {
    result.textContent = '';
    modal.returnValue = '';
    modal.showModal();
  };
  cancel.onclick = () => modal.close();
  save.onclick = () => modal.close('save');
  modal.onclose = () => {
    trigger.hidden = false;
    result.textContent = modal.returnValue === 'save' ? 'Saved' : 'Cancelled';
    trigger.focus({preventScroll:true});
  };
  trigger.hidden = modal.open = open;
  frame.append(trigger,result,modal);
  return frame;
}

function steps(count) {
  const dots = el('span','ss-steps');
  dots.setAttribute('role','progressbar');
  dots.setAttribute('aria-label','Progress');
  dots.setAttribute('aria-valuenow',count);
  dots.setAttribute('aria-valuemax',5);
  for (let i=0; i<5; i++) dots.append(el('i',i<count ? 'ss-filled' : ''));
  return dots;
}

function key(text,cls='') {
  return el('kbd','ss-key ' + cls,text);
}

function shortcuts(touch) {
  const list = el('dl','ss-list');
  for (const [name,keyboard,gesture] of [['Open','Enter','Tap'],['Preview','Space','Hold'],['Close','Esc','Swipe down']]) {
    const term = el('dt');
    term.append(touch ? gesture : key(keyboard));
    list.append(term,el('dd','',name));
  }
  return list;
}

function panel(open) {
  const box = el('details','ss-panel');
  box.open = open;
  const toggle = el('summary');
  toggle.append(heading('Shortcuts'),icon('caret'));
  box.append(toggle,shortcuts(false));
  return box;
}

function score(left,right,live=false) {
  const board = el('div',live ? 'ss-score ss-inline' : 'ss-score');
  const side = (name,n,active) => {
    const item = el('div',active ? 'ss-lead' : '');
    item.append(el('span','',name),el('b','',n));
    return item;
  };
  if (right === undefined) board.append(side('Total',left,false));
  else board.append(side('North',left,live || left>right),el('span','','–'),side('South',right,!live && right>left));
  return board;
}

function retry() {
  const message = el('span','ss-error','Couldn’t save');
  message.setAttribute('role','status');
  const again = button('');
  again.append(stableLabel('Retry','Reset'));
  again.onclick = () => {
    message.classList.toggle('ss-error');
    const failed = message.classList.contains('ss-error');
    message.textContent = failed ? 'Couldn’t save' : 'Changes saved';
    again.replaceChildren(stableLabel(failed ? 'Retry' : 'Reset','Reset'));
  };
  const group = row(message,again);
  group.classList.add('ss-retry');
  return group;
}

function table(mode) {
  const table = el('table','ss-table');
  table.setAttribute('aria-label','Folder contents');
  const head = table.createTHead().insertRow(), body = table.createTBody();
  const folders = [['Archive',3,2],['Field notes',8,4],['Ideas',16,1]];
  const sort = el('button','ss-sort','Folder');
  sort.type = 'button';
  const arrow = el('span');
  arrow.setAttribute('aria-hidden','true');
  sort.append(arrow);
  const name = el('th');
  name.scope = 'col';
  name.append(sort);
  head.append(name);
  for (const label of ['Notes','Photos']) {
    const th = el('th','',label);
    th.scope = 'col';
    head.append(th);
  }
  function render(desc) {
    name.setAttribute('aria-sort',desc ? 'descending' : 'ascending');
    arrow.textContent = desc ? '↓' : '↑';
    body.replaceChildren();
    if (mode === 'empty') {
      sort.disabled = true;
      const cell = body.insertRow().insertCell();
      cell.colSpan = 3;
      cell.textContent = 'No folders yet';
      return;
    }
    for (const [folder,notes,photos] of desc ? [...folders].reverse() : folders) {
      const tr = body.insertRow();
      const title = el('th','',folder);
      title.scope = 'row';
      tr.append(title);
      for (const count of [notes,photos]) tr.insertCell().textContent = count;
      if (mode === 'current' && folder === 'Field notes') tr.setAttribute('aria-current','true');
    }
  }
  sort.onclick = () => render(name.getAttribute('aria-sort') !== 'descending');
  render(mode === 'descending');
  return table;
}

function tile(state) {
  const tile = el('button','ss-tile');
  tile.type = 'button';
  tile.ariaPressed = String(state === 'selected');
  tile.disabled = state === 'disabled';
  tile.append(icon('keys'),el('b','','Shortcuts'),el('small','','Key bindings'));
  if (['hover','focus','active'].includes(state)) tile.dataset.look = state;
  tile.onclick = () => {
    tile.ariaPressed = String(tile.ariaPressed !== 'true');
  };
  return tile;
}

export function surfaces(add) {
  add('Callout','Steps',[['Start',callout(0)],['In progress',callout(1)],['Complete',callout(2)]],260);
  add('Callout','Hints',[['Hint',el('span','ss-pill','Tap to open')],['Warning',el('span','ss-pill ss-warn','Read only')]],150);
  add('Card','',[['Default',card('default')],['Choice',card('choice')],['Summary',card('summary')]],260);
  add('Dialog','Confirmation',[['Closed',dialog(false)],['Open',dialog(true)]],260);
  add('Indicator','Presence',[['Idle',el('span','ss-presence','Away')],['Active',el('span','ss-presence ss-online','Online')]],125);
  add('Indicator','Progress',[['Empty',steps(0)],['In progress',steps(3)],['Complete',steps(5)]],125);
  add('Keycap','',[['Single',key('Esc')],['Combination',row(key('Shift'),key('Enter'))],
    ['Inverse',key('Space','ss-inverse')],['Held',key('Space','ss-held')]],115);
  add('List','Shortcuts',[['Keyboard',shortcuts(false)],['Touch',shortcuts(true)]],240);
  add('Panel','Disclosure',[['Expanded',panel(true)],['Collapsed',panel(false)]],260);
  add('Scoreboard','',[['Live',score(3,2,true)],['Tie',score(3,3)],['Final',score(3,5)],['Single',score(12)]],208);
  add('Status message','',[['Pending',el('span','ss-pill','Saving…')],['Success',el('span','ss-result','Changes saved')],['Error',retry()]],212);
  add('Table','Sortable',[['Ascending · Current row',table('current')],['Descending',table('descending')],['Empty',table('empty')]],280);
  add('Tile','',[['Default',tile('default')],['Hover',tile('hover')],['Focus',tile('focus')],
    ['Pressed',tile('active')],['Selected',tile('selected')],['Disabled',tile('disabled')]],132);
}
