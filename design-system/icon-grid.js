import { drawIcon } from '../src/view/icons.js';

const gridSize = 32;
export const keylines = {
  square: { name:'Square', width:22, height:22 },
  round:  { name:'Circle', diameter:24 },
  wide:   { name:'Wide', width:26, height:16 },
  tall:   { name:'Tall', width:16, height:26 }
};

function shape(tag,attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
  return el;
}
function keyline(form) {
  const {width,height,diameter} = keylines[form], c = gridSize/2;
  const el = diameter ? shape('circle',{cx:c,cy:c,r:diameter/2}) :
    shape('rect',{x:c-width/2,y:c-height/2,width,height});
  el.setAttribute('class','keyline');
  el.dataset.form = form;
  return el;
}


// A 32-unit ruler also fits the 24-unit Hide card source without rounding its X.
export function construction(spec, handles = false) {
  const svg = drawIcon(spec);
  const transform = 'scale('+spec.box/gridSize+')';
  const layer = shape('g',{class:'construction',transform,fill:'none','stroke-linecap':'butt'});
  const steps = Array.from({length:gridSize+1},(_,i) => 'M0 '+i+'h32M'+i+' 0v32').join('');
  svg.prepend(shape('path',{class:'unit-grid',transform,d:steps}));
  layer.append(shape('path',{class:'axis',d:'M0 16H32M16 0V32'}),
    shape('path',{class:'diagonal',d:'M0 0L32 32M32 0L0 32'}),keyline(spec.form));
  svg.append(layer);
  if (handles) addHandles(svg,spec);
  return svg;
}

function addHandles(svg,spec) {
  const g = shape('g', {class:'guides', 'stroke-width':.12, stroke:'currentColor'});
  const point = ([cx,cy], r = .23) => g.append(shape('circle', {cx,cy,r,fill:'currentColor'}));
  const handle = ([x1,y1],[x2,y2]) => {
    g.append(shape('line', {x1,y1,x2,y2}));
    point([x2,y2], .13);
  };
  for (const line of [...spec.lines || [], ...spec.fill || []]) line.forEach((p,i) => {
    point(p.slice(-2));
    if (p.length === 6) {
      handle(line[i-1].slice(-2), p);
      handle(p.slice(-2), p.slice(2));
    }
  });
  for (const [x,y,r] of [...spec.rings || [], ...spec.dots || []]) handle([x,y],[x+r,y]);
  svg.append(g);
}
