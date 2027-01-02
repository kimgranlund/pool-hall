import { gameFile, gameStyles, readShared, readGame } from './style-sources.js';
// Read the original declarations so the reference keeps gradient stops, alpha,
// aliases and both rail finishes. Computed CSS alone loses inactive variants.
import { roles } from './ui-palette.js';
import { createController } from '../src/app/controller.js';
import { CUES, makeBall } from '../src/physics/index.js';
import { lamps, Mapping, SETS } from '../src/view/scene.js';
import { buildStatic } from '../src/view/table.js';
import { makeBallView, renderBall } from '../src/view/balls.js';

const tokenGroups = {
  page: 'Page', accent: 'States', chart: 'Charts', shadow: 'UI shadows', depiction: 'Depictions'
};
const literal = /#[\da-f]{3,8}\b|(?:rgba?|hsla?|oklch)\([^()]*\)|\b(?:transparent|currentColor|CanvasText)\b/gi;
const variable = /var\((--[\w-]+)\)/g;
const colours = text => [...new Set(text.match(literal))];
const tokenNotes = {
  '--felt': 'One dye for the bed, cushions and pocket facings. The weave comes from a translucent SVG noise tile. The spin diagram, power fill and write-up bars reuse the blue.',
  '--chalk': 'Chalk on the striking face of the cue. Also marks the tip position on the spin control.',
  '--maple': 'Plain and laminated maple shafts and the cue angle dial. The practice shafts without a specified finish use maple.',
  '--accent': 'Aramith Pro 1-ball yellow marks the shooter, called pocket, active tool, rating and winner.',
  '--ivory': 'Aramith Pro cue ball ivory for links, status text, primary actions and focus outlines.',
  '--keyline': 'An ink hairline on both sides of the call and drill rings.',
  '--mute': 'Secondary text, inactive controls and the jump zone before the jump cue is in hand.',
  '--bg': 'Page background and ink on selected write-up tabs.',
  '--bg2': 'Cards, dialogs and the write-up band.',
  '--ivory-hover': 'Primary button hover, halfway between ivory and white.',
  '--scrim-table': 'Shades the cloth behind the full-bleed score line, toolbar and lesson spotlight.',
  '--accent-glow': 'The call ring glows in 60% 1-ball yellow.',
  '--accent-glow-strong': 'The chosen pocket glows in 70% 1-ball yellow.',
  '--armed-face': 'An armed push out uses dark amber inside a yellow edge.',
  '--danger': 'Reserved for a tip beyond the grip limit. In normal play the tip stops at the limit and stays blue.',
  '--focus': 'Mark the four corners in ivory when Tab brings focus to the table.',
  '--cueball-dots': 'The spin control and pod depict the cue ball with five red dots fading to clear.'
};
const parts = {
  '.rail': ['Rails', 'Walnut', 'The long rails and end rails share a stain. The grain turns at the ends.'],
  '[data-rail=black] .rail': ['Rails', 'Black finish', 'The black option replaces the walnut grain with a smooth finish.'],
  '.casting': ['Castings', 'Bronze', 'The corner and side castings use a copper finish. Settings calls this option Bronze.'],
  '[data-metal=nickel] .casting': ['Castings', 'Nickel', 'The nickel option uses a cool reflection across the brushed metal.'],
  '.sight': ['Rails', 'Pearl sight', 'A radial gradient gives the diamond inlays their iridescence.'],
  '.spotmark': ['Cloth', 'Table spot', 'The head and foot spots share one ink. The head spot uses lower opacity.'],
  '.rackline': ['Cloth', 'Rack outline', 'Chalk marks trace the straight sides of the rack in straight pool.'],
  '.rackarc': ['Cloth', 'Rack corner', 'The chalk outline follows the rounded rack corners.'],
  '.headline': ['Cloth', 'Head string', 'The dashed line marks the head string.'],
  '--cloth-sheen': ['Cloth', 'Cloth sheen', 'Soft highlights along the cushion nose and on worn cloth.'],
  '--cloth-wear': ['Cloth', 'Worn cloth', 'Pale scuffs at the foot spot and along the break lane appear on the worn or humid preset.'],
  '.cushions': ['Cloth', 'Cushion shadow', 'One drop shadow round the cushions, used only without the light pass.'],
  '.cushion': ['Cloth', 'Cushion bevel', 'A darker gradient follows the rubber bevel and jaw facings.'],
  '.cushion.top': ['Cloth', 'Cushion top', 'The top brightens toward the nose of the cushion.'],
  '.hole': ['Pockets', 'Pocket liner', 'Rubber follows the facings and curves around the rear of the opening.'],
  '.hole-well': ['Pockets', 'Drop pocket', 'The back wall catches a little light above the dark well.'],
  '.hole-lip': ['Pockets', 'Slate edge', 'The cloth dye darkens as it wraps over the cut edge of the slate.'],
  '.table::before': ['Light and shadow', 'Table shadow', 'The table casts one shadow on the floor, away from the light.'],
  '.lightmap': ['Light and shadow', 'Light map', 'Black starts the light map. Ambient and lamp layers add light before multiplication over the table.'],
  '.bshadow': ['Light and shadow', 'Cast shadow', 'One soft disc per ball, used only without the light pass.'],
  '.hole-light': ['Light and shadow', 'Pocket light', 'The lip shades the side towards the light, and the far wall catches it.'],
  '.cueshadow': ['Light and shadow', 'Cue shadow', 'One soft bar under the cue, used only without the light pass.'],
  '.num': ['Ball finish', 'Number disc', 'A pale disc carries the numeral on each object ball.'],
  '.spot': ['Ball finish', 'Cue ball spots', 'Six red markings show the rotation of the Aramith Pro cue ball.'],
  '.gully .shd': ['Ball finish', 'Tray shading', 'A radial gradient and an inset edge darken each ball in the tray.'],
  '.table .ball .shd': ['Ball finish', 'Resin shading', 'A radial gradient follows the lamps across the ball. The renderer multiplies the shading over the pigment, number and markings.'],
  '.table .ball .spc::before': ['Ball finish', 'Cloth reflection', 'A cool reflection curves around the rim of the ball, separate from the moving lamp highlights.'],
  '.cue': ['Cue', 'Cue', 'The game paints these bands along the length of the cue, from the chalked face to the bumper.'],
  '.pmark': ['Aim guides', 'Pocket target', 'Marks a pocket available to call.'],
  '.pmark:hover': ['Aim guides', 'Pocket hover', 'Brightens the ring under the pointer.'],
  '.guide': ['Aim guides', 'Cue ball line', 'Dashes show the line of aim.'],
  '.guide.obj': ['Aim guides', 'Object ball line', 'Warm dashes show the object ball path.'],
  '.guide.obj.nothrow': ['Aim guides', 'Line of centres', 'Faint dashes show the path without throw.'],
  '[data-fine=true] .guide': ['Aim guides', 'Fine aim', 'The guide turns yellow during fine adjustment.'],
  '[data-fine=true] .guide:not(.ppath):not(.nothrow)': ['Aim guides', 'Fine aim', 'A dark edge surrounds the yellow dashes.'],
  '.ghost': ['Aim guides', 'Ghost ball', 'The ring marks cue ball contact.'],
  '.proline': ['Aim guides', 'Pro’s shot, cue ball', 'A yellow line with a dark edge shows where the pro would send the cue ball.'],
  '.proline.obj': ['Aim guides', 'Pro’s shot, object ball', 'Yellow dashes show the path of the ball the pro hits first.'],
  '.proring': ['Aim guides', 'Pro’s aim', 'Line up your ghost ball with this ring. With ball in hand, a second ring marks the cue ball’s place.'],
  '.trace': ['Aim guides', 'Trace', 'Dots trace the path of the moving cue ball.'],
  '.lim': ['Shot controls', 'Miscue limit', 'A dashed circle marks the limit on the spin face.'],
  '.cl': ['Shot controls', 'Cue profile', 'Three colour bands show the grip, shaft and tip in the cue angle control.'],
  '.fill': ['Shot controls', 'Power bar', 'The fill changes from cloth blue through gold to red as power rises.'],
  '#pad .eq': ['Shot controls', 'Equator', 'The equator curves as the cue angle changes.'],
  '#pad .foot': ['Shot controls', 'Contact point', 'Marks the bottom of the cue ball on the spin face.']
};
const mixes = {
  '.cloth2': ['Shot controls', 'Cloth in spin view', 'The cloth under the spin control mixes felt with the page background.'],
  '.toc': ['Page', 'Write-up navigation', 'The navigation strip lets the page show through the panel colour.'],
  '.fig .ref-fill': ['Charts', 'Measured range', 'A translucent band shows the measured range.'],
  '.fig .band-fill': ['Charts', 'Chart zone', 'A translucent wash of chart gold marks a zone.']
};
const cueLayers = ['shaft lighting', 'butt lighting', 'shaft grain', 'wrap', 'chalk'];
const cueBands = [[56,'ferrule'], [57,'joint'], [66,'forearm'], [70,'collar'], [88,'grip'], [97,'butt'], [101,'bumper']];

function cueFinish(selector, property) {
  const shaft = selector.match(/data-cue-paint=["']?([\w-]+)/)?.[1] || 'standard';
  if (property === '--tip-face') {
    const phenolic = selector.includes('phenolic');
    return ['Cue', phenolic ? 'Phenolic tip' : 'Leather tip', 'The tip material shows through the chalk behind the striking face.',
      {tip:phenolic ? 'phenolic' : 'leather'}];
  }
  const part = { '--shaft-face':'shaft', '--shaft-fibre':'grain', '--shaft-sheen':'sheen' }[property];
  if (shaft === 'standard' && part !== 'shaft') {
    return ['Cue', 'Wood ' + part, 'The wooden shafts share a fine grain and satin reflection.', {shaft}];
  }
  return ['Cue', CUES[shaft].name + ' ' + part, 'The equipped shaft determines the finish. The colour is a visual estimate.', {shaft}];
}

function label(selector, property, layer, index, position) {
  if (property === 'color') return 'numeral';
  if (property === 'box-shadow' && !['.table::before', '.pmark', '.pmark:hover'].includes(selector)) return 'edge';
  if (selector === '.cue' && property === 'background') {
    // A single stop at 66% closes the forearm. The next band starts
    // there with a two-position stop, 66% to 69.6%.
    if (position === '66%') return 'forearm';
    return cueLayers[index] || cueBands.find(([end]) => parseFloat(position) < end)?.[1];
  }
  if (layer.includes('repeating-')) {
    if (selector.endsWith('.rail')) return 'grain';
    if (selector.endsWith('.casting')) return 'brushing';
  }
  if (layer.includes('radial-gradient') && selector.endsWith('.casting')) return 'reflection';
  return '';
}

function readCss(css, file, add, reference, resolve) {
  // Leaf rules only, including rules within media queries. The game stylesheet
  // uses flat declarations. Ignore comments, selectors and URLs when reading paint.
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, '');
  for (const [, raw, body] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = raw.trim().replace(/\s+/g, ' ');
    if (selector.startsWith(':root')) continue;
    for (const field of body.split(';')) {
      const colon = field.indexOf(':');
      if (colon < 0) continue;
      const property = field.slice(0, colon).trim();
      const value = field.slice(colon + 1).trim();
      const where = file + ' · ' + selector + ' · ' + property;
      for (const [, token] of value.matchAll(variable)) reference(token, where);
      if (value.startsWith('color-mix(')) {
        const [group, name, usage] = mixes[selector] || ['Page', selector, 'Layered colour.'];
        add(group, name, resolve(value), usage, [where + ' · ' + value]);
        continue;
      }
      const key = selector.startsWith('.rail::') ? '.rail' :
        selector === '.table[data-plain] .cushions' ? '.cushions' : selector;
      const equipment = property.startsWith('--shaft-') || property === '--tip-face';
      const [group, name, usage, variant] = equipment ? cueFinish(selector, property) :
        parts[property] || parts[key] || ['Page', selector, property];
      // The default shaft is a token alias. Keep the material role alongside the dial token.
      const paint = equipment ? resolve(value) : value;
      const layers = paint.split(/,\s*(?=(?:repeating-)?(?:radial|linear|conic)-gradient\()/);
      layers.forEach((layer, i) => {
        for (const match of layer.matchAll(literal)) {
          const colour = match[0];
          if (special(add, colour, where, property.includes('mask') || property === '--m')) continue;
          const position = layer.includes('gradient(') && layer.slice(match.index + colour.length)
            .match(/^(?:\s+[.\d]+(?:px|%)?)+/)?.[0].trim();
          const suffix = label(key, property, layer, i, position);
          const title = suffix ? name + ' · ' + suffix : name;
          let source = where + (layers.length > 1 ? ' · layer ' + (i + 1) : '');
          if (position) source += ' · ' + position;
          const sources = [source];
          if (equipment) {
            if (paint !== value) sources.push('tokens.json · ' + value);
            sources.push('src/view/overlay.js · paintEquipment', 'src/app/cues.js · CUE_BUILDS');
          }
          add(group, title, colour, usage, sources, variant);
        }
      });
    }
  }
}

// Alpha masks may use black even on a white icon. Keep them separate from pigment.
function special(add, value, source, mask = false) {
  let name, usage;
  if (value === 'transparent') {
    name = 'Transparent';
    usage = 'Clears a background, border or mask, or fades a gradient to zero opacity.';
  } else if (value === 'currentColor') {
    name = 'Inherited ink';
    usage = 'Icon strokes, fills and diagram marks take the local text colour.';
  } else if (value === 'CanvasText') {
    name = 'System ink';
    usage = 'The operating system supplies the lesson check mark in forced colours mode.';
  } else if (mask) {
    name = 'Opaque mask';
    usage = 'The opaque portion reveals the drawing beneath it. Its pigment stays invisible.';
  } else return false;
  add('Masks and inherited colour', name, value, usage, [source]);
  return true;
}

function ballColours(game, add) {
  for (const option of game.querySelectorAll('#set option')) {
    const setKey = option.value, set = SETS[setKey];
    const names = ['Ivory', 'Yellow', 'Blue', 'Red', 'Purple', 'Orange', 'Green', 'Maroon', 'Black'];
    if (setKey === 'aramith') Object.assign(names, { 4:'Pink', 6:'Teal', 7:'Brown' });
    if (setKey === 'black') Object.assign(names, { 4:'Pink', 5:'Light purple', 6:'Light green', 7:'Brown' });
    for (const [ballId, value] of [set.ivory, ...Object.values(set.colors)].entries()) {
      const pair = ballId < 8 ? ' and the stripe of ball ' + (ballId + 8) : '';
      const usage = ballId ? 'Solid ball ' + ballId + pair + '. Also used for potted balls.' :
        set.ends ? 'The cue ball.' : 'The cue ball and both caps of each striped ball. Also used on the striped score dots.';
      const key = ballId ? '.colors[' + ballId + ']' : '.ivory';
      const sources = ['src/view/scene.js · SETS.' + setKey + key,
        'src/view/balls.js · makeBallView', 'src/view/hud.js · ' + (ballId ? '--dot' : '--iv'),
        'src/view/tray.js · makeBallView'];
      if (setKey === 'aramith') sources.push('tools/social-preview.js · discs');
      add('Ball sets', option.text + ' · ' + names[ballId], value, usage, sources, {setKey, ballId});
    }
    if (set.ends) add('Ball sets', option.text + ' · Stripe ends', set.ends, 'Both caps of each striped ball, in place of ivory. Also used on the striped score dots.',
      ['src/view/scene.js · SETS.' + setKey + '.ends', 'src/view/balls.js · makeBallView', 'src/view/hud.js · --iv'], {setKey, ballId:9});
    if (set.spot) add('Ball sets', option.text + ' · Cue ball dots', set.spot, 'The six dots on the cue ball and the trails they sweep as it spins.',
      ['src/view/scene.js · SETS.' + setKey + '.spot', 'src/view/balls.js · makeBallView'], {setKey, ballId:0});
  }
}

// Build the actual light map offscreen. Each gradient stop is an intensity
// before blending. A moving highlight is sampled at one declared position.
async function lighting(add, game) {
  const {params, table} = createController({game:'nine', seed:9}).model();
  const mapping = new Mapping(params, 1000);
  const lights = lamps(params);
  const {amb, casts, lampGroups} = buildStatic(document.createElement('div'), mapping, table, lights);
  add('Light and shadow', 'Ambient light', amb.style.backgroundColor,
    'The constant part of the light map. The light pass adds the shadows on top.',
    ['src/view/scene.js · AMB', 'src/view/table.js · buildStatic']);
  lampGroups.forEach((group, i) => {
    const stops = group.style.backgroundImage.matchAll(/(rgb\([^)]+\)) ([\d.]+)px/g);
    const lamp = i === 1 ? 'Centre lamp' : 'Outer lamps';
    for (const [, value, px] of stops) {
      add('Light and shadow', lamp + ' · ' + (Number(px) / mapping.k) + ' m', value, 'Light added at this distance from the lamp axis before shadows.',
        ['src/view/scene.js · lamps, lampValue', 'src/view/table.js · buildStatic · lamp ' +
          (i + 1) + ' · ' + (Number(px) / mapping.k) + ' m']);
    }
  });
  const ball = makeBall(0, params.L / 2, params.W / 2);
  const view = makeBallView(0, mapping, SETS.aramith, casts);
  renderBall(view, ball, mapping, table, lights, 0, true);
  for (const value of colours(view.hi)) {
    if (special(add, value, 'src/view/balls.js · lightBall')) continue;
    add('Ball finish', 'Light on the resin', value,
      'Sample on a ball at table centre. The highlight and the cloth’s colour on the far edge.',
      ['src/view/balls.js · lightBall', 'src/view/scene.js · keyLight']);
  }
  // Ask CSS for the actual alpha after --dim reaches the resin. Using the
  // same rule as the game avoids copying its falloff curve into this index.
  const host = document.createElement('div'), root = host.attachShadow({mode:'open'});
  const sheet = await gameStyles(game);
  root.adoptedStyleSheets = [sheet];
  const scene = document.createElement('div');
  scene.className = 'table';
  scene.style.setProperty('--r', mapping.r + 'px');
  scene.append(view.ball);
  root.append(scene);
  host.hidden = true;
  document.body.append(host);
  try {
    for (const [place, x, y] of [['centre', params.L / 2, params.W / 2], ['cushion', params.L / 3, params.R]]) {
      ball.x = x;
      ball.y = y;
      renderBall(view, ball, mapping, table, lights, 0, true);
      const [value] = colours(getComputedStyle(view.shd).backgroundImage);
      add('Ball finish', 'Light falloff · ' + place, value,
        'Black multiply layer on a ball ' +
        (place === 'centre' ? 'at the centre.' : 'touching the long cushion a third of the way down the table.'),
        ['src/view/balls.js · lightBall · --dim', gameFile + ' · .table .ball .shd · --resin-loss'],
        {position:{x,y}, ballId:0});
    }
  } finally { host.remove(); }
}

function readScript(file, text, add) {
  for (const [i, line] of text.split('\n').entries()) {
    const source = file + ':' + (i + 1);
    if (line.includes('colors: {')) continue; // SETS read directly above.
    colours(line).forEach((value, j) => {
      const mask = file.endsWith('scene.js') || file.endsWith('balls.js') && line.includes('gradient(');
      if (special(add, value, source, mask)) return;
      if (file.endsWith('balls.js')) {
        add('Ball finish', j ? 'Number blur' : 'Spot blur', value,
          'As a ball spins quickly the markings sweep out translucent rings.', [source + ' · makeBallView']);
      } else if (file.endsWith('tray.js')) {
        add('Ball finish', 'Tray reflection', value,
          'Potted balls use a stationary highlight in the tray.', [source + ' · spc']);
      } else if (file.endsWith('overlay.js')) {
        add('Aim guides', j ? 'Object ball preview' : 'Cue ball preview', value,
          'The shot preview draws short dashes along the predicted path. Each segment also has 55% opacity.',
          [source + ' · buildOverlay']);
      }
    });
  }
}

// The palette and global search share the same source reads and light samples.
const inventories = new WeakMap();
export function colourInventory(game, manifest) {
  if (!inventories.has(game)) inventories.set(game, readInventory(game, manifest));
  return inventories.get(game);
}

// The same paint can serve different roles. Preserve each role, but fold
// repeated stops and matching selectors into one entry with all its sources.
async function readInventory(game, manifest) {
  const entries = new Map(), references = new Map();
  function add(group, name, value, usage, sources, extra = {}) {
    const key = [group, name, value].join('|');
    if (!entries.has(key)) entries.set(key, {group, name, value, usage, sources:[], ...extra});
    const entry = entries.get(key);
    entry.sources = [...new Set([...entry.sources, ...sources])];
  }
  function reference(token, location) {
    if (!references.has(token)) references.set(token, new Set());
    references.get(token).add(location);
  }
  const tokens = manifest.tokens.filter(t => t.group in tokenGroups);
  const values = new Map(tokens.map(t => [t.name, t.value]));
  const resolve = text => text.replace(variable, (match, name) => values.has(name) ? resolve(values.get(name)) : match);

  const paths = ['balls', 'icons', 'overlay', 'scene', 'tray'].map(id => 'src/view/' + id + '.js');
  const files = ['doc.html', 'icon.svg', ...paths];
  const [doc, icon, ...scripts] = await Promise.all(files.map(async file => {
    const response = await fetch('../' + file);
    if (!response.ok) throw new Error('Cannot read ' + file);
    return response.text();
  }));
  for (const [file, css] of await readShared()) readCss(css, file, add, reference, resolve);
  readCss(await readGame(), gameFile, add, reference, resolve);
  const writeup = new DOMParser().parseFromString(doc, 'text/html');
  for (const [root, file] of [[game, 'index.html'], [writeup, 'doc.html']]) {
    for (const el of root.querySelectorAll('[style]')) {
      readCss(el.localName + '{' + el.getAttribute('style') + '}', file + ' · inline', add, reference, resolve);
    }
    for (const el of root.querySelectorAll('svg [fill],svg [stroke]')) {
      for (const attr of ['fill', 'stroke']) {
        const value = el.getAttribute(attr);
        if (value && value !== 'none') {
          const source = file + ' · ' + el.localName + ' · ' + attr;
          if (!special(add, value, source)) add('Charts', el.localName, resolve(value), 'Inline SVG paint.', [source]);
        }
      }
    }
  }
  for (const [, property, value] of icon.matchAll(/(fill|stroke)="([^"]+)"/g)) {
    const match = tokens.find(t => t.value === value);
    add('Identity', 'App icon', value, 'The tile, keylines and two discs of the favicon.',
      ['icon.svg · ' + property, ...(match ? ['tokens.json · matches ' + match.name] : [])]);
  }
  for (const {name, value} of tokens) {
    for (const [, token] of value.matchAll(variable)) reference(token, 'tokens.json · ' + name);
  }
  for (const {name, value, role, group} of tokens) {
    const aliases = [...value.matchAll(variable)].map(([, token]) => 'tokens.json · via ' + token);
    const sources = ['tokens.json · ' + group + ' · ' + name, 'styles/foundations/tokens.css · :root,::backdrop · ' + name,
      ...aliases, ...(references.get(name) || [])];
    const ui = roles.get(name);
    if (ui) sources.unshift('Interface · ' + ui.label + ' · ' + ui.origin);
    if (name === '--accent') sources.push('src/view/scene.js · SETS.aramith.colors[1]');
    if (name === '--ivory') sources.push('src/view/scene.js · SETS.aramith.ivory');
    if (name === '--felt') sources.push(gameFile + ' · .table · --cloth-grain · feTurbulence');
    const usage = tokenNotes[name] || role.charAt(0).toUpperCase() + role.slice(1);
    for (const colour of colours(resolve(value))) {
      add(name === '--felt' ? 'Cloth' : tokenGroups[group], name, colour, usage, sources, {token:name, scene:ui?.scene});
    }
  }
  ballColours(game, add);
  scripts.forEach((text, i) => readScript(paths[i], text, add));
  await lighting(add, game);
  // A gradient can have several colours with the same name. Number those
  // stops within the role so adding a different paint preserves the link.
  const used = new Set();
  for (const item of entries.values()) {
    const label = item.token?.slice(2) || item.group + '-' + item.name;
    const stem = 'paint-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
    item.id = stem;
    for (let i = 2; used.has(item.id); i++) item.id = stem + '-' + i;
    used.add(item.id);
  }
  return [...entries.values()];
}
