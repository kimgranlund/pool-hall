// The game and the iconography guide draw the same paths. A point is [x,y]
// or [c1x,c1y,c2x,c2y,x,y] for a cubic. Circles are [cx,cy,radius].
/** @typedef {{lines?:number[][][], fill?:number[][][], rings?:number[][], dots?:number[][]}} Ink */
/** @typedef {Ink & {name:string, form:string, size:number, stroke:number, box:number}} Icon */

/**
 * @param {string} name
 * @param {string} form Reference keyline for the guide.
 * @param {Ink} ink
 * @param {number} size CSS pixels
 * @param {number} stroke Source units
 * @param {number} box Source units
 * @returns {Icon}
 */
export function icon(name, form, ink, size = 28, stroke = 2, box = 32) {
  return {name, form, size, stroke, box, ...ink};
}

// A toolbar drawing paints at --icon, half the 48 px control. Racks and pockets keep 28 px.
const TOOL = 24;

// The shaft enters the 110° head on its bisector. Both ends of the
// playback state change share the same loop, head and pivot.
const returnArrow = [
  [[6.17,9.117],[8.416,5.91,12.085,4,16,4],[22.627,4,28,9.373,28,16],
    [28,22.627,22.627,28,16,28],[10.955,28,6.449,24.845,4.724,20.104]],
  [[4.289,3.949],[6.17,9.117],[11.67,9.117]]
];

// The rack silhouettes follow the game's row counts. Two units of clear
// space separate adjacent balls in every formation.
/** @param {number[]} rows @param {number} pitch @param {number} base */
function rack(rows,pitch,base) {
  return rows.flatMap((n,row) => Array.from({length:n},(_,i) => [
    16 + pitch*(i-(n-1)/2),
    base - (rows.length-1-row)*pitch*Math.sqrt(3)/2,
    (pitch-2)/2
  ]));
}
const pitch = 6.75, step = pitch*Math.sqrt(3)/2;

// Reflect the pocket across the cushion at y=25. Both legs follow
// that straight line, with a two-unit gap from each painted circle.
const angle = Math.atan2(15+19,26-6.5);
const dx = Math.cos(angle), dy = Math.sin(angle);
const bankPath = [[6.5+8*dx,10+8*dy],[6.5+15*dx/dy,25],[26-7*dx,6+7*dy]];

export const icons = {
  settings: icon('Settings', 'square', {
    lines:[[[4,7],[28,7]],[[4,16],[28,16]],[[4,25],[28,25]]],
    dots:[[12,7,3],[22,16,3],[9,25,3]]
  }, TOOL),
  enter: icon('Full screen', 'square', {
    lines:[[[18,5],[25,5],[26.105,5,27,5.895,27,7],[27,14]],
      [[26.414,5.586],[19,13]],
      [[14,27],[7,27],[5.895,27,5,26.105,5,25],[5,18]],
      [[5.586,26.414],[13,19]]]
  }, TOOL),
  leave: icon('Exit full screen', 'square', {
    lines:[[[19,4],[19,11],[19,12.105,19.895,13,21,13],[28,13]],
      [[19.586,12.414],[27,5]],
      [[13,28],[13,21],[13,19.895,12.105,19,11,19],[4,19]],
      [[12.414,19.586],[5,27]]]
  }, TOOL),
  spin: icon('Spin', 'round', {
    rings:[[16,16,12]],
    dots:[[20,12,3.25]]
  }, TOOL),
  replay: icon('Replay', 'round', {
    lines:returnArrow,
    fill:[[[14,11],[22.25,16],[14,21]]]
  }, TOOL),
  stop: icon('Stop replay', 'round', {
    lines:returnArrow,
    fill:[[[12,12],[20,12],[20,20],[12,20]]]
  }, TOOL),
  left: icon('Aim left', 'wide', {
    lines:[[[12,8],[4,16],[12,24]]],
    rings:[[21,16,6]]
  }, TOOL),
  right: icon('Aim right', 'wide', {
    lines:[[[20,8],[28,16],[20,24]]],
    rings:[[11,16,6]]
  }, TOOL),
  keys: icon('Keys', 'wide', {
    lines:[[[6,7],[26,7],[27.657,7,29,8.343,29,10],[29,22],[29,23.657,27.657,25,26,25],[6,25],[4.343,25,3,23.657,3,22],[3,10],[3,8.343,4.343,7,6,7]],
      [[10,20.5],[22,20.5]]],
    dots:[[7,11.5,1.2],[11.5,11.5,1.2],[16,11.5,1.2],[20.5,11.5,1.2],[25,11.5,1.2],[9.25,16,1.2],[13.75,16,1.2],[18.25,16,1.2],[22.75,16,1.2]]
  }, TOOL),
  ask: icon('Ask a pro', 'square', {
    lines:[[[8,5],[24,5],[26.209,5,28,6.791,28,9],[28,19],[28,21.209,26.209,23,24,23],[15,23],[9,28],[9,23],[8,23],[5.791,23,4,21.209,4,19],[4,9],[4,6.791,5.791,5,8,5]]],
    dots:[[16,14,3.75]]
  }, TOOL),
  chat: icon('Coach', 'square', {
    lines:[[[8,5],[24,5],[26.209,5,28,6.791,28,9],[28,19],[28,21.209,26.209,23,24,23],[15,23],[9,28],[9,23],[8,23],[5.791,23,4,21.209,4,19],[4,9],[4,6.791,5.791,5,8,5]],
      [[10,11.5],[22,11.5]],[[10,16.5],[18,16.5]]]
  }, TOOL),
  photo: icon('Read a table photo', 'wide', {
    lines:[[[7,9],[10.5,9],[13,5],[19,5],[21.5,9],[25,9],[26.657,9,28,10.343,28,12],[28,23],[28,24.657,26.657,26,25,26],[7,26],[5.343,26,4,24.657,4,23],[4,12],[4,10.343,5.343,9,7,9]]],
    rings:[[16,17,4.75]]
  }, TOOL),
  speed: icon('Speed', 'round', {
    lines:[[[4,21],[4,14.373,9.373,9,16,9],[22.627,9,28,14.373,28,21]],
      [[16,9],[16,11.5]],
      [[7.515,12.515],[9.28,14.28]],
      [[16,21],[21,15]]],
    dots:[[16,21,2.75]]
  }, TOOL),
  share: icon('Copy link', 'square', {
    lines:[[[12.818,19.182],[14.77,21.134,17.937,21.134,19.889,19.182],[26.253,12.818],[28.205,10.866,28.205,7.699,26.253,5.747],[24.301,3.795,21.134,3.795,19.182,5.747],[17.414,7.515]],
      [[19.182,12.818],[17.23,10.866,14.063,10.866,12.111,12.818],[5.747,19.182],[3.795,21.134,3.795,24.301,5.747,26.253],[7.699,28.205,10.866,28.205,12.818,26.253],[14.586,24.485]]]
  }, TOOL),
  restart: icon('Restart match at 0–0', 'square', {
    lines:[[[13.835,3.42],[14.797,1.753,17.203,1.753,18.165,3.42],[28.315,21],[29.277,22.667,28.075,24.75,26.15,24.75],[5.85,24.75],[3.925,24.75,2.723,22.667,3.685,21],[13.835,3.42]]],
    dots:[[16,12.06,2.4],[12.25,18.555,2.4],[19.75,18.555,2.4]]
  }, TOOL),
  undo: icon('Undo', 'square', {
    lines:[[[12,5],[6,11],[5.448,11.552,5.448,12.448,6,13],[12,19]],
      [[5.586,12],[20,12],[23.866,12,27,15.134,27,19],[27,22.866,23.866,26,20,26],[16,26]]]
  }, TOOL),
  redo: icon('Redo', 'square', {
    lines:[[[20,5],[26,11],[26.552,11.552,26.552,12.448,26,13],[20,19]],
      [[26.414,12],[12,12],[8.134,12,5,15.134,5,19],[5,22.866,8.134,26,12,26],[16,26]]]
  }, TOOL),
  menu: icon('Menu', 'square', {
    lines:[[[5,9],[27,9]],[[5,16],[27,16]],[[5,23],[27,23]]]
  }, TOOL),
  more: icon('More', 'wide', {
    dots:[[8,16,2.5],[16,16,2.5],[24,16,2.5]]
  }, TOOL),
  close: icon('Hide card', 'square', {
    lines:[[[5.57,5.57],[18.43,18.43]],[[18.43,5.57],[5.57,18.43]]]
  }, 20, 2, 24),
  minus: icon('Shorter', 'wide', {
    lines:[[[7,16],[25,16]]]
  }, 22, 32/11),
  plus: icon('Longer', 'square', {
    lines:[[[7,16],[25,16]],[[16,7],[16,25]]]
  }, 22, 32/11),
  caret: icon('Select', 'wide', {
    lines:[[[7,12],[16,20],[25,12]]]
  }, 18, 3),
  pass: icon('Lesson passed', 'wide', {
    lines:[[[5,16],[12,23],[27,8]]]
  }, 20, 2.8),
  // the steps from a photo to the best play; the first and the ninth are Read a table photo and Lesson passed
  stepTable: icon('Find the table', 'wide', {
    lines:[[[6,8],[26,8],[27.105,8,28,8.895,28,10],[28,22],[28,23.105,27.105,24,26,24],[6,24],[4.895,24,4,23.105,4,22],[4,10],[4,8.895,4.895,8,6,8]]],
    dots:[[8.5,12.5,1.5],[16,12.5,1.5],[23.5,12.5,1.5],[8.5,19.5,1.5],[16,19.5,1.5],[23.5,19.5,1.5]]
  }, TOOL),
  stepBalls: icon('Find the balls', 'square', {
    rings:[[11,11,5.5],[22.5,17,4.5]],
    dots:[[12,24,3.5]]
  }, TOOL),
  stepNumber: icon('Read the numbers', 'round', {
    lines:[[[13.5,13],[16.5,11],[16.5,21]]],
    rings:[[16,16,12]]
  }, TOOL),
  stepSight: icon('Line up the diamonds', 'wide', {
    lines:[[[4,24],[28,24]],[[16,6],[20,13],[16,20],[12,13],[16,6]],[[6,10],[8,13],[6,16],[4,13],[6,10]],[[26,10],[28,13],[26,16],[24,13],[26,10]]]
  }, TOOL),
  stepAngle: icon('Work out the angle', 'square', {
    lines:[[[27,25],[5,25],[23,7]],[[17,25],[17,21.7,15.7,18.7,13.5,16.5]]]
  }, TOOL),
  stepSize: icon('Measure the table', 'wide', {
    lines:[[[5,11],[27,11],[28.105,11,29,11.895,29,13],[29,20],[29,21.105,28.105,22,27,22],[5,22],[3.895,22,3,21.105,3,20],[3,13],[3,11.895,3.895,11,5,11]],[[9,11],[9,15]],[[16,11],[16,17]],[[23,11],[23,15]]]
  }, TOOL),
  stepPlace: icon('Place the balls', 'round', {
    lines:[[[16,4],[16,9]],[[16,23],[16,28]],[[4,16],[9,16]],[[23,16],[28,16]]],
    dots:[[16,16,4]]
  }, TOOL),
  stepShot: icon('Look for shots', 'square', {
    lines:[[[10.5,21.5],[24,8]],[[17,7],[25,7],[25,15]]],
    rings:[[8,24,3.5]]
  }, TOOL),
  stepRepeat: icon('Play them out', 'wide', {
    lines:[[[5,14],[5,11.239,7.239,9,10,9],[26,9]],[[22,5],[26,9],[22,13]],[[27,18],[27,20.761,24.761,23,22,23],[6,23]],[[10,19],[6,23],[10,27]]]
  }, TOOL),
  stepBest: icon('Pick the best play', 'tall', {
    lines:[[[8,28],[8,5]],[[8,6],[25,6],[21,11.5],[25,17],[8,17]]]
  }, TOOL),
  tight: icon('Tight pockets', 'wide', {
    lines:[[[2,14],[6.5,14],[8.5,12],[8.5,10],[8.5,6.134005,11.8578625,3,16,3],[20.1421375,3,23.5,6.134005,23.5,10],[23.5,12],[25.5,14],[30,14]]],
    rings:[[16,22.5,4]]
  }),
  regular: icon('Regular pockets', 'wide', {
    lines:[[[2,14],[4,14],[6,12],[6,10],[6,6.134005,10.47715,3,16,3],[21.52285,3,26,6.134005,26,10],[26,12],[28,14],[30,14]]],
    rings:[[16,22.5,4]]
  }),
  eight: icon('8-ball', 'square', {
    dots:rack([1,2,3,4,5],6,26)
  }),
  nine: icon('9-ball', 'tall', {
    dots:rack([1,2,3,2,1],pitch,16+2*step)
  }),
  ten: icon('10-ball', 'square', {
    dots:rack([1,2,3,4],pitch,15.25+1.5*step)
  }),
  straight: icon('14.1 straight pool', 'square', {
    rings:[[25,6,2.5]],
    dots:rack([2,3,4,5],6,26)
  }),
  onepocket: icon('One-pocket', 'square', {
    lines:[[[3,3],[22.5,3],[26.09,3,29,5.91,29,9.5],[29,29]],[[13.25,18.75],[17.5,14.5]]],
    rings:[[7.5,24.5,4]],
    dots:[[22.5,9.5,4]]
  }),
  bank: icon('Bank pool', 'square', {
    lines:[[[3,25],[29,25]],bankPath],
    rings:[[6.5,10,4]],
    dots:[[26,6,4]]
  }),
};

/** @param {number[][][]} contours @param {boolean} closed */
function path(contours, closed) {
  return contours.map(line => line.map((p,i) =>
    (i ? p.length === 6 ? 'C' : 'L' : 'M') + p.join(' ')).join('') + (closed ? 'Z' : '')).join('');
}

/** @param {Icon} spec */
export function drawIcon(spec) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + spec.box + ' ' + spec.box);
  svg.setAttribute('width', String(spec.size));
  svg.setAttribute('height', String(spec.size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', String(spec.stroke));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const solid = { class:'solid', fill:'currentColor', stroke:'none' };
  /** @param {string} tag @param {Record<string,number|string>} attrs */
  function add(tag,attrs) {
    const element = document.createElementNS(ns, tag);
    for (const [name,value] of Object.entries(attrs)) element.setAttribute(name, String(value));
    svg.append(element);
  }
  if (spec.lines) add('path', { d:path(spec.lines,false) });
  if (spec.fill) add('path', { d:path(spec.fill,true), ...solid });
  for (const [cx,cy,r] of spec.rings || []) add('circle', {cx,cy,r});
  for (const [cx,cy,r] of spec.dots || []) add('circle', {cx,cy,r,...solid});
  return svg;
}

/** The picker and lesson heading paint their icons in pseudo-elements.
 * @param {Icon} spec */
export function iconMask(spec) {
  const svg = drawIcon(spec);
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg.outerHTML) + '") center / ' + spec.size + 'px no-repeat';
}
