// Run the entire directory against the real game in both device frames.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';

const server = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({viewport: {width: 1440, height: 1080}});
const errors = [];
page.on('pageerror', e => { console.error(e.message); errors.push(e.message); });
try {
  const root = server.url + 'design-system/';
  await page.goto(root + '#product');
  const controls = 'button,select,input,textarea,[role=slider]';
  const game = page.frameLocator('#live');
  await game.locator('body[data-ready]').waitFor();
  const expected = await game.locator(controls).evaluateAll(els => els.map(el => el.id).filter(Boolean));

  // Keep the signatures after leaving Typography for the live game states.
  await page.goto(root + 'typography.html#typography');
  await page.waitForSelector('#typeproof[data-ready]', { timeout: 60000 });
  await page.selectOption('#type-surface', '');
  const keys = ['fontFamily','fontWeight','fontSize','fontStretch','fontStyle','lineHeight',
    'letterSpacing','wordSpacing','fontVariantNumeric','textTransform'];
  const samples = await page.evaluate(keys => [0, 1].map(i =>
    [...document.querySelectorAll('#typeproof button')].flatMap(row => {
      const sample = row.querySelectorAll('.type-cell')[i].querySelector('.type-text');
      if (!sample) return [];
      const style = getComputedStyle(sample);
      return [keys.map(key => style[key]).join(' ')];
    })), keys);

  await page.goto(root + 'patterns.html#moments');
  await page.waitForSelector('#moment option', { state: 'attached', timeout: 8000 });
  const ids = await page.locator('#moment option').evaluateAll(opts => opts.map(o => o.value));
  assert.equal(new Set(ids).size, ids.length);
  console.log(ids.length + ' states');
  const missing = new Map();
  const audit = await page.evaluateHandle(({keys,samples}) => {
    const sets = samples.map(list => new Set(list));
    return () => [...document.querySelectorAll('#moment-host iframe')].flatMap((f,i) => {
      const win = f.contentWindow;
      return [...f.contentDocument.querySelectorAll('body *')].flatMap(el => {
        if (!el.matches('select,textarea') && ![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return [];
        if (!el.getClientRects().length || !el.checkVisibility({visibilityProperty:true})) return [];
        const style = win.getComputedStyle(el);
        if (style.clipPath === 'inset(50%)' || el.matches('.num')) return [];
        const key = keys.map(k => style[k]).join(' ');
        return sets[i].has(key) ? [] : [[i + ' ' + key, el.id || el.className || el.localName]];
      });
    });
  }, {keys,samples});
  // Check the controls in the positions that need them. Being present in an
  // unrelated state cannot prove an action is available at the right moment.
  const required = {
    'setup-eight': '[data-opp=human] input:checked',
    'setup-one': '[data-len="-1"][aria-disabled=true]',
    'setup-bank': '[data-len="1"][aria-disabled=true]',
    'log-manual': '#retrylog',
    'view-sound': '#teststrike:enabled',
    'aim-place': '#placecue',
    'aim-call': '#callball',
    'spin-draw-2': '[data-quick=draw][aria-pressed=true]',
    'spin-angle-limit': '#raisecue:disabled',
    'power-medium': '#shoot:enabled',
    'replay-seek-500': '[data-skip=ArrowRight]',
    'ref-jumped': '.ball[data-id="2"][data-returned]',
    'result': '#endnext span'
  };
  const seen = new Set();
  for (const id of ids) {
    await page.selectOption('#moment', id);
    await page.waitForFunction(id => document.querySelectorAll('#moment-host [data-ready="'+id+'"], #moment-host [data-error]').length === 2, id, { timeout: 15000 });
    const rendered = await page.evaluate(q => [...document.querySelectorAll('#moment-host iframe')].flatMap(f =>
      [...f.contentDocument.querySelectorAll(q)].filter(el => el.checkVisibility({ visibilityProperty: true })).map(el => el.id)), controls);
    for (const key of rendered) seen.add(key);
    for (const [key, label] of await audit.evaluate(run => run())) {
      if (!missing.has(key)) missing.set(key, [label, id]);
    }
    const failures = await page.evaluate(selector => [...document.querySelectorAll('#moment-host article')].flatMap(article => {
      const f = article.querySelector('iframe'), win = f.contentWindow;
      const phone = article.dataset.device === 'phone', issues = [];
      if (selector && !f.contentDocument.querySelector(selector)?.checkVisibility({ visibilityProperty: true })) {
        issues.push('missing ' + selector);
      }
      if (article.dataset.error) issues.push(article.querySelector('[role=status]').textContent);
      if (win.innerWidth !== (phone ? 390 : 1280) || win.innerHeight !== (phone ? 844 : 800)) issues.push('viewport');
      if (win.matchMedia('(pointer:coarse)').matches !== phone) issues.push('pointer');
      if (article.scrollWidth > article.clientWidth + 1) issues.push('guide overflow');
      return issues.map(s => article.dataset.device + ' ' + s);
    }), required[id]);
    if (failures.length) { console.error(id, failures); errors.push(id); }
    if (ids.indexOf(id) % 20 === 0) console.log(id);
  }
  assert.deepEqual([...missing], [], 'Unrepresented game typography');
  assert.ok(expected.length > 40);
  assert.deepEqual(expected.filter(id => !seen.has(id)), [], 'Unseen game controls');
  console.log(expected.length + ' named game controls covered');
  assert.deepEqual(errors, []);
  console.log(2 * ids.length + ' game views passed');
} finally { await browser.close(); await server.close(); }
