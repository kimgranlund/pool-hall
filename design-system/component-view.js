import { gameFrame, prepareSample } from './moments.js';
import { POCKET_TARGET_PX } from '../src/input/controls.js';
import { absent } from './component-library.js';

const create = (tag, text = '', cls = '') => {
  const el = document.createElement(tag);
  el.className = cls;
  el.textContent = text;
  return el;
};
const px = n => Math.round(n * 10) / 10;
const size = rect => px(rect.width) + ' × ' + px(rect.height);
const values = str => str.replaceAll('px', '').replaceAll('normal', '0');

// Compute the used radius, including CSS's common scale factor when the
// requested radii on a side would overlap. Keep elliptical axes separate.
function radius(style, {width, height}) {
  const corners = ['TopLeft','TopRight','BottomRight','BottomLeft'].map(key => {
    const [x,y=x] = style['border' + key + 'Radius'].split(' ');
    const length = (s, side) => parseFloat(s) * (s.endsWith('%') ? side / 100 : 1);
    return [length(x, width),length(y,height)];
  });
  const factor = Math.min(1, ...corners.map((corner, i) => {
    const axis = i % 2;
    return (axis ? height : width) / (corner[axis] + corners[(i+1)%4][axis]);
  }));
  const used = corners.map(c => c.map(n => px(n * factor)));
  const labels = used.map(([x,y]) => x === y ? x : x + '×' + y);
  return {label:new Set(labels).size === 1 ? labels[0] : labels.join(' / '),
    css:used.map(c => c[0]+'px').join(' ') + ' / ' + used.map(c => c[1]+'px').join(' ')};
}

function measurement(cell, target, el) {
  const win = el.ownerDocument.defaultView;
  const css = win.getComputedStyle(el), box = el.getBoundingClientRect();
  const r = radius(css, box);
  const host = cell.querySelector('.component-preview');
  host.style.setProperty('--arc', r.css);
  for (const side of ['Top','Bottom','Left','Right']) {
    const inset = parseFloat(css['padding'+side]) + parseFloat(css['border'+side+'Width']);
    host.style.setProperty('--edge-'+side.toLowerCase(), inset + 'px');
  }
  const metrics = cell.querySelector('dl');
  metrics.replaceChildren();
  cell.querySelector('.dimensions').textContent = size(box);
  const field = (key, value) => {
    const pair = create('div');
    pair.append(create('dt', key), create('dd', value));
    metrics.append(pair);
  };
  if (el.matches('.ui-switch')) {
    const input = el.querySelector('.ui-switch__input'), track = input.getBoundingClientRect();
    field('Target',size(box));
    field('Track',size(track));
    field('Track radius',radius(win.getComputedStyle(input),track).label);
    field('Top inset',px(track.top - box.top));
    return;
  }
  field('Box',size(box));
  field('Radius',r.label);
  field('Padding',values(css.padding));
  field('Gap',values(css.gap));
  if (el.matches('#settings')) {
    // The scrollable body and fixed header own the insets, not the dialog.
    const header = win.getComputedStyle(el.querySelector('.sethead'));
    const body = win.getComputedStyle(el.querySelector('.setbody'));
    field('Content inset',values([header.paddingTop,body.paddingRight,body.paddingBottom,body.paddingLeft].join(' ')));
  }
  const control = el.matches('.obstepper') ? el.querySelector('button') : el.ownerDocument.querySelector(target);
  if (control && control !== el && el.contains(control) && control.offsetWidth) {
    const face = control.matches('.ui-segmented__input') ? control.parentElement : control;
    const rect = face.getBoundingClientRect();
    field('Inside',size(rect));
    if (el.matches('.settabs,.rates,.obstepper')) {
      const button = win.getComputedStyle(control);
      const hit = win.getComputedStyle(control,'::before');
      const delta = side => parseFloat(hit[side.toLowerCase()]) + parseFloat(button['border'+side+'Width']);
      field('Target',size({width:rect.width-delta('Left')-delta('Right'), height:rect.height-delta('Top')-delta('Bottom')}));
    }
  }
  if (el.matches('.obseg')) field('Target',size(el.querySelector('input:checked').getBoundingClientRect()));
  if (el.matches('#status,#scoreline') && el.closest('[data-bleed]')) {
    const score = el.ownerDocument.querySelector('#scoreline');
    const status = el.ownerDocument.querySelector('#status');
    if (status.offsetHeight && status.textContent && score.offsetHeight && score.closest('[data-controls=shown]'))
      field('Clearance',px(status.getBoundingClientRect().top - score.getBoundingClientRect().bottom));
  }
  if (el.matches('.pmark')) field('Min target',POCKET_TARGET_PX);
  if (el.matches('select, #sharelink, #settings button, #choice button, #endshow, #choiceshow, #push')) {
    field('Text inset',parseFloat(css.paddingLeft)+parseFloat(css.borderLeftWidth));
  }
  if (el.matches('#retrylog,#dismissshare,.replay-steps,#quick')) {
    const above = el.previousElementSibling;
    if (above?.offsetHeight) field('Space above',px(box.top - above.getBoundingClientRect().bottom));
  }
  // Several changes concern the space between siblings, which does not
  // appear in the control's own padding or the container's CSS gap.
  const separation = (label, before, after) => {
    if (before?.offsetHeight && after?.offsetHeight)
      field(label,px(after.getBoundingClientRect().top - before.getBoundingClientRect().bottom));
  };
  if (el.matches('#obcall')) separation('Instruction gap',el.querySelector('.obhead'),el.querySelector('.obline'));
  if (el.matches('#sharenote')) separation('Space below',el,el.nextElementSibling);
  if (el.matches('#replay')) {
    const steps = el.querySelector('.replay-steps');
    separation('Above steps',steps.previousElementSibling,steps);
    separation('Below steps',steps,steps.nextElementSibling);
  }
  if (el.matches('.endx')) field('Top / right',values(css.top+' / '+css.right));
  if (el.matches('.obpanel')) {
    const offset = q => px(el.querySelector(q).getBoundingClientRect().left - box.left);
    field('Tiles / footer',offset('.shelf')+' / '+offset('.obfoot button'));
  }
  const align = [css.alignItems,css.justifyContent].filter(s => !['normal','auto'].includes(s));
  if (align.length) field('Align',align.join(' / '));
}

// Keep the actual game in the frame. Move the viewport behind a window onto
// the component, never the control itself or any of its ancestors.
function crop(stage, frame, rect, game) {
  const {x,y,width,height} = game ?
    {x:0,y:0,width:frame.contentWindow.innerWidth,height:frame.contentWindow.innerHeight} : rect;
  stage.style.width = width + 'px';
  stage.style.height = height + 'px';
  frame.style.left = -x + 'px';
  frame.style.top = -y + 'px';
  // One CSS pixel in the game is one CSS pixel in the gallery. A wide
  // specimen scrolls locally and keeps its original breakpoints.
  const host = stage.parentNode;
  host.style.setProperty('--sample-height',height + 'px');
  host.dataset.width = width;
  host.dataset.height = height;
}

function visibleBox(el) {
  const rect = el.getBoundingClientRect();
  if (el.matches('.ui-toolbar')) {
    // Include the raised fine-aim pair and the top-layer More panel at 1:1.
    const parts = el.querySelectorAll(':scope > .ui-toolbar__pair,.ui-toolbar__panel:popover-open');
    const boxes = [rect,...[...parts].flatMap(part => [...part.getClientRects()])];
    const x = Math.min(...boxes.map(r => r.left)), y = Math.min(...boxes.map(r => r.top));
    return {x,y,width:Math.max(...boxes.map(r => r.right))-x,height:Math.max(...boxes.map(r => r.bottom))-y};
  }
  if (el.matches('#table')) {
    const win = el.ownerDocument.defaultView;
    const x = Math.max(0,rect.left), y = Math.max(0,rect.top);
    return {x,y,width:Math.min(win.innerWidth,rect.right)-x,height:Math.min(win.innerHeight,rect.bottom)-y};
  }
  const panel = el.closest('.setbody,.obscroll');
  if (!panel || rect.height <= panel.clientHeight) return rect;
  // Long lists retain their full measurements. Show the part the player
  // can scroll through in the real panel, excluding its header and footer.
  const bounds = panel.getBoundingClientRect();
  return {x:rect.x, y:bounds.y, width:rect.width, height:bounds.height};
}

// Scroll only within the game. scrollIntoView would also move the sheet.
function reveal(el) {
  const scroller = el.closest('.obscroll,.setbody,#choicecard,#endcard,.right,#moremenu');
  if (!scroller || el === scroller) return;
  const bounds = scroller.getBoundingClientRect(), rect = el.getBoundingClientRect();
  scroller.scrollTop += rect.top - bounds.top - Math.max(0,(scroller.clientHeight-rect.height)/2);
}
const live = new WeakMap();
function release(host) {
  const view = live.get(host);
  if (!view) return;
  view.abort.abort();
  view.resize?.disconnect();
  live.delete(host);
  host.replaceChildren();
  delete host.dataset.live;
  host.closest('.sample').querySelector('.context').disabled = true;
}

async function start(host) {
  if (live.has(host)) return;
  const {row,phone,compact,example} = sources.get(host);
  const {label,selector,target} = row;
  const {frame} = gameFrame({...example,specimen:true},phone);
  if (compact) {
    frame.style.width = '320px';
    frame.style.height = '640px';
  }
  frame.title += ' · ' + label;
  const cell = host.closest('.sample'), context = cell.querySelector('.context');
  const stage = create('div','','component-window');
  const view = {abort:new AbortController()};
  const {signal} = view.abort;
  live.set(host,view);
  frame.inert = true;
  context.disabled = true;
  context.textContent = 'Game view';
  host.textContent = 'Loading…';
  host.append(stage);
  let timer;
  try {
    await new Promise((resolve,reject) => {
      timer = setTimeout(()=>reject(new Error('Game load timed out')),15000);
      frame.addEventListener('table-ready',resolve,{once:true});
      signal.addEventListener('abort',resolve,{once:true});
      stage.append(frame);
    });
    if (signal.aborted) return;
    const doc = frame.contentDocument;
    await prepareSample(frame,phone,example);
    if (signal.aborted) return;
    if (phone && label === 'Referee' && !doc.querySelector('[data-controls=shown]')) {
      doc.querySelector('#ctrlbtn').click();
    }
    const pick = () => doc.querySelector(selector);
    const initial = pick();
    if (!initial) throw new Error('Missing ' + selector);
    initial.getBoundingClientRect();
    await doc.fonts.ready;
    // Finish the entrance before cropping. Later interactions animate normally.
    if (signal.aborted) return;
    for (const a of doc.getAnimations()) if (a.effect.getComputedTiming().endTime < Infinity) a.finish();
    reveal(initial);
    if (label === 'How it works') {
      initial.href = '../#writeup';
      initial.target = '_blank';
      initial.rel = 'noopener';
    }
    let game = false, pending = false, interacted = false;
    function refresh() {
      pending = false;
      if (signal.aborted) return;
      const el = pick(), dialog = doc.querySelector('dialog:modal');
      const visible = el?.checkVisibility({visibilityProperty:true}) && el.offsetWidth &&
        (!dialog || dialog.contains(el));
      // When the action closes the control, follow the game. Restore the
      // crop if a transient control reappears or the dialog opens again.
      const whole = game || !visible;
      context.disabled = !visible;
      context.textContent = whole ? 'Component' : 'Game view';
      stage.classList.toggle('whole',whole);
      if (visible) measurement(cell,target,el);
      else { cell.querySelector('dl').replaceChildren(); cell.querySelector('.dimensions').textContent = ''; }
      crop(stage,frame,visible && visibleBox(el),whole);
    }
    function schedule() {
      if (!pending && !signal.aborted) {
        pending = true;
        requestAnimationFrame(refresh);
      }
    }
    context.addEventListener('click',()=>{
      game = !game;
      if (!game) reveal(pick());
      refresh();
    },{signal});
    for (const event of ['pointerdown','keydown']) {
      doc.addEventListener(event,()=>{interacted = true;},{signal,capture:true});
    }
    // Enter the cropped control directly by keyboard. Once focus moves on
    // to a neighbour, show the full game so the next focus ring is visible.
    cell.querySelector('.reset').addEventListener('keydown',e=>{
      if (game || e.key !== 'Tab' || e.shiftKey) return;
      const control = doc.querySelector(target);
      if (!control) return;
      interacted = true;
      control.focus({preventScroll:true});
      if (doc.activeElement === control) e.preventDefault();
    },{signal});
    doc.addEventListener('focusin',e=>{
      // WebKit focuses the enclosing dialog when a button is clicked.
      const el = pick();
      if (interacted && el && !el.contains(e.target) && !e.target.contains(el)) game = true;
      schedule();
    },{signal});
    for (const event of ['click','change','input','keydown','transitionend','animationend','toggle']) {
      doc.addEventListener(event,schedule,{signal,capture:true});
    }
    // A wheel over a single field must not scroll its settings panel out
    // from under the crop. The whole view retains native game scrolling.
    doc.addEventListener('scroll',e=>{
      if (!game && e.target.contains(initial) && e.target !== initial &&
          initial.offsetHeight < e.target.clientHeight) reveal(initial);
    },{signal,capture:true});
    view.resize = new ResizeObserver(schedule);

    view.resize.observe(initial);
    refresh();
    frame.inert = false;
    host.firstChild.remove();
    host.dataset.live = '';
  } catch (error) {
    if (!signal.aborted) {
      release(host);
      host.textContent = 'Could not load this game. Try Reset.';
      console.error(label,error);
    }
  } finally { clearTimeout(timer); }
}

// Only games in or near the viewport spend time drawing balls and running
// simulations. Reset recreates one isolated session without touching its pair.
const sources = new WeakMap();
const observer = new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    if (isIntersecting) start(target);
    else release(target);
  }
},{rootMargin:'220px 0px'});


export function mountSample(cell, row, device, byId) {
  const phone = device !== 'desktop', compact = device === 'compact';
  const prev = cell.querySelector('.component-preview');
  if (prev) { observer.unobserve(prev); release(prev); }
  cell.dataset.device = device;
  const title = create('h5', phone ? 'Phone' : 'Desktop');
  const head = create('div','','sample-head');
  head.append(title,create('span','','dimensions'));
  cell.replaceChildren(head);
  if (absent[row.label] && phone !== row.phoneSource) {
    cell.append(create('p',absent[row.label],'absent'));
    return;
  }
  const host = create('div','','component-preview');
  const context = create('button','Game view','context'), reset = create('button','Reset','reset');
  context.disabled = true;
  cell.setAttribute('role','group');
  cell.setAttribute('aria-label',row.label + ' · ' + title.textContent);
  head.append(context,reset);
  cell.append(host,create('dl'));
  const example = phone && row.label === 'Power steps' ? byId.get('toolbar') :
    phone && row.label === 'Score' ? byId.get('score-trays') : row.example;
  sources.set(host,{row,phone,compact,example});
  reset.onclick = () => { release(host); start(host); };
  observer.observe(host);
}
