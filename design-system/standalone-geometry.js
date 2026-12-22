import { el } from './standalone-kit.js';
import { action } from './standalone-controls.js';

// Enlarge independent copies so gallery interactions never move the guides.
export function setupAnatomy() {
  const panel = document.getElementById('anatomy');
  const views = [...panel.querySelectorAll('.drawing-view')];
  const copy = selector => document.querySelector(selector).cloneNode(true);
  const samples = {
    button: [['Save',copy('#button .with-icon')],['Saved',action('With icon','Saved')]],
    'segmented-control': [
      ['Letters',copy('#segmented-control [data-variant=compact]:has([data-look=focus])')],
      ['Icons',copy('#segmented-control [data-variant=icons]:has([data-look=focus])')]
    ],
    switch: [['Off',copy('#switch .ui-switch')],['On',copy('#switch .ui-switch:has(:checked)')]]
  };
  let subject, view;

  function draw(frame) {
    const plot = frame.querySelector('.plot'), model = plot.querySelector('.model');
    if (!plot.clientWidth) return;
    const guides = plot.querySelector('.guides'), caption = frame.querySelector('p span');
    const sample = model.firstElementChild;
    const w = sample.offsetWidth, h = sample.offsetHeight;
    const scale = Math.min(3,(plot.clientWidth - 84)/w);
    model.style.transform = 'translate(-50%,-50%) scale(' + scale + ')';
    const box = sample.getBoundingClientRect(), canvas = plot.getBoundingClientRect();
    const x = box.left - canvas.left, y = box.top - canvas.top - plot.clientTop;
    const right = x + box.width, bottom = y + box.height;
    guides.replaceChildren();
    function guide(kind,left,top,width,height,label) {
      const node = el('div',kind);
      Object.assign(node.style,{left:left+'px',top:top+'px',width:width+'px',height:height+'px'});
      if (label) node.append(el('span','',label));
      guides.append(node);
    }
    guide('measure vertical',x - 14,y,0,box.height,h + '');
    plot.style.backgroundSize = (6 * scale) + 'px ' + (6 * scale) + 'px';
    plot.style.backgroundPosition = x + 'px ' + y + 'px';
    if (subject === 'button') {
      const glyph = sample.querySelector('svg').getBoundingClientRect();
      const label = sample.querySelector('.ui-label').getBoundingClientRect();
      const start = label.left - canvas.left, end = label.right - canvas.left;
      const lead = Math.round((start-x)/scale), inset = Math.round((right-end)/scale);
      const slot = 30;
      const slotLeft = x + (lead - slot)/2*scale;
      const gx = glyph.left - canvas.left;
      const centre = Math.round((gx + glyph.width/2 - x)/scale);
      guide('bounds',gx,glyph.top-box.top+y,glyph.width,glyph.height);
      guide('slot',slotLeft,y + (h-slot)/2*scale,slot*scale,slot*scale);
      guide('measure',x,y-24,start-x,0,lead+' px');
      guide('measure',end,bottom+24,right-end,0,String(inset));
      guide('measure',slotLeft,bottom+24,slot*scale,0,String(slot));
      guide('keyline',start,y-24,0,box.height+24);
      caption.textContent = frame.dataset.version === 'first'
        ? 'Icon centre at ' + centre + ' px. Label starts at ' + lead + ' px.'
        : 'Both states leave ' + inset + ' px after the space reserved for “Saved”.';
    } else if (subject === 'switch') {
      const input = sample.querySelector('input');
      const pad = (h - input.offsetHeight)/2 + parseFloat(getComputedStyle(input).paddingTop);
      const track = h - 2*pad;
      guide('bounds',x,y,box.width,box.height);
      guide('measure',x,y-24,box.width,0,w+' px');
      guide('measure vertical end',right+14,y+pad*scale,0,track*scale,track+'');
      guide('measure',input.checked ? right-27*scale : x+3*scale,bottom+24,24*scale,0,'Ø24');
      caption.textContent = input.checked
        ? 'The knob travels 20 px and keeps 3 px of clearance at both ends.'
        : 'The 30 px track has a 15 px radius. The full 48 px height responds to taps.';
    } else {
      const item = sample.children[1], rect = item.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(sample).gap);
      const left = rect.left - canvas.left;
      guide('bounds',left,rect.top-box.top+y,rect.width,rect.height);
      guide('measure',left,y-24,rect.width,0,Math.round(rect.width/scale)+' px');
      guide('measure',left-gap*scale,bottom+24,gap*scale,0,String(gap));
      caption.textContent = frame.dataset.version === 'second'
        ? 'A 24 px icon sits in the same 40 px circle. Focus outlines the group.'
        : 'Each 40 × 40 px segment has a 46 px tap target. The outer frame carries the only border.';
    }
  }

  function show(id,mode) {
    subject = id;
    view = mode;
    for (const b of panel.querySelectorAll('button[data-subject],button[data-view]')) {
      b.ariaPressed = String(b.dataset.subject === id || b.dataset.view === mode);
    }
    panel.dataset.mode = view;
    for (const [index,frame] of views.entries()) {
      const [label,sample] = samples[id][index];
      panel.querySelector('[data-view="' + frame.dataset.version + '"]').textContent = label;
      frame.querySelector('strong').textContent = label;
      frame.querySelector('.model').replaceChildren(sample.cloneNode(true));
      draw(frame);
    }
    panel.querySelector('.reading a').href = '#' + (id === 'button' ? 'button-with-icon' : id);
  }
  for (const b of panel.querySelectorAll('[data-subject]')) b.onclick = () => show(b.dataset.subject,view);
  for (const b of panel.querySelectorAll('[data-view]')) b.onclick = () => show(subject,b.dataset.view);
  function reset() {
    panel.querySelector('#show-guides').checked = true;
    show('button','first');
  }
  reset();
  const observer = new ResizeObserver(() => views.forEach(draw));
  for (const frame of views) {
    observer.observe(frame.querySelector('.plot'));
    observer.observe(frame.querySelector('.model'));
  }
  return reset;
}
