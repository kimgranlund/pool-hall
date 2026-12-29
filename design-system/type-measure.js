import { gameFrame, states, runState } from './moments.js';
import { setupType } from './type-setup.js';
import { playType } from './type-play.js';

// The write-up is a page of its own (doc.html). Show it below the isolated play frame.
const recipes = new Map(states.map(s => [s.id, s]));
recipes.set('article', {
  id: 'article', label: 'How Pool Hall works', target: '#overview',
  async run(ctx) {
    await recipes.get('play-standard').run(ctx);
    const response = await fetch('../doc.html');
    if (!response.ok) throw new Error('Missing write-up');
    const host = ctx.doc.createElement('div');
    host.id = 'writeup';
    host.append(...new DOMParser().parseFromString(await response.text(), 'text/html').querySelectorAll('main > *'));
    ctx.doc.body.append(host);
    for (const details of host.querySelectorAll('details')) details.open = true;
  }
});

// The link shows with the welcome card, and player mode hides it.
recipes.set('welcome-link', { ...recipes.get('welcome'), id: 'welcome-link', standard: true });

export const articleExample = recipes.get('article');

const article = [
  ['Section title', '#overview'], ['Introduction', '.verdict'], ['Takeaway', '.take'],
  ['Paragraph', '.doc > p:not([class])'], ['Emphasis', '.doc p > b'], ['Section tab', '.toc a'],
  ['Subheading', '.doc h3'], ['Subheading tag', '.doc h3 .tag'], ['Topic', '.doc h4'],
  ['Topic tag', '.doc h4 .tag'], ['Key figure', '.glance b'], ['Figure label', '.glance div > span'],
  ['Step heading', '.steps b'], ['Step body', '.steps li'], ['Open question', '.callout b'],
  ['Notes summary', '.notes summary'], ['Source', '.srcs li'], ['Footer', 'footer'],
  ['Table caption', '.doc caption'], ['Column heading', '.doc th'], ['Table cell', '.doc td'],
  ['Numeric cell', '.doc td.n'], ['Body subscript', '.doc p > sub'], ['Cell subscript', '.doc td:not(.n) > sub'],
  ['Numeric exponent', '.doc td.n > sup'], ['Diagram title', '.fig text.b'],
  ['Diagram annotation', '.fig g.s > text'], ['Diagram label', '.fig text.s'],
  ['Diagram subscript', '.fig tspan[font-size]'], ['Diagram caption', '.fig figcaption'],
  ['Code block', '.doc pre'], ['Inline code', '.doc p:not(.take) > code'],
  ['Lead code', '.take code'], ['Table code', '.doc td code'], ['Caption code', '.doc caption code'],
  ['Figure code', '.glance span code'], ['Code subscript', '.doc p:not(.take) code sub'],
  ['Lead subscript', '.take code sub']
].map(([name, selector]) => ['Write-up', name, 'article', selector]);

export const roles = [...setupType, ...playType, ...article].map(([group, name, id, selector, pseudo]) =>
  ({ group, name, example: recipes.get(id), selector, pseudo,
    id: 'role-' + (group + '-' + name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '') }));

const properties = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'lineHeight',
  'letterSpacing', 'wordSpacing', 'fontVariantNumeric', 'textTransform', 'fontFeatureSettings', 'fontKerning'];

export function target(doc, role) {
  const element = doc.querySelector(role.selector);
  if (!element?.getClientRects().length || !element.checkVisibility({ visibilityProperty: true })) return;
  if (doc.defaultView.getComputedStyle(element).clipPath === 'inset(50%)') return;
  if (role.pseudo === '::after') element.dataset.look = 'hover';
  const css = doc.defaultView.getComputedStyle(element, role.pseudo);
  if (role.pseudo && ['none', 'normal'].includes(css.content)) return;
  return element;
}

function readText(el, pseudo, css) {
  if (pseudo) return css.content.startsWith('attr(') ? el.ariaLabel : css.content.slice(1, -1);
  if (el.selectedOptions) return el.selectedOptions[0].text;
  if (el.localName === 'textarea') return el.value.split('\n')[0];
  if (el.closest('#writeup') && !el.matches('h3,h4,.steps li')) return el.textContent.trim().replace(/\s+/g, ' ').slice(0, 180);
  const text = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data.trim()).join(' ').trim();
  return (text || el.textContent).trim().replace(/\s+/g, ' ').slice(0, 180);
}

function measure(doc, role, probe) {
  const el = target(doc, role);
  if (!el) return null;
  const css = doc.defaultView.getComputedStyle(el, role.pseudo);
  const text = readText(el, role.pseudo, css);
  if (!text) return null;
  const style = Object.fromEntries(properties.map(key => [key, css[key]]));
  let height = css.lineHeight;
  if (height === 'normal') {
    Object.assign(probe.style, style);
    height = probe.getBoundingClientRect().height + 'px';
  }
  const parent = doc.defaultView.getComputedStyle(role.pseudo ? el : el.parentElement);
  return { text, style, height, family: css.fontFamily.split(',')[0].replace(/["']/g, ''),
    padding: css.padding, margin: css.margin, gap: parent.gap, align: css.textAlign };
}

// Only one temporary pair runs at a time. Keep values, never nodes or live CSS declarations.
async function sample(example, phone, batch, tokens) {
  const { frame } = gameFrame({ ...example, specimen: true }, phone);
  frame.className = 'type-source';
  frame.inert = true;
  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Game frame timed out')), 15000);
      frame.addEventListener('table-ready', resolve, { once: true });
      document.body.append(frame);
    });
    const doc = frame.contentDocument;
    await runState(frame, phone, example);
    // Flush the new state's font requests before awaiting its FontFaceSet.
    doc.body.getBoundingClientRect();
    await doc.fonts.ready;
    const probe = doc.createElement('div');
    probe.style.position = 'absolute';
    probe.textContent = 'Ag';
    doc.body.append(probe);
    const sizes = tokens.filter(t => !t.sizes).map(({ name }) => {
      probe.style.fontSize = 'var(' + name + ')';
      return doc.defaultView.getComputedStyle(probe).fontSize;
    });
    return { sizes, samples: batch.map(role => measure(doc, role, probe)) };
  } finally {
    clearTimeout(timer);
    frame.remove();
  }
}

export async function measurePair(batch, tokens) {
  const pair = await Promise.all([false, true].map(phone => sample(batch[0].example, phone, batch, tokens)));
  batch.forEach((role, i) => {
    role.pair = pair.map(device => device.samples[i]);
    role.changed = JSON.stringify(role.pair[0]?.style) !== JSON.stringify(role.pair[1]?.style);
  });
  tokens.forEach((token, i) => token.sizes ??= pair.map(device => device.sizes[i]));
}
