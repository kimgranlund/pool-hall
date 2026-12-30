// Run the entire directory against the real game in both device frames.
import assert from 'node:assert/strict';
import { changes } from './dialog-review.js';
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

  // The dialog collection is a view of the existing recipes. Verify the
  // subset against the panels that actually render during the full pass.
  await page.goto(root + 'patterns.html#dialogs');
  await page.waitForSelector('#moment-host [data-ready=welcome]');
  const dialogIds = await page.locator('#moment option').evaluateAll(opts => opts.map(o => o.value));
  assert.equal(dialogIds.length, 83);
  assert.equal(await page.locator('#state-list a[href^="#dialog-"]').count(), dialogIds.length);
  await page.click('#prev-state');
  assert.equal(await page.inputValue('#moment'), 'result-lineup');
  await page.click('#next-state');
  assert.equal(await page.inputValue('#moment'), 'welcome');
  assert.equal(changes.length, 13);
  const flagged = new Set(changes.flatMap(f => f.ids.split(' ')));
  const marked = await page.locator('#moment option').evaluateAll(opts =>
    opts.filter(o => o.textContent.endsWith(' · Updated')).map(o => o.value));
  assert.equal(flagged.size, 43);
  assert.deepEqual(new Set(marked), flagged, 'Every change maps to a dialog');
  assert.equal(await page.locator('#state-list a span').count(), flagged.size);
  await page.click('#review-count');
  await page.locator('#finding-links a').first().click();
  assert.equal(await page.inputValue('#moment'), changes[0].ids.split(' ')[0]);
  assert.ok((await page.innerText('#moment-findings details[open]')).includes(changes[0].check));
  await page.click('#dialogs a[href="#moments"]');
  await page.waitForSelector('#moment option[value=play-running]', { state:'attached' });
  assert.equal(await page.isVisible('#dialog-review'), false);
  assert.equal(await page.locator('#moment-findings details, #state-list a span').count(), 0);
  const renderedDialogs = [];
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
    'lesson-miss': '[data-ob=showme]:not([hidden])',
    'lesson-list': '#lessonlist[open] #lessonsall',
    'record-page': '#recordpage[open] #recordagainst',
    'photo-pick': '.layoutmark[aria-pressed=true]',
    'view-sound': '#teststrike:enabled',
    'aim-place': '#placecue',
    'aim-call': '#callball',
    'spin-draw-2': '[data-quick=draw][aria-pressed=true]',
    'spin-angle-limit': '#raisecue:disabled',
    'power-medium': '#shoot:enabled',
    'replay-seek-500': '[data-skip=ArrowRight]',
    'ref-jumped': '.ball[data-id="2"][data-returned]',
    'result': '#statvalues th[scope=row]'
  };
  const seen = new Set();
  for (const id of ids) {
    await page.selectOption('#moment', id);
    await page.waitForFunction(id => document.querySelectorAll('#moment-host [data-ready="'+id+'"], #moment-host [data-error]').length === 2, id, { timeout: 15000 });
    const panels = await page.locator('#moment-host iframe').evaluateAll(frames => frames.map(frame =>
      [...frame.contentDocument.querySelectorAll('dialog,[role=dialog],#obcall,#endshow,#choiceshow')]
        .find(el => el.getClientRects().length && el.checkVisibility({ visibilityProperty:true }))?.id || ''));
    if (panels.some(Boolean)) {
      renderedDialogs.push(id);
      assert.equal(panels[0], panels[1], id + ' must present the same dialog on both devices');
    }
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
    if (id === 'lesson-list') {
      // The Lessons picker opens above Play. Back must leave Play in place.
      for (const device of ['desktop', 'phone']) {
        const live = page.frameLocator(`#moment-host [data-device="${device}"] iframe`);
        const list = live.locator('#lessonlist[open]');
        await list.waitFor();
        assert.equal(await list.locator('[data-start-lesson]:visible').count(), 6);
        const options = page.locator(`#moment-host [data-device=${device}] .probe select option`);
        const names = await options.allTextContents();
        assert.ok(names.includes('Start Aim'), 'Inspect Lessons above Play');
        assert.ok(!names.includes('Done'), 'Ignore covered Settings controls');
        await list.locator('#lessonsback').click();
        await live.locator('#settings[open] #tab-play[aria-selected=true]').waitFor();
      }
    }
    if (id === 'result') {
      // Only a short landscape phone folds the stats in a disclosure.
      const phone = page.locator('#moment-host [data-device=phone]');
      const live = phone.frameLocator('iframe');
      await phone.locator('.review-rotate').click();
      const fold = live.locator('summary#statfold').filter({ hasText:/^Match stats$/ });
      await fold.click();
      seen.add(await fold.getAttribute('id'));
      await live.locator('#statvalues').waitFor();
      await phone.locator('.review-resize').click();
      assert.equal(await phone.locator('iframe').evaluate(f => f.contentWindow.innerHeight), 320);
      await phone.locator('.review-rotate').click();
      assert.equal(await fold.isVisible(), false);
    }
    if (ids.indexOf(id) % 20 === 0) console.log(id);
  }
  assert.deepEqual(renderedDialogs, dialogIds, 'Dialog moments match the game panels');
  assert.deepEqual([...missing], [], 'Unrepresented game typography');
  assert.ok(expected.length > 40);
  assert.deepEqual(expected.filter(id => !seen.has(id)), [], 'Unseen game controls');
  console.log(expected.length + ' named game controls covered');
  assert.deepEqual(errors, []);
  console.log(2 * ids.length + ' game views passed');
} finally { await browser.close(); await server.close(); }
