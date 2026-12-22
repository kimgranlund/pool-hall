// The family specimens are independent of the two playable layouts below.
const faces = [
  {
    id: 'display', name: 'Archivo', author: 'Omnibus-Type',
    project: 'https://github.com/Omnibus-Type/Archivo',
    source: 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..800&display=swap',
    range: [500, 800, 50], weight: 800,
    use: 'Scores and headings',
    note: 'Narrow the digits to keep both players in view. Set scores at 800, subheadings at 700 and readouts at 600.',
    examples: ['#endtitle', '#pwv']
  },
  {
    id: 'ui', name: 'Inter', author: 'Rasmus Andersson',
    project: 'https://rsms.me/inter/',
    source: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap',
    range: [400, 600, 200], weight: 400,
    use: 'Controls and instructions',
    note: 'Use 400 for the referee and lessons. Give action labels 600 so they stand out beside longer instructions.',
    examples: ['#obwline', '#endnext']
  },
  {
    id: 'mono', name: 'Paper Mono', author: 'Guido Ferreyra, Vladyslav Moroz and Paper Design',
    project: 'https://github.com/paper-design/paper-mono',
    source: 'https://cdn.jsdelivr.net/gh/paper-design/paper-mono@v1.000/fonts/webfonts/PaperMono%5Bwght%5D.woff2',
    range: [100, 800, 50], weight: 400,
    use: 'Code and game log',
    note: 'Keep code at 400. Every character takes one cell, so a pair of shot records is easy to scan line by line.',
    examples: ['.doc p:not(.take) > code', '#logtext']
  }
];

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function svg(tag, attrs, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text) el.textContent = text;
  return el;
}

// Anchor the rules to ink in the rendered font. In some faces the top of
// the h and the top of the H coincide. Fan out only the ends by the labels.
function anatomy(chart, face) {
  const ctx = document.createElement('canvas').getContext('2d');
  const letters = 'Hhxp';
  const sample = svg('text', { x: 0 }, letters);
  const guides = svg('g', { class: 'face-guides' });
  chart.append(sample, guides);
  function draw() {
    const width = chart.clientWidth;
    if (!width) return;
    const style = getComputedStyle(sample);
    ctx.font = style.fontWeight + ' 1000px ' + style.fontFamily;
    const end = width - 86;
    const em = Math.min(105, (end - 12) / Math.max(2.7, ctx.measureText(letters).width / 1000));
    sample.setAttribute('font-size', em);
    const base = 96;
    const top = char => base - ctx.measureText(char).actualBoundingBoxAscent * em / 1000;
    sample.setAttribute('y', base);
    const rules = [
      ['Ascender', top('h')], ['Cap height', top('H')], ['x-height', top('x')],
      ['Baseline', base], ['Descender', base + ctx.measureText('p').actualBoundingBoxDescent * em / 1000]
    ].sort((a, b) => a[1] - b[1]);
    guides.replaceChildren();
    for (const [index, [label, y]] of rules.entries()) {
      const labelY = [16, 32, 48, base, base + 20][index];
      const line = svg('path', { d: 'M0 ' + y + 'H' + end + 'l12 ' + (labelY - y) + 'h6' });
      const text = svg('text', { x: end + 24, y: labelY, 'dominant-baseline': 'central' }, label);
      const pair = svg('g', { class: label === 'Baseline' ? 'face-base' : '' });
      pair.append(line, text);
      guides.append(pair);
    }
  }
  chart.setAttribute('aria-label', face.name + ' · ' + letters);
  new ResizeObserver(draw).observe(chart);
  document.fonts.ready.then(draw);
  document.fonts.addEventListener('loadingdone', draw);
  return draw;
}

function specimen(face) {
  const column = node('article', '', 'face-study');
  column.id = 'face-' + face.id;
  column.style.setProperty('--specimen-family', 'var(--font-' + face.id + ')');
  const heading = node('div', '', 'face-title');
  const [min, max, step] = face.range;
  heading.append(node('h4', face.name), node('span', min + (step === 200 ? ' · ' : '–') + max));
  const slider = node('input');
  Object.assign(slider, { type: 'range', min, max, step, value: face.weight });
  slider.setAttribute('aria-label', face.name + ' specimen weight');
  const weight = node('output');
  const controls = node('label', 'Weight', 'face-weight');
  controls.append(slider, weight);
  const chart = svg('svg', { role: 'img', class: 'face-chart' });
  const alphabet = node('div', '', 'face-alphabet');
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    alphabet.append(node('span', letter + letter.toLowerCase()));
  }
  const marks = node('div', '0123456789   ¼ ½ ¾  ° %  + − ×', 'face-marks');
  const stack = getComputedStyle(document.documentElement).getPropertyValue('--font-' + face.id).trim();
  const detail = node('div', '', 'face-detail');
  detail.append(node('b', face.use), node('p', face.note));
  for (const selector of face.examples) {
    const example = node('button', 'Reading example…', 'face-example');
    example.disabled = true;
    example.dataset.selector = selector;
    example.setAttribute('aria-haspopup', 'dialog');
    detail.append(example);
  }
  const source = node('div', '', 'face-source');
  source.append(node('code', stack.replaceAll(',', ', ')), node('div', 'By ' + face.author));
  for (const [text, href] of [['Project', face.project], ['Font source', face.source]]) {
    const link = node('a', text + ' ↗');
    link.href = href;
    link.setAttribute('aria-label', face.name + ' ' + text);
    source.append(link);
  }
  column.append(heading, controls, chart, alphabet, marks, detail, source);
  const draw = anatomy(chart, face);
  slider.oninput = () => {
    weight.value = slider.value;
    column.style.setProperty('--specimen-weight', slider.value);
    draw();
  };
  slider.oninput();
  return column;
}

export function typeFaces() {
  const host = document.getElementById('type-faces');
  const control = node('label', '', 'face-switch');
  const toggle = node('input');
  toggle.type = 'checkbox';
  toggle.checked = true;
  toggle.onchange = () => host.classList.toggle('hide-guides', !toggle.checked);
  control.append(toggle, 'Anatomy guides');
  const tools = node('div', '', 'face-tools');
  tools.append(node('h3', 'Font families'), control);
  host.replaceChildren(tools, ...faces.map(specimen));
}
