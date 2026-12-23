import { el, icon, button, stableLabel } from './standalone-kit.js';

function row(...items) {
  const group = el('div','ss-row');
  group.append(...items);
  return group;
}

function heading(text) {
  return el('strong','ss-title',text);
}

function hint(text,variant) {
  const label = el('span','ui-callout',text);
  label.dataset.variant = variant;
  return label;
}

function callout(step) {
  const box = el('div','ui-callout');
  box.dataset.variant = 'steps';
  const title = heading(''), count = el('span'), message = el('p'), next = button('Next','inverted');
  const label = stableLabel('Next','Start over');
  next.replaceChildren(label);
  const header = row(title,count);
  header.classList.add('ui-callout__header');
  message.setAttribute('aria-live','polite');
  box.append(header,message,next);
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
    label.firstElementChild.textContent = action;
  }
  next.onclick = () => { step = (step + 1) % steps.length; show(); };
  show();
  return box;
}

function card(kind) {
  const box = el('div','ui-card');
  box.dataset.variant = 'stack';
  const body = el('p');
  body.setAttribute('aria-live','polite');
  if (kind === 'choice') {
    const actions = row();
    actions.classList.add('ui-card__actions');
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
    if (summary) box.append(el('span','ui-card__caption','Import'));
    box.append(heading(summary ? 'Complete' : 'Field notes'),body,action);
  }
  return box;
}

// A non-modal preview shows the open state on the sheet. Reopening it uses
// the native modal, including focus containment and Escape.
function dialog(open) {
  const frame = el('div','ss-dialog-wrap');
  const trigger = button('Open dialog'), modal = el('dialog','ui-dialog');
  modal.dataset.variant = 'confirmation';
  modal.setAttribute('aria-label','Save changes?');
  trigger.setAttribute('aria-haspopup','dialog');
  const cancel = button('Cancel'), save = button('Save','primary');
  const result = el('span','ui-status-message');
  result.dataset.variant = 'success';
  result.setAttribute('role','status');
  const actions = row(cancel,save);
  actions.classList.add('ui-dialog__actions');
  modal.append(heading('Save changes?'),el('p','','Keep your edits to Field notes.'),actions);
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
  const dots = el('span','ui-indicator');
  dots.dataset.variant = 'progress';
  dots.setAttribute('role','progressbar');
  dots.setAttribute('aria-label','Progress');
  dots.setAttribute('aria-valuenow',count);
  dots.setAttribute('aria-valuemax',5);
  for (let i=0; i<5; i++) {
    const dot = el('i');
    dot.toggleAttribute('data-filled',i<count);
    dots.append(dot);
  }
  return dots;
}

function key(text,variant,held=false) {
  const cap = el('kbd','ui-keycap',text);
  if (variant) cap.dataset.variant = variant;
  cap.toggleAttribute('data-held',held);
  return cap;
}

function shortcuts(touch,recessed=false) {
  const list = el('dl','ui-list list-example');
  if (recessed) list.dataset.variant = 'recessed';
  for (const [name,keyboard,gesture] of [['Open','Enter','Tap'],['Preview','Space','Hold'],['Close','Esc','Swipe down']]) {
    const term = el('dt');
    term.append(touch ? gesture : key(keyboard));
    list.append(term,el('dd','',name));
  }
  return list;
}

function panel(open, flat = false) {
  const box = el('details','ui-panel');
  box.dataset.variant = 'disclosure';
  box.toggleAttribute('data-flat',flat);
  box.open = open;
  const toggle = el('summary');
  toggle.append(heading('Shortcuts'),icon('caret'));
  box.append(toggle,shortcuts(false));
  return box;
}

function presence(online) {
  const item = el('span','ui-indicator',online ? 'Online' : 'Away');
  item.dataset.variant = 'presence';
  item.toggleAttribute('data-active',online);
  return item;
}

function score(left,right,live=false) {
  const board = el('div','ui-scoreboard');
  board.dataset.variant = live ? 'live' : 'result';
  if (live) {
    const player = (name,turn) => {
      const item = el('div','pl ui-indicator');
      item.dataset.variant = 'turn';
      item.classList.toggle('turn',turn);
      item.append(el('span','nm',name));
      return item;
    };
    const middle = el('div','mid');
    middle.append(el('b','pts',left),el('span','gm','–'),el('b','pts',right));
    board.append(player('North',true),middle,player('South',false));
  } else {
    const side = (name,n,won) => {
      const item = el('div','s');
      item.classList.toggle('w',won);
      item.append(el('b','',n),el('span','',name));
      return item;
    };
    if (right === undefined) {
      board.classList.add('one');
      board.append(side('Total',left,false));
    } else {
      board.append(side('North',left,left>right),el('i','','–'),side('South',right,right>left));
    }
  }
  return board;
}

function statusMessage(variant,text) {
  const message = el('span','ui-status-message',text);
  message.dataset.variant = variant;
  message.setAttribute('role','status');
  return message;
}

function retry() {
  const message = statusMessage('error','Couldn’t save');
  const again = button('');
  again.append(stableLabel('Retry','Reset'));
  again.onclick = () => {
    const failed = message.dataset.variant !== 'error';
    message.dataset.variant = failed ? 'error' : 'success';
    message.textContent = failed ? 'Couldn’t save' : 'Changes saved';
    again.replaceChildren(stableLabel(failed ? 'Retry' : 'Reset','Reset'));
  };
  const group = el('div','ui-status-message__retry');
  group.append(message,again);
  return group;
}

function table(mode) {
  const table = el('table','ui-table table-example');
  table.dataset.variant = 'sortable';
  table.setAttribute('aria-label','Folder contents');
  const head = table.createTHead().insertRow(), body = table.createTBody();
  const folders = [['Archive',3,2],['Field notes',8,4],['Ideas',16,1]];
  const sort = el('button','ui-table__sort','Folder');
  if (['hover','focus','active'].includes(mode)) sort.dataset.look = mode;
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

function metrics() {
  const frame = el('div','metrics-example');
  const table = el('table','ui-table');
  table.dataset.variant = 'metrics';
  table.createCaption().textContent = 'Folder activity';
  const header = table.createTHead().insertRow();
  for (const name of ['Folder','Notes','Files','Edits','Views','Rank']) {
    const th = el('th','',name);
    th.scope = 'col';
    header.append(th);
  }
  const body = table.createTBody(), row = body.insertRow();
  const name = el('th','','Library');
  name.scope = 'row';
  name.append(el('b','','Field notes'));
  row.append(name);
  for (const value of [8,4,15,23]) row.insertCell().textContent = value;
  row.append(el('td','rt','1'));
  const note = body.insertRow();
  note.className = 'note';
  const cell = note.insertCell();
  cell.colSpan = 6;
  cell.textContent = 'Includes shared files.';
  frame.append(table);
  return frame;
}

function stats() {
  const group = el('div','ui-table table-example');
  group.dataset.variant = 'stats';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Folder totals');
  group.append(el('span'),el('span','h','Notes'),el('span','h','Files'));
  for (const [name,notes,files] of [['Archive',3,2],['Field notes',8,4],['Ideas',16,1]]) {
    group.append(el('span','',name),el('span','n',notes),el('span','n',files));
  }
  return group;
}

function tile(state) {
  const tile = el('button','ui-tile');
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
  add('Callout','Hints',[['Hint',hint('Tap to open','hint')],['Warning',hint('Read only','warning')]],150);
  add('Card','',[['Default',card('default')],['Choice',card('choice')],['Summary',card('summary')]],260);
  add('Dialog','Confirmation',[['Closed',dialog(false)],['Open',dialog(true)]],260);
  add('Indicator','Presence',[['Idle',presence(false)],['Active',presence(true)]],125);
  add('Indicator','Progress',[['Empty',steps(0)],['In progress',steps(3)],['Complete',steps(5)]],125);
  add('Keycap','',[['Single',key('Esc')],['Combination',row(key('Shift'),key('Enter'))],
    ['Inverse',key('Space','inverse')],['Held',key('Space','inverse',true)],
    ['Lesson',key('Space','lesson')],['Lesson · held',key('Space','lesson',true)]],115);
  add('List','Shortcuts',[['Keyboard',shortcuts(false)],['Touch',shortcuts(true)]],240);
  add('List','Recessed',[['Keyboard',shortcuts(false,true)],['Touch',shortcuts(true,true)]],240);
  add('Panel','Disclosure',[['Expanded',panel(true)],['Collapsed',panel(false)],
    ['Flat expanded',panel(true,true)],['Flat collapsed',panel(false,true)]],260);
  add('Scoreboard','',[['Live',score(3,2,true)],['Tie',score(3,3)],['Final',score(3,5)],['Single',score(12)]],260);
  add('Status message','',[['Pending',statusMessage('pending','Saving…')],['Success',statusMessage('success','Changes saved')],['Error',retry()]],212);
  add('Table','Sortable',[['Ascending · Current row',table('current')],['Descending',table('descending')],
    ['Hover',table('hover')],['Focus',table('focus')],['Pressed',table('active')],['Empty',table('empty')]],280);
  add('Table','Metrics',[['With note',metrics()]],400);
  add('Table','Stats',[['Two columns',stats()]],280);
  add('Tile','',[['Default',tile('default')],['Hover',tile('hover')],['Focus',tile('focus')],
    ['Pressed',tile('active')],['Selected',tile('selected')],['Disabled',tile('disabled')]],132);
}
