import { drawIcon } from '../src/view/icons.js';
import { library } from './icon-library.js';
import { construction, keylines } from './icon-grid.js';

const $ = id => document.getElementById(id);
const node = (tag,text='') => Object.assign(document.createElement(tag),{textContent:text});
const ns = 'http://www.w3.org/2000/svg';
const uri = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.outerHTML);

// Export from the same artwork as the game, never from the construction overlay.
function sprite() {
  const root = document.createElementNS(ns,'svg');
  root.setAttribute('xmlns',ns);
  for (const {id,spec} of library) {
    const source = drawIcon(spec);
    const symbol = document.createElementNS(ns,'symbol');
    symbol.id = 'pool-'+id;
    for (const attr of source.attributes) {
      if (!['width','height','aria-hidden'].includes(attr.name)) symbol.setAttribute(attr.name,attr.value);
    }
    symbol.append(...source.children);
    root.append(symbol);
  }
  return uri(root);
}

export function iconSheet() {
  const board = $('icon-board'), dialog = $('icon-detail'), family = $('icon-family');
  const light = $('icon-light'), names = $('icon-names');
  const modes = document.querySelectorAll('#icon-tools [data-grid]');
  const art = $('icon-art'), live = $('icon-live');
  let visible, current, grid = false;
  family.add(new Option('All icons · '+library.length,''));
  for (const title of new Set(library.map(item=>item.family))) {
    const count = library.filter(item=>item.family===title).length;
    family.add(new Option(title+' · '+count,title));
  }
  $('icon-sprite').href = sprite();
  names.checked = matchMedia('(min-width:701px)').matches;
  names.onchange = () => board.classList.toggle('named',names.checked);
  light.onchange = () => board.classList.toggle('light',light.checked);
  names.onchange();
  light.onchange();

  function show(index) {
    current = (index+visible.length)%visible.length;
    const {id,family,spec,state,usage} = visible[current];
    dialog.dataset.icon = id;
    $('icon-position').textContent = family+' · '+(current+1)+' / '+visible.length;
    $('icon-name').textContent = spec.name;
    $('icon-usage-note').textContent = usage;
    const key = keylines[spec.form];
    const dimensions = key.diameter ? 'Ø'+key.diameter : key.width+' × '+key.height;
    const weight = +(spec.stroke*spec.size/spec.box).toFixed(2);
    const ink = spec.lines || spec.rings ? weight+' px stroke' : 'Solid fill';
    $('icon-measure').textContent = spec.size+' px · '+ink+' · '+spec.box+'-unit source';
    $('icon-key').textContent = key.name+' keyline · '+dimensions+' units';
    art.classList.toggle('light',light.checked);
    art.replaceChildren(construction(spec,true));
    const samples = $('icon-samples');
    samples.replaceChildren();
    for (const tone of ['dark','light']) {
      const box = node('span');
      box.className = tone;
      box.append(drawIcon(spec));
      samples.append(box);
    }
    // The 32 px masters export at grid size. Hide card keeps its approved
    // 20 px output dimensions and 24-unit viewBox.
    const file = $('icon-download'), svg = drawIcon(id==='close' ? spec : {...spec,size:spec.box});
    svg.setAttribute('xmlns',ns);
    file.href = uri(svg);
    file.download = 'pool-hall-'+id+'.svg';
    live.hidden = !state;
    if (state) live.href = 'patterns.html#state-'+state;
    else live.removeAttribute('href');
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  for (const layer of ['lines','keyline','points']) {
    const input = $('icon-'+layer);
    input.onchange = () => art.classList.toggle(layer,input.checked);
    input.onchange();
  }
  $('icon-done').onclick = () => dialog.close();
  $('icon-prev').onclick = () => show(current-1);
  $('icon-next').onclick = () => show(current+1);
  dialog.onkeydown = e => {
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();
      show(current+(e.key==='ArrowLeft' ? -1 : 1));
    }
  };
  live.onclick = () => dialog.close();

  function render() {
    visible = library.filter(item=>!family.value || item.family===family.value);
    board.classList.toggle('grid',grid);
    for (const button of modes) button.ariaPressed = String(button.dataset.grid===String(grid));
    board.replaceChildren(...visible.map(({id,spec},i)=>{
      const button = node('button');
      button.dataset.glyph = id;
      button.setAttribute('aria-label',spec.name+', '+spec.size+' px');
      button.setAttribute('aria-haspopup','dialog');
      button.append(grid ? construction(spec) : drawIcon(spec),node('span',spec.name));
      button.onclick = () => show(i);
      return button;
    }));
    const inGame = visible.filter(item=>item.state).length;
    const coverage = inGame ? inGame+' in game' : 'Library only';
    const remaining = inGame && inGame<visible.length ? ' · '+(visible.length-inGame)+' library only' : '';
    $('icon-caption').textContent = grid
      ? '32 × 32 grid · Blue lines mark the axes and diagonals. The outline shows the keyline. Open an icon to inspect its handles.'
      : coverage+remaining+'. Open an icon for its construction, usage and SVG.';
  }
  for (const button of modes) button.onclick = () => {
    grid = button.dataset.grid==='true';
    render();
  };
  family.onchange = render;
  render();
  function follow() {
    const index = library.findIndex(item => location.hash === '#glyph-' + item.id);
    if (index === -1) {
      if (dialog.open) dialog.close();
      return;
    }
    if (family.value) {
      family.value = '';
      render();
    }
    board.children[index].scrollIntoView({ block:'center' });
    show(index);
  }
  addEventListener('hashchange', follow);
  follow();
}
