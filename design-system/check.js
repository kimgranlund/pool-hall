// Run separately from the game suite. Every check gets a fresh browser context.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { components, componentIndex } from './component-library.js';
import { soundCheck } from './sound-check.js';
import { interactionCheck } from './interaction-check.js';
import { roles } from './ui-palette.js';
import { roles as typeRoles } from './type-measure.js';
import { library } from './icon-library.js';
import { icons } from '../src/view/icons.js';
import { chromium } from 'playwright';
import { serve } from '../tests/browser/serve.js';

const manifest = JSON.parse(await readFile(new URL('../tokens.json', import.meta.url)));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const server = await serve();
const errors = [];
try {
  for (const [width, height, touch] of [[1280, 900, false], [390, 844, true], [320, 640, true]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch,
      reducedMotion: touch ? 'reduce' : 'no-preference' });
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => { console.error(e); errors.push(e.message); });
    await page.addInitScript(() => {
      if (window === window.top) localStorage.setItem('poolhall.sound', '{"on":true,"volume":0.25}');
    });
    await navigationCheck(page, touch);
    await architectureCheck(page);
    await visit(page, '#brand');
    await visit(page, '#product');
    const table = page.frameLocator('#live');
    await table.locator('.ball[data-id="0"]').waitFor();
    await page.locator('#state:not(:empty)').waitFor();
    assert.ok(await page.evaluate(() => [...document.images].every(i => i.naturalWidth > 0)));
    const type = mark => {
      const css = mark.ownerDocument.defaultView.getComputedStyle(mark);
      return [css.fontFamily, css.fontSize, css.fontStretch, css.fontWeight];
    };
    assert.deepEqual(await page.locator('#identity .wordmark').evaluate(type),
      await table.locator('#obwelcome .wordmark').evaluate(type));
    assert.equal(await table.locator('#sound').isChecked(), false);
    const spin = table.locator('#spinbtn');
    if (touch) {
      await table.locator('.game[data-bleed]').waitFor();
      await page.locator('#live').evaluate(el => el.scrollIntoView({ block: 'center' }));
      const cue = await table.locator('.ball[data-id="0"]').boundingBox();
      await page.touchscreen.tap(cue.x + cue.width / 2, cue.y + cue.height / 2);
      await table.locator('.game[data-face="open"]').waitFor();
    } else {
      assert.equal(await spin.getAttribute('aria-pressed'), 'false');
      assert.equal(await spin.evaluate(b => b.offsetHeight), 48);
      await spin.press('Enter');
      assert.equal(await spin.getAttribute('aria-pressed'), 'true');
    }
    await page.getByText('Spin open', { exact: true }).waitFor();
    await table.locator('#angle').waitFor();
    await table.locator('#table').press('m');
    assert.equal(await table.locator('#sound').isChecked(), true);
    await page.locator('#reset').click();
    await page.getByText('Spin closed', { exact: true }).waitFor();
    assert.equal(await table.locator('#sound').isChecked(), false);
    assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), { 'poolhall.sound': '{"on":true,"volume":0.25}' });
    await coverageCheck(page);
    if (width !== 320) await shotCheck(page, !touch, touch ? 'scratch' : 'pot');
    await tokenCheck(page);
    await visit(page, 'patterns.html#components');
    if (width !== 320) await interfaceCheck(page);
    const states = await componentCheck(page);
    await glassCheck(page, touch);
    await visit(page, 'iconography.html#iconography');
    await iconCheck(page, states);
    await visit(page, 'typography.html#typography');
    await typographyCheck(page);
    await visit(page, 'colours.html#colours');
    await uiColourCheck(page,touch);
    await colourCheck(page);
    await visit(page, 'materials.html#materials');
    if (width !== 320) {
      await materialsCheck(page);
      assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), { 'poolhall.sound': '{"on":true,"volume":0.25}' });
    }
    await materialPlayCheck(page, touch);
    await visit(page, 'sound.html#sound');
    await soundCheck(page);
    await visit(page, 'interaction.html#interaction');
    await interactionCheck(page);
    assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), { 'poolhall.sound': '{"on":true,"volume":0.25}' });
    await visit(page, 'patterns.html#components');
    await standaloneCheck(page, touch);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width + ' × ' + height + ' passed');
  }
} finally { await browser.close(); await server.close(); }

async function navigationCheck(page, touch) {
  const base = server.url + 'design-system/';
  await page.goto(base + '?width=phone#component-checks');
  await page.waitForURL(base + 'patterns.html?width=phone#components');
  await page.waitForSelector('body[data-guide-ready]');
  if (touch) await page.locator('#guide-menu').tap();
  const nav = page.locator('.guide-chapters');
  assert.equal(await nav.locator('[aria-current=page]').innerText(), 'Patterns');
  assert.equal(await nav.locator('a').count(), 12);
  await nav.getByText('Components', { exact:true }).click();
  await page.waitForSelector('body[data-page=components][data-guide-ready]');
  if (touch) await page.locator('#guide-search').tap();
  else await page.keyboard.press('/');
  const field = page.locator('#guide-finder input');
  await field.fill('Geometry guidelines');
  await page.locator('#guide-results a[href="components.html#scale"]').waitFor();
  await field.fill('--ivory');
  await page.locator('#guide-results a[aria-selected=true][href="foundations.html#token-ivory"]').waitFor();
  if (touch) await page.locator('#guide-results a').first().tap();
  else await field.press('Enter');
  await page.waitForURL(base + 'foundations.html#token-ivory');
  await page.waitForSelector('#token-ivory');
  assert.ok(await page.locator('#token-ivory').evaluate(el => el.closest('details').open));
  assert.equal(await page.locator('iframe').count(), 0);
  await page.keyboard.press('Control+k');
  await field.waitFor();
  await field.press('ArrowDown');
  assert.equal(await field.getAttribute('aria-activedescendant'), 'guide-result-1');
  await field.press('Escape');
  await field.waitFor({ state:'hidden' });
}

async function architectureCheck(page) {
  await page.locator('#foundation-links a[href="architecture.html"]').click();
  await page.waitForSelector('body[data-page=architecture][data-guide-ready]');
  assert.equal(await page.locator('#audit-owners details').count(), Object.keys(componentIndex).length);
  assert.equal(await page.locator('#audit-layers li').count(), 9);
  assert.equal(await page.locator('#audit-chart .audit__band').count(), 12);
  await page.locator('#audit-chart .audit__band').nth(3).click();
  await page.waitForSelector('body[data-guide-ready]');
  assert.equal(await page.inputValue('#audit-file'), 'game');
  assert.equal(await page.inputValue('#audit-filter'), 'band3');
  const head = page.locator('#audit-list summary').first();
  const top = await head.innerText();
  await page.click('#audit-next');
  assert.notEqual(await head.innerText(), top);
  await page.click('#audit-prev');
  assert.equal(await head.innerText(), top);
  await page.selectOption('#audit-file','shared');
  await page.selectOption('#audit-filter','Switch');
  await page.fill('#audit-query','background');
  await head.click();
  assert.match(await page.locator('#audit-list details[open] pre').innerText(), /background/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),0);
  await page.click('#audit-reset');
  await page.selectOption('#audit-filter','duplicates');
  await head.click();
  assert.match(await page.locator('#audit-list details[open]').innerText(), /Same declarations/);
  await page.click('#audit-reset');
  await page.fill('#audit-query','--control-h');
  await page.reload();
  await page.waitForSelector('body[data-guide-ready]');
  assert.equal(await page.inputValue('#audit-query'),'--control-h');
  await head.click();
  assert.match(await page.locator('#audit-list details[open] pre').innerText(), /--control-h/);
  await page.fill('#audit-query','this-control-does-not-exist');
  assert.equal(await page.locator('#audit-list summary').count(),0);
  assert.ok(await page.locator('#audit-pager').isHidden());
}

async function visit(page, path) {
  await page.goto(server.url + 'design-system/' + path);
  await page.waitForSelector('body[data-guide-ready]');
  const id = path.split('#')[1];
  assert.equal(await page.evaluate(() => location.hash), '#' + id);
  await page.locator('#' + id).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, id);
}

async function tokenCheck(page) {
  // Snapshot the production values before leaving the overview and its game.
  const values = await page.frameLocator('#live').locator('html').evaluate((root, tokens) => {
    const styles = getComputedStyle(root);
    return Object.fromEntries(tokens.map(({name}) => [name,styles.getPropertyValue(name)]));
  }, manifest.tokens);
  await visit(page, 'foundations.html#tokens');
  await page.locator('#tokens details').evaluateAll(groups => groups.forEach(g => g.open = true));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),0);
  const inventory = await page.evaluate(values => {
    const guide = getComputedStyle(document.documentElement);
    return [...document.querySelectorAll('#tokens [data-token]')].map(row => {
      const name = row.dataset.token;
      return [row.parentElement.id, name, row.lastElementChild.textContent,
        !!values[name] && values[name] === guide.getPropertyValue(name)];
    });
  }, values);
  assert.deepEqual(inventory, manifest.groups.flatMap(g => manifest.tokens.filter(t => t.group === g.id)
    .map(t => ['tokens-' + g.id, t.name, t.value, true])));
}

async function glassCheck(page, touch) {
  await page.locator('#components a[href="playground.html#glass"]').click();
  const host = page.locator('#glass-host');
  const ready = id => page.waitForFunction(scene =>
    document.querySelectorAll('#glass-host article[data-ready="' + scene + '"]').length === 2, id);
  await ready('welcome');
  // Both cards translate into place. Compare their settled geometry.
  await host.locator('iframe').evaluateAll(frames => Promise.all(frames.flatMap(frame =>
    frame.contentDocument.querySelector('#obwelcome').getAnimations().map(a => a.finished))));
  const pair = await host.locator('iframe').evaluateAll(frames => frames.map(frame => {
    const win = frame.contentWindow, doc = frame.contentDocument;
    const button = doc.querySelector('#obwelcome button.primary');
    const {x,y,width,height} = button.getBoundingClientRect();
    return {
      viewport:[win.innerWidth,win.innerHeight], box:[x,y,width,height],
      rack:win.__pool.controller.snapshot().balls,
      filter:win.getComputedStyle(doc.querySelector('#obwelcome')).backdropFilter,
      left:frame.getBoundingClientRect().left
    };
  }));
  assert.equal(pair.length,2);
  assert.ok(pair[0].left < pair[1].left);
  assert.deepEqual(pair[0].viewport,touch ? [390,844] : [1280,800]);
  assert.deepEqual(pair[0].viewport,pair[1].viewport);
  assert.deepEqual(pair[0].box,pair[1].box);
  assert.deepEqual(pair[0].rack,pair[1].rack);
  assert.equal(pair[0].filter,'none');
  assert.match(pair[1].filter,/url\(/);
  await page.selectOption('#glass-scene','setup');
  await ready('setup');
  const current = host.locator('iframe').first().contentFrame();
  const glass = host.locator('iframe').last().contentFrame();
  await host.evaluate(node => node.scrollIntoView({ block:'center' }));
  await glass.locator('[data-len="1"]').click();
  await glass.locator('#oblenv').filter({ hasText:'Race to 5' }).waitFor();
  assert.equal(await current.locator('#oblenv').innerText(),'Race to 3');
  await page.click('#glass-reset');
  await ready('setup');
  assert.equal(await glass.locator('#oblenv').innerText(),'Race to 3');
  await page.click('#glass-scale [data-zoom=actual]');
  assert.ok(await host.locator('iframe').evaluateAll(nodes => nodes.every(n => n.style.transform === 'scale(1)')));
  await page.click('#glass-devices [data-view=' + (touch ? 'desktop' : 'phone') + ']');
  await page.selectOption('#glass-scene','play-more');
  await ready('play-more');
  assert.ok(await glass.locator(touch ? '#gamebar' : '#moremenu:popover-open').evaluate(n =>
    getComputedStyle(n).backdropFilter.includes('url(')));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),0);
}

async function standaloneCheck(page, touch) {
  await page.locator('#components a[href="components.html"]').click();
  await page.locator('#catalog .example').first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const names = await page.locator('.component h2 a').allTextContents();
  assert.deepEqual(names.sort(), Object.keys(componentIndex).sort());
  assert.deepEqual(await page.locator('.component').evaluateAll(sections =>
    sections.filter(s => !s.querySelector('.variants .ui-' + (s.id === 'segmented-control' ? 'segmented' : s.id))).map(s => s.id)),[]);
  assert.equal(await page.locator('.variant').count(),75);
  assert.equal(await page.locator('.example').count(),519);
  await page.evaluate(() => { location.hash = 'findings'; });
  await page.locator('#scale[open]').waitFor();
  assert.equal(new URL(page.url()).hash,'#scale');
  const examples = page.locator('#scale .geometry-examples a');
  assert.deepEqual(await examples.evaluateAll(links => links.map(link =>
    document.querySelector(link.hash).closest('.component').id)),
    ['input','text-area','dialog','callout','scoreboard','play-area']);
  await page.locator('#scale summary').click();
  await page.evaluate(() => { location.hash = 'review-actions'; });
  await page.waitForURL('**/components.html#menu-actions');
  await page.locator('#menu .restore-one').click();
  // Compare the same live elements with and without material paint. This
  // catches border or padding changes without depending on a particular font.
  assert.ok(await page.evaluate(() => {
    const root = document.documentElement;
    const boxes = () => JSON.stringify([...document.querySelectorAll('.stage, .stage *')].map(node => {
      const {x,y,width,height} = node.getBoundingClientRect();
      return [x,y,width,height];
    }));
    const painted = boxes();
    delete root.dataset.material;
    const flat = boxes();
    root.dataset.material = 'glass';
    return painted === flat;
  }));
  const steps = page.locator('#stepper .ui-stepper');
  assert.equal(await steps.count(),35);
  const stepSizes = () => steps.evaluateAll(rows => rows.map(row => [row.offsetWidth,row.offsetHeight]));
  const solidSteps = await stepSizes();
  const tightFocus = steps.locator(':scope:not([data-variant=value]) > [data-look=focus]');
  assert.equal(await tightFocus.count(),4);
  assert.ok(await tightFocus.evaluateAll(buttons => buttons.every(b => {
    const ring = getComputedStyle(b), group = getComputedStyle(b.parentElement);
    return ring.outlineWidth === '3px' &&
      parseFloat(ring.outlineOffset) + parseFloat(ring.outlineWidth) < parseFloat(group.columnGap);
  })));
  const editors = page.locator('#text-area textarea');
  assert.equal(await editors.count(),11);
  assert.ok(await editors.evaluateAll(fields => fields.every(field => {
    const css = getComputedStyle(field);
    return css.minHeight === '48px' && parseFloat(css.minHeight) >= parseFloat(css.lineHeight) +
      parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + 2;
  })));
  assert.ok(await steps.evaluateAll(rows => rows.every(row => {
    const value = row.dataset.variant === 'value';
    const [less,more] = row.querySelectorAll('.ui-button');
    const state = row.closest('.example').ariaLabel;
    const disabled = b => b.disabled || b.ariaDisabled === 'true';
    return (!value || (row.offsetWidth === 208 && row.offsetHeight === 48)) &&
      [less,more].every(b => {
        if (!value) return b.offsetHeight === 48 && b.scrollWidth <= b.clientWidth;
        const hit = getComputedStyle(b,'::before');
        return b.offsetWidth === 40 && b.offsetHeight === 40 && hit.width === '48px' && hit.height === '48px';
      }) &&
      disabled(less) === ['Minimum','Disabled'].includes(state) &&
      disabled(more) === ['Maximum','Disabled'].includes(state);
  })));
  const finishSteps = page.locator('#stepper').getByRole('switch',{name:'Liquid glass'});
  await finishSteps.check();
  assert.deepEqual(await stepSizes(),solidSteps);
  const menu = page.locator('#menu');
  assert.equal(await menu.locator('.example').count(),32);
  const panels = menu.locator('.ui-menu[data-open]');
  const menuSizes = () => panels.evaluateAll(nodes => nodes.map(n => [n.offsetWidth,n.offsetHeight]));
  const solidMenus = await menuSizes();
  assert.equal(solidMenus.length,25);
  const menuRows = page.locator('#menu-actions .ui-menu[data-open] .ui-menu__item');
  assert.equal(await menuRows.count(),15);
  assert.ok(await menuRows.evaluateAll(rows => rows.every(row => {
    const icon = row.querySelector('svg').getBoundingClientRect(), style = getComputedStyle(row);
    const start = parseFloat(style.paddingInlineStart) + parseFloat(style.gridTemplateColumns) + parseFloat(style.columnGap);
    return start === 46 && Math.abs(icon.left + icon.width/2 - row.getBoundingClientRect().left - 23) < .1;
  })));
  assert.ok(await panels.evaluateAll(nodes => nodes.every(n =>
    getComputedStyle(n).backdropFilter === 'none' && getComputedStyle(n).borderRadius === '29px' &&
    n.scrollWidth <= n.clientWidth &&
    [...n.children].every(row => row.matches('.ui-menu__item.ui-button') &&
      row.offsetHeight === 48 && row.scrollWidth <= row.clientWidth))));
  const finishMenu = menu.getByRole('switch',{name:'Liquid glass'});
  await finishMenu.check();
  assert.deepEqual(await menuSizes(),solidMenus);
  const tools = page.locator('#toolbar');
  const disclosures = tools.locator('.ui-menu[data-open]');
  assert.ok(await disclosures.count() > 0);
  assert.ok(await disclosures.evaluateAll(nodes => nodes.every(n => getComputedStyle(n).borderRadius === '29px')));
  const bars = tools.locator('.ui-toolbar');
  assert.equal(await bars.count(),54);
  const barSizes = () => bars.evaluateAll(nodes => nodes.map(n => [n.offsetWidth,n.offsetHeight]));
  const solidSizes = await barSizes();
  assert.ok(await bars.evaluateAll(nodes => nodes.every(n => {
    const stage = n.closest('.stage');
    return getComputedStyle(n).backdropFilter === 'none' &&
      n.getBoundingClientRect().top === stage.getBoundingClientRect().top &&
      [...n.querySelectorAll('button')].every(item => item.matches('.ui-button.ui-toolbar__item') &&
        item.offsetWidth === (n.dataset.variant === 'compact' ? 44 : 48) &&
        item.offsetWidth === item.offsetHeight && getComputedStyle(item).borderWidth === '0px');
  })));
  const finishTools = tools.getByRole('switch',{name:'Liquid glass'});
  await finishTools.check();
  assert.deepEqual(await barSizes(),solidSizes);
  const overlays = page.locator('.ui-toolbar,.ui-menu[data-open]');
  assert.ok(await overlays.evaluateAll(nodes => nodes.every(node => {
    const style = getComputedStyle(node);
    return style.backdropFilter.includes('url(') && style.boxShadow !== 'none' && style.backgroundImage !== 'none';
  })));
  assert.ok(await page.locator('.ui-stepper[data-variant=value],#select .ui-select--glass select,.ui-menu__trigger[data-variant=secondary]')
    .evaluateAll(nodes => nodes.every(node => {
      const style = getComputedStyle(node);
      return style.backdropFilter === 'none' && style.boxShadow !== 'none';
    })));
  const backdrop = page.locator('#toolbar .glass-preview input');
  await backdrop.uncheck();
  assert.ok(await page.locator('#toolbar .examples').evaluateAll(rows => rows.every(el => getComputedStyle(el,'::before').content === 'none')));
  await page.click('#toolbar .restore-one');
  assert.ok(await backdrop.isChecked());
  assert.ok(!await finishTools.isChecked());
  await finishTools.check();
  await page.emulateMedia({forcedColors:'active'});
  await page.waitForSelector('html[data-transmission=opaque]');
  assert.ok(await overlays.evaluateAll(nodes => nodes.every(node =>
    getComputedStyle(node).backdropFilter === 'none' && getComputedStyle(node).boxShadow === 'none')));
  assert.ok(await page.locator('#slider input[type=range]').evaluateAll(ranges =>
    ranges.length > 0 && ranges.every(r => getComputedStyle(r).appearance === 'auto' &&
      (!r.disabled || getComputedStyle(r).cursor === 'default'))));
  await page.emulateMedia({forcedColors:'none'});
  await page.waitForSelector('html[data-transmission=clear]');
  const grouped = page.locator('#catalog :is(.ui-toolbar,.ui-segmented[role=group],.ui-menu,.ui-stepper[data-variant=value]) > button');
  assert.ok(await grouped.evaluateAll(items => items.every(item => {
    const style = getComputedStyle(item);
    if (style.borderWidth !== '0px' || style.outlineStyle !== 'none') return false;
    if (item.dataset.look !== 'focus' || item.ariaPressed === 'true') return true;
    const hover = item.closest('.variant').querySelector('[data-look=hover]');
    const ring = getComputedStyle(item.parentElement);
    return ring.outlineStyle === 'solid' && ring.outlineWidth === '3px' && ring.outlineOffset === '2px' &&
      style.backgroundColor === getComputedStyle(hover).backgroundColor &&
      style.backgroundImage === getComputedStyle(hover).backgroundImage;
  })));
  await finishSteps.uncheck();
  await finishTools.uncheck();
  await menu.locator('.restore-one').click();
  assert.ok(!await finishMenu.isChecked());
  const vertical = tools.locator('#toolbar-vertical .example[aria-label=Disabled]');
  await vertical.locator('button').nth(1).press('ArrowDown');
  assert.ok(await vertical.locator('button').last().evaluate(b => b.matches(':focus-visible')));
  await vertical.locator('button').last().press('Home');
  assert.ok(await vertical.locator('button').first().evaluate(b => b.matches(':focus-visible')));
  const overflow = tools.locator('#toolbar-more .example').first();
  const more = overflow.getByRole('button',{name:'More',exact:true});
  await more.press('ArrowDown');
  assert.equal(await more.getAttribute('aria-expanded'),'true');
  const pane = overflow.locator('.ui-toolbar__panel');
  assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth && getComputedStyle(el).outlineWidth === '3px'));
  await pane.locator('button').first().press('Escape');
  assert.ok(await pane.isHidden());
  assert.ok(await more.evaluate(el => el.matches(':focus-visible')));
  const bar = page.locator('#toolbar .ui-toolbar').first();
  await bar.locator('button').first().press('ArrowRight');
  assert.ok(await bar.evaluate(node => {
    const active = node.querySelector('button:nth-child(2):focus-visible');
    const hover = node.closest('.variant').querySelector('[data-look=hover]');
    const ring = getComputedStyle(node);
    return active && ring.outlineStyle === 'solid' && ring.outlineWidth === '3px' &&
      getComputedStyle(active).outlineStyle === 'none' &&
      getComputedStyle(active).backgroundColor === getComputedStyle(hover).backgroundColor;
  }));
  const compact = page.locator('#segmented-control :is([data-variant=compact],[data-variant=icons]) button');
  assert.equal(await compact.count(),72);
  assert.ok(await compact.evaluateAll(items => items.every(item =>
    item.offsetWidth === 40 && item.offsetHeight === 40 &&
    (!item.querySelector('svg') || item.getAttribute('aria-label')))));
  const groups = page.locator('#segmented-control .ui-segmented');
  assert.equal(await groups.count(),60);
  assert.ok(await groups.evaluateAll(rows => rows.every(row => {
    const checked = row.querySelectorAll('[aria-pressed=true],:checked');
    const input = row.querySelector('input');
    return row.offsetHeight === 48 && checked.length === 1 &&
      (!input || (input.offsetHeight === 44 && input.parentElement.offsetHeight === 40)) &&
      getComputedStyle(row).boxShadow === 'none';
  })));
  const tablists = page.locator('#tabs .ui-tabs');
  assert.equal(await tablists.count(),30);
  const viewport = page.viewportSize();
  // Two columns used to squeeze the last chip into the gutter at 508 px.
  await page.setViewportSize({width:508,height:800});
  assert.ok(await tablists.evaluateAll(lists => lists.every(row => {
    const chips = row.dataset.variant === 'chips';
    const tabs = [...row.children];
    const selected = row.querySelector('[aria-selected=true]');
    return row.offsetHeight === 48 && row.scrollWidth <= row.clientWidth &&
      getComputedStyle(row).borderWidth === (chips ? '0px' : '1px') &&
      tabs.filter(tab => tab.tabIndex === 0).length === (selected.disabled ? 0 : 1) &&
      tabs.every(tab => {
        const panel = document.getElementById(tab.getAttribute('aria-controls'));
        return tab.offsetHeight === (chips ? 40 : 38) && panel.getAttribute('aria-labelledby') === tab.id &&
          panel.hidden === (selected !== tab) && parseFloat(getComputedStyle(tab,'::before').height) >= 44;
      });
  })));
  await page.setViewportSize(viewport);
  for (const subject of ['button','segmented-control','switch']) {
    await page.click('[data-subject="' + subject + '"]');
    const modes = page.locator('.view-choice');
    if (await modes.isVisible()) await modes.locator('[data-view=second]').click();
    const plot = page.locator('[data-version=second] .plot');
    await plot.locator('.guides span').first().waitFor();
    if (subject === 'button') {
      assert.deepEqual(await plot.locator('.measure span').allTextContents(),['40','40 px','20','30']);
    }
    assert.ok(await plot.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      return [...node.querySelectorAll('.guides span')].every(span => {
        const r = span.getBoundingClientRect();
        return r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom;
      });
    }));
  }
  assert.equal(await page.locator('[data-version=second] .ui-switch input').evaluate(n => n.offsetHeight),30);
  await page.uncheck('#show-guides');
  assert.equal(await page.locator('.guides:visible').count(),0);
  await page.click('#restore');
  assert.ok(await page.isChecked('#show-guides'));
  assert.equal(await page.locator('[data-subject=button]').getAttribute('aria-pressed'),'true');
  const first = selector => page.locator(selector).first();
  // The separator belongs on the number line even when names wrap below it.
  assert.ok(await page.locator('#scoreboard [data-variant=result]:not(.one)').evaluateAll(scores => {
    const centre = el => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
    return scores.length === 2 && scores.every(score =>
      [...score.querySelectorAll('b')].every(n => centre(n) === centre(score.querySelector('i'))));
  }));
  const result = first('#scoreboard [data-variant=result]:not(.one)');
  assert.ok(await result.evaluate(score => {
    const [name,other] = score.querySelectorAll('.s span');
    const original = name.textContent;
    name.textContent = 'North side players with a much longer name';
    const wrapped = name.scrollHeight > parseFloat(getComputedStyle(other).lineHeight);
    const centre = el => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
    const aligned = centre(score.querySelector('i')) === centre(score.querySelector('b'));
    name.textContent = original;
    return wrapped && aligned;
  }));
  const nextStep = first('#callout-steps button');
  const actionWidth = await nextStep.evaluate(b => b.offsetWidth);
  for (const label of ['Next','Finish','Start over']) {
    assert.equal(await nextStep.textContent(),label);
    assert.equal(await nextStep.evaluate(b => b.offsetWidth),actionWidth);
    await nextStep.click();
  }
  const axes = first('#play-area .sp-position');
  const readings = () => axes.locator('.sp-reading span').evaluateAll(spans =>
    spans.map(span => span.getBoundingClientRect().left));
  const positions = await readings();
  assert.equal(positions.length,2);
  await axes.locator('input').first().press('End');
  await axes.locator('input').last().press('Home');
  assert.deepEqual(await readings(),positions);
  assert.ok(await page.locator('#button :is(.icon-only,.with-icon) svg').evaluateAll(icons => icons.length === 16 &&
    icons.every(icon => {
      const box = icon.getBoundingClientRect(), stage = icon.closest('.stage').getBoundingClientRect();
      return box.width === 20 && box.height === 20 && box.left - stage.left === 10 &&
        box.top - icon.closest('button').getBoundingClientRect().top === 10;
    })));
  assert.equal(await page.locator('iframe, .component:not(:has(.stage > *))').count(), 0);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.stage')].flatMap(stage => {
    const box = stage.getBoundingClientRect(), sample = stage.firstElementChild;
    const rect = sample.getBoundingClientRect();
    return rect.width && rect.height && rect.width <= box.width + 1 &&
      Math.abs(rect.width - sample.offsetWidth) < 1 ? [] : [stage.closest('section').id];
  })), []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.ok(await page.locator('#button .ui-button').evaluateAll(buttons =>
    buttons.every(b => b.offsetHeight === 40)));
  const buttonSection = page.locator('#button');
  const actions = buttonSection.locator('.ui-button');
  const sizePicker = buttonSection.getByRole('combobox',{name:'Button face height'});
  const buttonFinish = buttonSection.getByRole('switch',{name:'Liquid glass'});
  assert.equal(await actions.count(),88);
  assert.equal(await buttonSection.locator('.button-heading a[href*="#state-"]').count(),12);
  const pin = buttonSection.locator('#button-toggle button').first();
  await pin.click();
  const dimensions = () => actions.evaluateAll(buttons => buttons.map(b => [b.offsetWidth,b.offsetHeight]));
  for (const [size,height] of [['standard',48],['short',44],['compact',40]]) {
    await sizePicker.selectOption(size);
    const plain = await dimensions();
    assert.ok(plain.every(([,h]) => h === height));
    await buttonFinish.check();
    assert.deepEqual(await dimensions(),plain);
    assert.equal(await pin.getAttribute('aria-pressed'),'true');
    assert.ok(await buttonSection.locator('.with-icon').evaluateAll(items =>
      items.every(item => getComputedStyle(item).boxShadow !== 'none')));
    await buttonFinish.uncheck();
  }
  const details = buttonSection.locator('#button-disclosure button').first();
  await details.press('Space');
  assert.equal(await details.getAttribute('aria-expanded'),'true');
  assert.ok(await details.evaluate(b => document.getElementById(b.getAttribute('aria-controls')).checkVisibility()));
  await sizePicker.selectOption('standard');
  await buttonFinish.check();
  await buttonSection.locator('.restore-one').click();
  assert.equal(await sizePicker.inputValue(),'compact');
  assert.ok(!await buttonFinish.isChecked());
  assert.equal(await pin.getAttribute('aria-pressed'),'false');
  // The strips just outside the painted face still belong to the button.
  for (const selector of ['#button .primary','#button .icon-only']) {
    assert.ok(await first(selector).evaluate(button => {
      button.scrollIntoView({block:'center'});
      const r = button.getBoundingClientRect();
      return [r.top-3,r.bottom+3].every(y =>
        document.elementFromPoint(r.left+r.width/2,y)?.closest('button') === button);
    }));
  }
  for (const group of await page.locator('#link .variant').all()) {
    const links = group.locator('.ui-link');
    await links.first().press('Tab');
    for (const link of [links.nth(1),links.nth(2)]) {
      assert.ok(await link.evaluate(node => {
        const s = getComputedStyle(node);
        return s.outlineStyle === 'none' && s.textDecorationThickness === '3px' &&
          s.textDecorationColor !== s.color;
      }));
    }
  }
  assert.ok(await page.locator('.ui-check').evaluateAll(labels => labels.every(label => {
    const mark = label.querySelector('input'), text = label.querySelector('span');
    return mark.offsetWidth === 24 && mark.offsetHeight === 24 && label.offsetHeight === 48 &&
      text.getBoundingClientRect().left - label.getBoundingClientRect().left === 36;
  })));
  assert.ok(await page.locator('#radio input:not(:checked)').evaluateAll(radios =>
    radios.every(r => getComputedStyle(r,'::after').content === 'none')));
  assert.ok(await page.locator('#checkbox input:indeterminate').first().evaluate(box =>
    getComputedStyle(box,'::after').height === '2px'));
  assert.ok(await page.locator('#switch input').evaluateAll(inputs => inputs.every(input =>
    input.matches(".ui-switch > .ui-switch__input[role=switch]") &&
    input.offsetWidth === 50 && input.offsetHeight === 30 && input.parentElement.offsetHeight === 48)));
  // Compare positions within the stage before and after changing the label.
  for (const selector of ['#button .primary','#button .secondary','#button .quiet','#button .with-icon','.ui-status-message__retry button']) {
    const button = first(selector);
    const measure = () => button.evaluate(b => {
      const box = b.getBoundingClientRect(), stage = b.closest('.stage').getBoundingClientRect();
      return [box.left - stage.left,box.top - stage.top,box.width,b.querySelector('svg')?.getBoundingClientRect().left];
    });
    const before = await measure();
    await button.click();
    assert.deepEqual(await measure(),before);
    await button.click();
  }
  assert.ok(await page.locator('#button-with-icon button').evaluateAll(buttons => buttons.every(b => {
    const box = b.getBoundingClientRect(), icon = b.querySelector('svg').getBoundingClientRect();
    const label = b.querySelector('.ui-label').getBoundingClientRect();
    return icon.left + icon.width/2 - box.left === 20 &&
      label.left - box.left === 40 && box.right - label.right === 20;
  })));
  assert.ok(await page.locator('.ui-field:has(.ui-error)').evaluateAll(fields => fields.length === 2 && fields.every(field => {
    const editor = field.firstElementChild, error = field.querySelector('.ui-error');
    const style = getComputedStyle(editor);
    return parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth) === 18 &&
      getComputedStyle(error).paddingLeft === '18px' &&
      error.getBoundingClientRect().top - editor.getBoundingClientRect().bottom === 9;
  })));
  assert.ok(await page.locator('.ui-entry:has(.ui-error)').evaluateAll(fields => fields.length === 8 && fields.every(field => {
    const editor = field.querySelector('input'), error = field.querySelector('.ui-error');
    const textStart = el => el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft);
    return textStart(editor) === textStart(error) &&
      error.getBoundingClientRect().top - editor.getBoundingClientRect().bottom === 9;
  })));
  const actionGap = node => node.lastElementChild.getBoundingClientRect().top -
    node.querySelector('p').getBoundingClientRect().bottom;
  const pad = page.viewportSize().width <= 600 ? 12 : 24;
  const checkInsets = async inset => {
    const surfaces = page.locator('.ui-card,dialog[open],.ui-panel[data-variant=disclosure]');
    // Measure from the outside, including the border. Internal gaps stay full size.
    const edges = await surfaces.evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect(), first = node.firstElementChild.getBoundingClientRect();
      const last = node.open === false ? first : node.lastElementChild.getBoundingClientRect();
      return [first.top - box.top,box.right - first.right,box.bottom - last.bottom,first.left - box.left];
    }));
    assert.deepEqual(edges,Array(6).fill([inset,inset,inset,inset]));
    for (const surface of await page.locator('.ui-card,dialog[open]').all()) {
      assert.equal(await surface.evaluate(actionGap),inset);
    }
  };
  await checkInsets(pad);
  assert.ok(await page.locator('.ui-card').evaluateAll(cards => cards.every(card =>
    card.getBoundingClientRect().top === card.parentElement.getBoundingClientRect().top)));
  const stacked = () => first('#list-recessed dl').evaluate(list => {
    const term = list.querySelector('dt').getBoundingClientRect();
    const detail = list.querySelector('dd').getBoundingClientRect();
    return term.left === detail.left && term.bottom < detail.top;
  });
  assert.equal(await stacked(),touch);
  if (touch) await page.selectOption('#jump','switch');
  else {
    await page.fill('#find','switch');
    await page.locator('#contents a:visible').click();
    await page.fill('#find','');
  }
  await page.waitForURL('**/components.html#switch');
  await first('#switch label').click({position:{x:25,y:3}});
  if (!touch) {
    await page.click('#phone-width');
    assert.equal(await page.locator('#catalog').evaluate(n => n.offsetWidth),351);
    assert.ok(await stacked());
    await checkInsets(12);
    assert.ok(await first('#switch label').evaluate(n => n.getBoundingClientRect().bottom < innerHeight));
    await page.click('#full-width');
    await checkInsets(24);
    assert.ok(await first('#switch input').isChecked());
  }
  await first('#button .primary').click();
  assert.equal(await first('#button .primary').textContent(),'Saved');
  await page.click('#button .restore-one');
  assert.equal(await first('#button .primary').textContent(),'Save');
  assert.equal(await page.locator('#button-with-icon .with-icon').count(),6);
  assert.ok(await first('#switch input').isChecked());
  await first('#segmented-control .ui-segmented button:nth-child(2)').click();
  assert.equal(await first('#segmented-control [aria-pressed=true]').textContent(),'Week');
  const icons = first('#segmented-control [data-variant=icons]');
  await icons.getByRole('button',{name:'Keyboard'}).click();
  assert.equal(await icons.locator('[aria-pressed=true]').getAttribute('aria-label'),'Keyboard');
  const radios = page.locator('#segmented-control-radio-group .example[aria-label=Disabled]');
  await radios.locator(':checked').press('ArrowRight');
  assert.equal(await radios.locator(':checked:focus').inputValue(),'Month');
  assert.equal(await radios.locator('.ui-segmented').evaluate(row => getComputedStyle(row).outlineStyle),'solid');
  const finish = page.locator('#segmented-control .sample-finish input');
  const sizes = () => groups.evaluateAll(rows => rows.map(row => [row.offsetWidth,row.offsetHeight]));
  const plain = await sizes();
  await finish.check();
  assert.deepEqual(await sizes(),plain);
  assert.ok(await groups.evaluateAll(rows => rows.every(row => getComputedStyle(row).boxShadow !== 'none')));
  assert.equal(await radios.locator(':checked').inputValue(),'Month');
  assert.equal(await icons.locator('[aria-pressed=true]').getAttribute('aria-label'),'Keyboard');
  await page.click('#segmented-control .restore-one');
  assert.ok(!await finish.isChecked());
  assert.equal(await radios.locator(':checked').inputValue(),'Day');
  for (const variant of await page.locator('#tabs .variant').all()) {
    const example = variant.locator('.example').first();
    const selected = example.locator('[aria-selected=true]');
    await selected.press('ArrowRight');
    assert.equal(await selected.textContent(),'Notes');
    assert.equal(await example.locator('[role=tabpanel]:visible').textContent(),'5 notes');
    assert.ok(await selected.evaluate(tab => {
      const track = tab.parentElement.dataset.variant === 'track';
      return tab.matches(':focus-visible') && getComputedStyle(track ? tab.parentElement : tab).outlineWidth === '3px' &&
        getComputedStyle(track ? tab : tab.parentElement).outlineStyle === 'none';
    }));
    const disabled = variant.locator('.example[aria-label=Disabled] [aria-selected=true]');
    await disabled.press('ArrowRight');
    assert.equal(await disabled.textContent(),'Links');
    await disabled.press('Home');
    assert.equal(await disabled.textContent(),'Files');
  }
  const selects = page.locator('#select select');
  assert.equal(await selects.count(),20);
  assert.ok(await selects.evaluateAll(items => items.every(el =>
    el.matches('.ui-select > .ui-select__input') && el.offsetHeight === 48 &&
    getComputedStyle(el.parentElement,'::after').pointerEvents === 'none')));
  const values = page.locator('#select .variant').nth(1);
  assert.equal(await values.locator('optgroup').count(),2);
  assert.equal(await values.locator('option[disabled]').count(),2);
  assert.equal(await values.locator('select:required').inputValue(),'');
  assert.equal(await values.locator('[dir=rtl] select').evaluate(el => getComputedStyle(el).direction),'rtl');
  assert.equal(await selects.first().evaluate(el => getComputedStyle(el).boxShadow),'none');
  const select = first('#select select');
  await select.click();
  const caret = open => page.waitForFunction(expected => {
    const field = document.querySelector('#select select');
    const matrix = new DOMMatrix(getComputedStyle(field.parentElement,'::after').transform);
    return field.matches(':open') === expected && matrix.a === (expected ? -1 : 1) && matrix.f === -15;
  }, open);
  await caret(true);
  // Headless Chromium routes Escape to the page instead of the OS popup.
  await select.blur();
  await caret(false);
  await select.focus();
  await caret(false);
  await select.press('Alt+ArrowDown');
  await caret(true);
  await select.blur();
  await caret(false);
  await select.selectOption('List');
  const variants = ['Plain','Prefix','Suffix','Prefix and suffix','Inline label','Icon as label',
    'Inline label and unit','Icon and unit','Clear action'];
  for (const group of await page.locator('#input .variant:not(#input-copy)').all()) {
    assert.deepEqual(await group.locator('.state-name').allTextContents(),variants);
    assert.ok(await group.locator('input').evaluateAll(fields => fields.length === 9 &&
      fields.every(field => field.offsetHeight === 48 && field.getAttribute('aria-label'))));
  }
  assert.equal(await page.locator('#input-read-only input[readonly]').count(),9);
  assert.equal(await page.locator('#input-disabled input:disabled').count(),9);
  for (const selector of ['#input-copy input','#text-area-copy textarea']) {
    const copies = page.locator(selector);
    assert.equal(await copies.count(),4);
    assert.ok(await copies.evaluateAll(fields => fields.every(field => field.readOnly)));
    await copies.first().focus();
    assert.ok(await copies.first().evaluate(f => f.selectionStart === 0 && f.selectionEnd === f.value.length));
  }
  const price = page.getByRole('textbox',{ name:'Monthly rate in dollars' }).first();
  await price.fill('19.50');
  assert.equal(await price.inputValue(),'19.50');
  await page.locator('#input-filled .ui-entry__icon').first().click();
  assert.ok(await page.locator('#input-filled input[aria-label=Link]').evaluate(n => n === document.activeElement));
  const clear = page.locator('#input-filled .ui-entry__clear');
  await clear.click();
  assert.equal(await page.locator('#input-filled input:focus').inputValue(),'');
  assert.ok(await clear.isHidden());
  await page.locator('#input-filled input:focus').fill('Notes');
  assert.ok(await clear.isVisible());
  await page.locator('.input-states a[href="#input-invalid"]').click();
  assert.equal(await page.locator('#input-invalid .ui-error:visible').count(),9);
  for (const field of await page.locator('#input-invalid input').all()) await field.fill('1');
  assert.equal(await page.locator('#input input[aria-invalid=true],#input .ui-error:visible').count(),0);
  await page.click('#input .restore-one');
  assert.equal(await price.inputValue(),'12.00');
  assert.equal(await page.locator('#input input[aria-invalid=true]').count(),9);
  // Move back a row while the preceding row is behind the sticky header.
  // Column counts depend on the viewport and the selected example width.
  const angleButtons = page.locator('#stepper-angle button:enabled');
  const previous = await angleButtons.evaluateAll(buttons => {
    const top = buttons[0].getBoundingClientRect().top;
    const next = buttons.findIndex(b => b.getBoundingClientRect().top > top + 1);
    buttons[next].focus({preventScroll:true});
    window.scrollBy(0,buttons[next-1].getBoundingClientRect().top - 10);
    return next - 1;
  });
  await page.keyboard.press('Shift+Tab');
  assert.ok(await angleButtons.nth(previous).evaluate(b =>
    b === document.activeElement && b.getBoundingClientRect().top >= document.querySelector('.mast').getBoundingClientRect().bottom + 3));
  await first('#stepper [aria-label=Increase]').click();
  assert.equal(await first('#stepper output').textContent(),'4 copies');
  for (const [id,reading] of [['angle','16°'],['time','2.25 s'],['percentage','60%'],['inline-percentage','60%']]) {
    const example = first('#stepper-' + id + ' .example');
    await example.locator('button').last().press('Space');
    assert.equal(await example.locator('output').textContent(),reading);
  }
  const tables = page.locator('#table .ui-table[data-variant=sortable]');
  assert.ok(await tables.evaluateAll(items => {
    const list = getComputedStyle(document.querySelector('#list .ui-list'));
    const widths = [...items[0].rows[0].cells].map(cell => cell.offsetWidth);
    return items.every(table => getComputedStyle(table).fontSize === list.fontSize &&
      getComputedStyle(table.querySelector('.ui-table__sort')).paddingInlineStart === list.paddingInlineStart &&
      getComputedStyle(table.rows[1].cells[0]).paddingInlineStart === list.paddingInlineStart &&
      [...table.rows].every(row => row.offsetHeight === 48) &&
      [...table.rows[0].cells].every((cell,i) => Math.abs(cell.offsetWidth - widths[i]) <= 1));
  }));
  const sort = tables.first().locator('button'), empty = tables.last().locator('button');
  assert.ok(await tables.locator('button').evaluateAll(buttons => buttons.every(b =>
    b.offsetWidth === b.parentElement.offsetWidth && b.offsetHeight === b.parentElement.offsetHeight &&
    getComputedStyle(b).borderRadius === '0px')));
  const edge = { position:{x:3,y:5} };
  const background = button => button.evaluate(b => getComputedStyle(b).backgroundColor);
  const rest = await background(sort);
  assert.ok(await empty.isDisabled());
  if (!touch) {
    await empty.hover(edge);
    assert.equal(await background(empty),rest);
    await sort.hover(edge);
    assert.notEqual(await background(sort),rest);
  }
  if (touch) await sort.tap(edge);
  else await sort.click(edge);
  assert.equal(await tables.first().locator('tbody th').first().textContent(),'Ideas');
  assert.equal(await tables.first().locator('[aria-sort]').getAttribute('aria-sort'),'descending');
  await sort.press('Enter');
  assert.equal(await tables.first().locator('tbody th').first().textContent(),'Archive');
  await first('#dial [role=slider]').press('End');
  assert.equal(await first('#dial [role=slider]').getAttribute('aria-valuenow'),'90');
  const trigger = first('#menu [aria-haspopup=menu]');
  const geometry = () => trigger.evaluate(b =>
    [b.offsetWidth,b.lastElementChild.getBoundingClientRect().left-b.getBoundingClientRect().left]);
  const triggerSize = await geometry();
  await trigger.click();
  const menuCaret = angle => page.waitForFunction(value =>
    getComputedStyle(document.querySelector('#menu [aria-haspopup=menu] svg')).transform === value,angle);
  await menuCaret('matrix(-1, 0, 0, -1, 0, 0)');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await first('#menu [aria-haspopup=menu]').textContent(),'Date');
  await menuCaret('none');
  assert.deepEqual(await geometry(),triggerSize);
  await trigger.press('ArrowUp');
  await page.keyboard.press('Enter');
  assert.equal(await trigger.textContent(),'Size');
  await menuCaret('none');
  assert.deepEqual(await geometry(),triggerSize);
  const multi = page.locator('#menu-multiple-choice .example').first();
  const date = multi.getByRole('menuitemcheckbox',{name:'Date'});
  if (touch) await date.tap(); else await date.click();
  assert.equal(await multi.locator('[aria-checked=true]').count(),2);
  await date.press('Escape');
  assert.ok(await multi.locator('[role=menu]').isHidden());
  assert.ok(await multi.locator('.ui-menu__trigger:focus').count());
  const menuActions = page.locator('#menu-actions .example').first();
  const zoom = menuActions.locator('.ui-menu__trigger');
  await zoom.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await menuActions.locator('output').textContent(),'125%');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  assert.equal(await menuActions.locator('output').textContent(),'100%');
  assert.ok(await menuActions.locator('[role=menu]').isHidden());
  const minimum = page.locator('#menu-actions .example[aria-label="Item disabled"]');
  assert.equal(await minimum.locator('output').textContent(),'25%');
  assert.ok(await minimum.getByRole('menuitem',{name:'Zoom out'}).isDisabled());
  await minimum.getByRole('menuitem',{name:'Zoom in'}).click();
  assert.equal(await minimum.locator('output').textContent(),'50%');
  assert.ok(await minimum.getByRole('menuitem',{name:'Zoom out'}).isEnabled());
  const skip = page.locator('#menu-single-choice .example[aria-label="Item disabled"]');
  await skip.locator('[role=menuitemradio]').first().press('ArrowDown');
  assert.equal(await skip.locator('button:focus').textContent(),'Size');
  await page.keyboard.press('Escape');
  if (!touch) await page.click('#phone-width');
  await first('#dialog [aria-haspopup=dialog]').click();
  await page.locator('dialog:modal').waitFor();
  assert.equal(await page.locator('dialog:modal').evaluate(actionGap),12);
  assert.equal(await page.locator('dialog:modal').evaluate(n => n.offsetWidth),touch ? page.viewportSize().width - 40 : 350);
  await page.keyboard.press('Escape');
  await page.locator('dialog:modal').waitFor({state:'detached'});
  if (!touch) await page.click('#full-width');
  await page.click('#restore');
  assert.ok(!await first('#switch input').isChecked());
  assert.equal(await first('#stepper output').textContent(),'3 copies');
  assert.equal(await select.inputValue(),'Grid');
  await page.click('#tabs a[href="patterns.html#component-tabs"]');
  await page.locator('#component-tabs').waitFor();
  const strip = page.locator('#by-control article:visible details');
  assert.equal(await strip.locator('a').count(),8);
  await strip.locator('summary').click();
  await strip.locator('a[href$="/tab-strip/focus"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#moment-host article[data-ready]').length === 2);
  for (const frame of await page.locator('#moment-host iframe').all()) {
    const track = frame.contentFrame().locator('.ui-tabs');
    assert.equal(await track.evaluate(t => getComputedStyle(t).outlineStyle),'solid');
    // The desktop game is scaled down inside the phone guide. Tap the
    // rendered button's centre in page coordinates, as for the live table.
    await frame.evaluate(el => el.closest('.window').scrollIntoView({block:'center'}));
    const box = await track.locator('#tab-gear').boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (touch) await page.touchscreen.tap(x,y);
    else await page.mouse.click(x,y);
    assert.equal(await track.locator('[aria-selected=true]').textContent(),'Equipment');
  }
  await visit(page,'components.html#select');
  await page.click('#select a[href="patterns.html#component-select"]');
  await page.locator('#component-select').waitFor();
  const rows = page.locator('#by-control article:visible h4');
  assert.deepEqual(new Set(await rows.allTextContents()), new Set(componentIndex.Select));
  await page.click('#component-clear');
  assert.equal(await page.locator('#by-control article:visible').count(),components.flatMap(([,list])=>list).length);
}

async function liveComponents(page) {
  const viewport = page.viewportSize();
  const rows = page.locator('#by-control article');
  assert.equal(await rows.locator('.sample > dl,.sample > .absent').count(), (await rows.count()) * 2);
  await page.check('#component-guides');
  async function nativeSize(cells) {
    // Rows grow as nearby games load. Keep the subject visible and read
    // its frame and crop in the same task, before it can be released.
    return cells.evaluateAll(async elements => {
      for (const cell of elements) {
        const host = cell.querySelector('.component-preview');
        const label = cell.getAttribute('aria-label');
        const deadline = performance.now() + 15000;
        host.scrollIntoView({block:'center',behavior:'instant'});
        await new Promise(requestAnimationFrame);
        while (!host.hasAttribute('data-live')) {
          if (performance.now() > deadline) throw Error('No live example for ' + label);
          const bounds = host.getBoundingClientRect();
          if (bounds.bottom <= 0 || bounds.top >= innerHeight)
            host.scrollIntoView({block:'center',behavior:'instant'});
          await new Promise(requestAnimationFrame);
        }
        const stage = host.querySelector('.component-window'), frame = stage.querySelector('iframe');
        const box = stage.getBoundingClientRect(), viewport = frame.getBoundingClientRect();
        if (frame.inert || stage.classList.contains('whole') ||
            viewport.width !== frame.contentWindow.innerWidth || viewport.height !== frame.contentWindow.innerHeight ||
            Math.abs(box.width - host.dataset.width) > 0.1 || Math.abs(box.height - host.dataset.height) > 0.1)
          throw Error(label + ' did not render at native size');
      }
      return elements.length;
    });
  }
  const sample = async (label, device) => {
    const cell = rows.filter({has:page.getByRole('heading',{name:label,exact:true,level:4})})
      .locator('.sample[data-device="' + device + '"]');
    assert.equal(await nativeSize(cell),1);
    return cell;
  };
  if (process.argv.includes('--all-components')) {
    for (const width of ['390','320']) {
      if (width === '320') await page.selectOption('#component-phone',width);
      const selector = width === '320' ? '.sample[data-device=compact]' : '.sample';
      const cells = rows.locator(selector).filter({has:page.locator('.component-preview')});
      const count = await nativeSize(cells);
      console.log(count + ' native-size examples passed at phone width ' + width);
    }
    await page.selectOption('#component-phone','390');
  }
  for (const device of ['desktop','phone']) {
    const lessons = await sample('Lessons dialog',device);
    await lessons.frameLocator('iframe').locator('#lessonlist[open] #lessonsback').waitFor();
    const power = await sample('Power steps',device);
    await power.frameLocator('iframe').locator('#power-level').filter({hasText:'45%'}).waitFor();
    const toggle = await sample('Aim guide',device);
    assert.match(await toggle.innerText(), /Target\s*50\s×\s48\sCSS\spx/);
    assert.match(await toggle.innerText(), /Track\s*50\s×\s30\sCSS\spx/);
    assert.match(await toggle.innerText(), /Track radius\s*15/);
    const cell = await sample('Game',device);
    assert.match(await cell.innerText(), /Radius\s*24/);
    assert.match(await cell.innerText(), /Text inset\s*18/);
    const picker = cell.frameLocator('iframe').locator('#game');
    await picker.selectOption('eight');
    assert.equal(await picker.inputValue(),'eight');
  }
  const phone = await sample('Match stepper','phone');
  const desktop = await sample('Match stepper','desktop');
  const length = c => c.frameLocator('iframe').locator('#oblenv');
  await phone.frameLocator('iframe').locator('[data-len="1"]').click();
  await length(phone).filter({hasText:'Race to 5'}).waitFor();
  assert.equal(await length(desktop).textContent(),'Race to 3');
  await phone.getByText('Reset').click();
  await length(phone).filter({hasText:'Race to 3'}).waitFor();
  assert.match(await phone.innerText(),/Target\s*48\s×\s48\sCSS\spx/);
  for (const sample of [phone,desktop]) {
    assert.equal(await sample.frameLocator('iframe').locator('.obstepper').evaluate(row => row.offsetWidth),208);
  }
  await page.fill('#component-search','Tab strip');
  assert.equal(await page.locator('#by-control article:visible h4').textContent(),'Tab strip');
  await page.click('#component-devices [data-mode=phone]');
  assert.equal(await rows.locator('[data-device=desktop]:visible').count(),0);
  await page.locator('#by-control.guides').waitFor();
  await page.setViewportSize({width:320,height:640});
  await page.selectOption('#component-phone','320');
  const compact = await sample('Tab strip','compact');
  const tabs = compact.frameLocator('iframe');
  assert.ok(await tabs.locator('[role=tab]').evaluateAll(els=>els.every(el=>{
    const css = el.ownerDocument.defaultView.getComputedStyle(el,'::before');
    return parseFloat(css.width)>=44 && parseFloat(css.height)>=44;
  })));
  await tabs.locator('#tab-gear').click();
  assert.equal(await tabs.locator('#tab-gear').getAttribute('aria-selected'),'true');
  await compact.locator('.context').click();
  await compact.locator('.whole').waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),0);
  await page.setViewportSize(viewport);
  await page.click('#component-devices [data-mode=both]');
  await page.selectOption('#component-phone','390');
  await page.uncheck('#component-guides');
  await page.click('#component-clear');
}

async function coverageCheck(page) {
  const entries = components.flatMap(([, rows]) => rows);
  const missing = await page.frameLocator('#live').locator('body').evaluate((body, rows) => {
    // Only small specimens count toward control coverage. A whole dialog
    // should never hide a missing picker or button in this check.
    const parts = rows.flatMap(([, selector,, preview]) => [selector, preview].filter(Boolean)
      .flatMap(q => [...body.querySelectorAll(q)].filter(el =>
        !el.matches('dialog,.obpanel,.sethead,#obwelcome,#obcall,#gamebar,#moremenu,#shot,#replay,#choicecard,#endcard'))));
    // Each game and drill has a separate selected state on the shelf.
    const tileStates = rows.filter(([, q]) => q.startsWith('.tile')).flatMap(row => row[2].split(' '));
    for (const tile of body.querySelectorAll('.tile')) {
      const game = tile.dataset.game.replace('drill:', '').replace('onepocket', 'one');
      if (tileStates.includes(game === 'nine' ? 'setup' : 'setup-' + game)) parts.push(tile);
    }
    return [...body.querySelectorAll('input,select,textarea,button,[role=slider],a[href]')]
      .filter(el => !parts.some(part => part.contains(el))).map(el => el.id || el.outerHTML.slice(0, 100));
  }, entries);
  assert.deepEqual(missing, []);
}

async function componentCheck(page) {
  const cards = page.locator('#by-control article');
  const entries = components.flatMap(([, rows]) => rows);
  assert.equal(await cards.count(), entries.length);
  const index = page.locator('#component-index');
  assert.deepEqual(await index.locator('button').allTextContents(), Object.keys(componentIndex));
  const layouts = await page.locator('#phone-layouts a').evaluateAll(links => links.map(a => a.hash));
  assert.equal(layouts.length,11);
  assert.equal(new Set(layouts).size,layouts.length);
  for (const hash of layouts) assert.equal(await cards.locator('details a[href="' + hash + '"]').count(),1,hash);
  assert.deepEqual(new Set(Object.values(componentIndex).flat()), new Set(entries.map(([label]) => label)));
  await index.getByRole('button',{name:'Segmented control'}).click();
  const matches = page.locator('#by-control article:visible');
  assert.deepEqual(await matches.locator('h4').allTextContents(), ['Opponent','Speed segments']);
  assert.deepEqual(await matches.evaluateAll(cards => cards.map(card => card.querySelectorAll('details a').length)),[8,7]);
  assert.ok(await matches.first().evaluate(card => {
    const name = card.querySelector('h4').getBoundingClientRect();
    return [...card.querySelectorAll('.sample')].every(cell => cell.getBoundingClientRect().top > name.bottom);
  }));
  await page.click('#component-clear');
  assert.equal(await matches.count(),entries.length);
  await index.getByRole('button',{name:'Stepper'}).click();
  assert.deepEqual(await matches.locator('h4').allTextContents(),componentIndex.Stepper);
  assert.deepEqual(await matches.evaluateAll(cards => cards.map(c => c.querySelectorAll('details a').length)),[9,6,9,7]);
  await page.click('#component-clear');
  const ids = await page.locator('#moment option').evaluateAll(options => options.map(o => o.value));
  assert.deepEqual(new Set(entries.flatMap(row => row[2].split(' '))), new Set(ids));
  await page.selectOption('#component-group', 'Equipment');
  await page.fill('#component-search', 'jump cue · maple');
  const card = page.locator('#by-control article:visible');
  assert.equal(await card.count(), 1);
  // A short viewport can end above the first filtered result.
  await card.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  await card.locator('.component-preview[data-live]').first().waitFor();
  await card.locator('summary').click();
  await card.locator('details a[href="#state-cues-jump/jump-cue"]').click();
  await page.locator('#moment-host [data-device=desktop][data-ready=cues-jump]').waitFor();
  await page.locator('#moment-host [data-device=phone][data-ready=cues-jump]').waitFor();
  const phone = page.locator('#moment-host [data-device=phone]');
  for (const [width,height] of [[320,640],[390,844]]) {
    await phone.locator('.review-resize').click();
    assert.equal(await phone.locator('.view-heading span').textContent(),width + '\u00a0×\u00a0' + height + '\u00a0CSS\u00a0px');
    await page.waitForFunction(width => {
      const panel = document.querySelector('#moment-host [data-device=phone]');
      const win = panel.querySelector('iframe').contentWindow;
      const field = win.document.querySelector('#cue-jump').getBoundingClientRect();
      return win.innerWidth === width &&
        [...panel.querySelectorAll('dd')].some(dd => dd.textContent === Math.round(field.width) + '\u00a0×\u00a048\u00a0CSS\u00a0px');
    },width);
  }
  // Preview zoom changes the scale outside the iframe, never its layout measurements.
  const zoom = phone.locator('.view-heading button');
  const readouts = phone.locator('.view-heading span, .probe dl div:nth-child(2) dd');
  const fitted = await readouts.allTextContents();
  await zoom.click();
  assert.deepEqual(await readouts.allTextContents(), fitted);
  await zoom.click();
  assert.equal(await page.locator('#ordinal').textContent(), (ids.indexOf('cues-jump') + 1) + ' / ' + ids.length);
  assert.equal(await page.locator('#moment-host dd').getByText('#cue-jump', {exact:true}).count(), 2);
  await page.click('#component-back');
  assert.equal(await card.evaluate(el => el.matches(':target')), true);
  await page.click('#component-clear');
  assert.equal(await page.locator('#by-control article:visible').count(), entries.length);
  await page.click('#close-moment');
  if (page.viewportSize().width === 1280) {
    await liveComponents(page);
    await layoutChecks(page);
  }
  return ids;
}

async function layoutChecks(page) {
  const panel = page.locator('#moment-host');
  const phone = panel.frameLocator('[data-device=phone] iframe');
  const desk = panel.frameLocator('[data-device=desktop] iframe');
  const check = async path => {
    const link = page.locator('a[href="#state-' + path + '"]');
    const details = page.locator('#by-control details').filter({has:link});
    if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
    await details.locator(link).click();
    await page.waitForFunction(id =>
      document.querySelectorAll('#moment-host [data-ready="' + id + '"]').length === 2, path.split('/')[0], {timeout:15000});
    await panel.locator('[data-device=phone]').evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
  };
  await page.click('#phone-layouts a[href="#state-spin-angle-jump/spin-panel/narrow"]');
  await panel.locator('[data-device=phone][data-ready=spin-angle-jump]').waitFor();
  await panel.locator('[data-device=desktop][data-ready=spin-angle-jump]').waitFor();
  assert.equal(await phone.locator('body').evaluate(el => el.ownerDocument.defaultView.innerWidth),320);
  assert.ok(await phone.locator('#status').evaluate(el => el.offsetWidth > 1 && el.textContent.includes('stop')));
  for (const [path,width,selector] of [
    ['aim-place/table/controls',320,'#ctrlbtn'],
    ['spin-angle-jump/table/rail',390,'.game:not([data-face=open]) .cue-raised'],
    ['lesson-draw/lesson-callout/spin',320,'.game[data-face=open] #pad'],
    ['lesson-angle/lesson-callout/spin',320,'.game[data-face=open] #pad'],
    ['lesson-draw/lesson-callout/landscape',568,'#obcall'],
    ['lesson-angle/lesson-callout/landscape',568,'#obcall'],
    ['choice-straight/choice-card/landscape',568,'#choice button']
  ]) {
    await page.click('#phone-layouts a[href="#state-' + path + '"]');
    await page.waitForFunction(id =>
      document.querySelectorAll('#moment-host [data-ready="' + id + '"]').length === 2, path.split('/')[0], {timeout:15000});
    await phone.locator(selector).first().waitFor();
    assert.equal(await phone.locator('body').evaluate(el => el.ownerDocument.defaultView.innerWidth),width,path);
  }
  await page.selectOption('#component-phone','320');
  for (const [path,selector] of [
    ['toolbar/game-controls/nudge-focus','#stroke-actions'],
    ['power-medium/game-controls/selected-focus','.right']
  ]) {
    await check(path);
    assert.ok(await phone.locator('#gamebar').evaluate((bar,controls) => {
      const tool = bar.querySelector('[data-look="focus-visible"]');
      const hint = getComputedStyle(tool,'::after');
      const limit = bar.ownerDocument.querySelector(controls).getBoundingClientRect().top;
      return hint.display !== 'none' && hint.position === 'fixed' &&
        bar.ownerDocument.defaultView.innerHeight - parseFloat(hint.bottom) <= limit - 3 &&
        parseFloat(getComputedStyle(bar).outlineOffset) <= -3;
    },selector));
  }
  await check('toolbar/more-menu/closed');
  for (const device of ['desktop','phone']) {
    const sample = panel.locator('[data-device=' + device + ']');
    const frame = sample.frameLocator('iframe');
    await frame.locator('#morebtn').click();
    await frame.locator('#moremenu:popover-open #speedbtn').click();
    await sample.locator('.probe dd').getByText('#speedbtn',{exact:true}).waitFor();
    assert.equal(await frame.locator('#speed').inputValue(),'0.5');
    await page.keyboard.press('Escape');
    await frame.locator('#moremenu:popover-open').waitFor({state:'detached'});
    await sample.locator('.probe dd').getByText('#morebtn',{exact:true}).waitFor();
  }
  await check('spin-angle-jump/angle-dial/focus');
  for (const frame of [desk,phone]) {
    assert.equal(await frame.locator('#angle').evaluate(n => getComputedStyle(n,'::after').borderTopWidth),'3px');
  }
  await check('aim-straight/table/focus');
  assert.equal(await desk.locator('#table').evaluate(n => getComputedStyle(n).outlineWidth),'2px');
  assert.equal(await phone.locator('#tablewrap').evaluate(n => getComputedStyle(n,'::after').borderTopWidth),'2px');
  await check('replay-seek-500/scrubber/focus');
  // Both end stops need room to paint the thumb halo outside the range.
  assert.ok(await desk.locator('.right').evaluate(column => {
    const clip = column.getBoundingClientRect(), range = column.querySelector('#scrub').getBoundingClientRect();
    return range.width === 150 && range.left - clip.left >= 6 && clip.right - range.right >= 6;
  }));
  for (const frame of [desk,phone]) {
    assert.ok(await frame.locator('#scrub').evaluate(n => n.dataset.look === 'focus-visible' &&
      getComputedStyle(n).backgroundImage.includes('linear-gradient') &&
      getComputedStyle(n).getPropertyValue('--sp-level') === '50%'));
  }
  await check('lesson-call/place-and-call');
  for (const frame of [desk,phone]) {
    const choice = frame.locator('#obcall [data-ob=place]');
    await choice.evaluate(node => node.dataset.look = 'focus-visible');
    assert.ok(await choice.evaluate(node => {
      const style = getComputedStyle(node);
      return node.offsetHeight >= 44 && style.outlineWidth === '3px' && parseFloat(style.outlineOffset) <= -3;
    }));
  }
  await check('choice/choice-buttons');
  for (const frame of [desk,phone]) {
    const options = frame.locator('#choice button');
    assert.ok(await options.evaluateAll(items => items.length > 0 &&
      items.every(b => b.matches('.ui-button[data-variant=outline]') && b.offsetHeight === 48)));
  }
  await check('equipment/pockets');
  const start = el => el.getBoundingClientRect().left;
  assert.equal(await desk.locator('#pockets').evaluate(start),await desk.locator('#cloth').evaluate(start));
  await check('cues/break-cue/tablet');
  assert.equal(await phone.locator('body').evaluate(el => el.ownerDocument.defaultView.innerWidth),600);
  assert.equal(await phone.locator('label[for=cue-break]').evaluate(el => getComputedStyle(el).paddingLeft),'18px');
  await check('replay-refused/push-out');
  assert.equal(await phone.locator('body').evaluate(el => el.ownerDocument.defaultView.innerWidth),320);
  const resize = panel.locator('[data-device=phone] .review-resize');
  assert.equal(await resize.textContent(),'Widen to 390\u00a0CSS\u00a0px');
  await phone.locator('#push').click();
  await phone.locator('#push[aria-pressed=true]').waitFor();
  await check('ref-scratch/place-cue-ball/placing');
  await phone.locator('.game[data-bleed] #table[data-placing=anywhere]').waitFor();
  await check('ref-scratch/place-cue-ball/standard');
  await phone.locator('.game:not([data-bleed]) #table[data-placing=anywhere]').waitFor();
  await check('choice-straight/choice-card');
  await phone.locator('#status[data-in-choice]').waitFor({state:'attached'});
  await check('choice-hidden/show-choice/controls');
  await phone.locator('[data-controls=shown] #choiceshow').waitFor();
  await check('result-restored/undo-shot/controls');
  await phone.locator('#endundo').click();
  await phone.locator('#endcard').waitFor({state:'hidden'});
  await page.click('#close-moment');
  await panel.locator('iframe').first().waitFor({state:'detached'});
  await page.selectOption('#component-phone','390');
}

async function shotCheck(page, sound, preset) {
  const live = page.frameLocator('#live');
  const read = fn => live.locator('body').evaluate(fn);
  await page.selectOption('#preset', preset);
  if (sound) await page.click('#audio');
  const before = await read(() => window.__pool.audio.state().scheduled);
  await page.click('#play');
  await page.locator('#phase').getByText('Load power', { exact: true }).waitFor();
  await page.locator('#recording').waitFor({ timeout: 30000 });
  const result = await read(() => {
    const p = window.__pool;
    return { entry: p.log.shots().at(-1), audio: p.audio.state(), live: p.controller.snapshot(), count: p.log.shots().length };
  });
  assert.equal(result.audio.scheduled > before, sound);
  assert.equal(result.entry.first, 1);
  assert.equal(result.entry.scratch, preset === 'scratch');
  if (preset === 'pot') assert.deepEqual(result.entry.pots, [5, 1]);
  assert.equal(await page.textContent('#verdict'), result.entry.msg);
  assert.ok(await page.locator('#contacts [data-kind=ball]').count() > 0);
  assert.equal(await page.locator('#contacts [data-kind=strike]').count(), 1);
  assert.ok(await page.locator('#contacts [data-kind=pocket]').count() > 0);
  await page.click('#impact');
  const state = () => read(() => window.__pool.replay.state());
  const paused = await state();
  assert.ok(paused.active && paused.paused && paused.t > 0);
  assert.ok((await page.textContent('#contact')).includes(paused.t.toFixed(3)));
  await page.click('#ride');
  await page.waitForFunction(t => {
    const r = document.querySelector('#live').contentWindow.__pool.replay.state();
    return r.active && !r.paused && r.rate === .25 && r.t > t;
  }, paused.t);
  await page.click('#again');
  assert.ok((await state()).paused);
  await page.locator('#position').fill('0.5');
  assert.ok(Math.abs((await state()).t - .5) < .003);
  await page.click('#stop');
  assert.equal((await state()).active, false);
  await page.locator('#again').getByText('Replay', { exact: true }).waitFor();
  await page.click('#again');
  assert.ok((await state()).active);
  await page.click('#stop');
  assert.deepEqual(await read(() => window.__pool.controller.snapshot()), result.live);
  assert.equal(await read(() => window.__pool.log.shots().length), result.count);
  await page.click('#reset');
  await page.locator('#recording').waitFor({ state: 'hidden' });
  await page.locator('#phase').getByText('Aim', { exact: true }).waitFor();
  assert.equal(await read(() => window.__pool.log.shots().length), 0);
  assert.equal(await page.locator('#contacts button').count(), 0);
  assert.equal(await page.locator('#audio').getAttribute('aria-pressed'), 'false');
}

async function materialsCheck(page) {
  const study = page.locator('#study');
  const surface = sel => study.locator(sel).first().evaluate(el => getComputedStyle(el).backgroundImage);
  const cloth = await surface('.cloth');
  assert.ok(cloth.includes('svg'));
  assert.ok((await page.textContent('#declarations')).includes('var(--cloth-grain)'));
  const resin = await page.locator('#layer option').evaluateAll(opts =>
    opts.find(o => o.text === '.table .ball .shd').value);
  assert.ok(resin.includes('var(--resin-loss)') && resin.includes('radial-gradient'));
  await page.selectOption('#fabric','t760');
  assert.equal(await surface('.cloth'),cloth);
  await page.selectOption('#fabric','worn');
  assert.notEqual(await surface('.cloth'),cloth);
  assert.match(await page.textContent('#measurement'), /0\.016/);
  await page.click('#views [data-view=ball]');
  const cue = study.locator('.ball[data-id="0"]');
  assert.ok(await cue.evaluate(b => {
    const ys = [...b.querySelectorAll('.spot')].filter(e => getComputedStyle(e).opacity === '1')
      .map(el => el.getBoundingClientRect().top);
    return ys.length === 2 && Math.abs(ys[0] - ys[1]) > .65 * b.getBoundingClientRect().height;
  }));
  await page.selectOption('#ball-id','9');
  const sample = study.locator('.ball[data-id="9"]');
  assert.equal(await study.locator('.lgroup').count(), 4);
  assert.equal(await study.locator('.bshadow').count(), 3 * await study.locator('.ball').count());
  const checkNumbers = async () => {
    const numbers = sample.locator('.num.und');
    assert.equal(await numbers.count(), 2);
    assert.ok(await numbers.evaluateAll(tiles => tiles.every(tile =>
      tile.textContent === '9' && getComputedStyle(tile).boxShadow === 'none')));
  };
  await checkNumbers();
  assert.equal(await sample.locator('.caps .c').count(), 4);
  await page.locator('#lift').fill('40');
  assert.ok((await page.textContent('#measurement')).includes('0% of resting'));
  await page.selectOption('#ball-set', 'traditional');
  await checkNumbers();
  await page.uncheck('#shadows');
  assert.equal(await study.locator('.bshadow:visible').count(), 0);
  await page.check('#shadows');
  await page.click('#views [data-view=light]');
  assert.equal(await study.locator('.ball').count(),15);
  await page.selectOption('#light-source','2');
  assert.equal(await study.locator('.lgroup').count(),2);
  assert.equal(await study.locator('.bshadow').count(),15);
  await page.click('#views [data-view=cue]');
  assert.equal(await page.locator('#study-cue option').count(),20);
  const carbon = await surface('.cue');
  await page.selectOption('#study-cue','pl-purpleheart');
  assert.notEqual(await surface('.cue'),carbon);
  await page.selectOption('#cue-detail','joint');
  const length = () => study.locator('.cue').evaluate(el => parseFloat(el.style.width));
  await page.locator('#elevation').fill('0');
  const flat = await length();
  await page.locator('#elevation').fill('35');
  assert.ok(Math.abs((await length()) / flat - Math.cos(35 * Math.PI / 180)) < .0001);
  assert.equal(await study.locator('.cueshadow.cut').count(), 3);
  await page.click('[data-view=pocket]');
  assert.equal(await study.locator('.sight').count(), 18);
  assert.equal(await study.locator('.hole').count(), 6);
  assert.equal(await study.locator('.cushion').count(), 12);
  assert.match(await page.textContent('#measurement'),/Shelf 38\.1 mm/);
  await page.selectOption('#pocket-kind','side');
  assert.match(await page.textContent('#measurement'),/Shelf 4\.8 mm/);
  await page.selectOption('#pocket-kind','corner');
  const wood = await surface('.rail');
  await page.selectOption('#rails', 'black');
  assert.notEqual(await surface('.rail'),wood);
  assert.notEqual(await surface('.cloth'),cloth);
  await page.selectOption('#mouth', 'protight');
  assert.match(await page.textContent('#measurement'), /3\.75/);
  await page.click('#study-reset');
}

// A round cap touching a dot must fit wholly inside it.
function capOverruns(spec) {
  const cap = (spec.stroke ?? 1.6)/2;
  const bumps = [];
  for (const path of spec.lines || []) for (const tip of [path[0],path.at(-1)]) {
    for (const [x,y,r] of spec.dots || []) {
      const d = Math.hypot(x-tip.at(-2),y-tip.at(-1));
      if (d<r+cap && d+cap>r+1e-6) bumps.push(tip);
    }
  }
  return bumps;
}

// Check the painted clearance as well as the row counts. An extra cue
// ball or touching dots would change the silhouettes at game size.
function rackCheck() {
  const rows = {eight:[1,2,3,4,5],nine:[1,2,3,2,1],ten:[1,2,3,4],straight:[2,3,4,5]};
  const racks = icons;
  for (const [id,counts] of Object.entries(rows)) {
    const {dots,rings=[]} = racks[id];
    const levels = [...new Set(dots.map(([,y])=>y))].sort((a,b)=>a-b);
    assert.deepEqual(levels.map(y=>dots.filter(p=>p[1]===y).length),counts,id);
    assert.equal(rings.length,id==='straight'?1:0,id);
    for (const [i,[x,y,r]] of dots.entries()) {
      assert.ok(Math.min(x,y,32-x,32-y)>r,id);
      const gap = Math.min(...dots.map(([a,b,t],j)=>i===j ? Infinity : Math.hypot(a-x,b-y)-r-t));
      assert.ok(Math.abs(gap-2)<1e-6,id);
    }
  }
  assert.deepEqual(racks.eight.dots.slice(1),racks.straight.dots);
}

async function iconCheck(page, states) {
  rackCheck();
  assert.deepEqual(capOverruns({stroke:2,lines:[[[0,0],[5,5]]],dots:[[4,5,1.5]]}),[[5,5]]);
  assert.equal(library.length,55);
  assert.equal(new Set(library.map(i=>i.id)).size,55);
  assert.equal(Object.keys(icons).length,28);
  for (const {id,state,spec} of library) {
    assert.equal(!!state,!!icons[id],id);
    assert.deepEqual(capOverruns(spec),[],id);
  }
  const buttons = page.locator('[data-glyph]');
  for (const names of [true,false]) {
    await page.setChecked('#icon-names',names);
    await page.setChecked('#icon-light',!names);
    const results = await buttons.evaluateAll(bs=>bs.map(b=>{
      const svg = b.querySelector('svg'), r = svg.getBoundingClientRect();
      return [b.dataset.glyph,r.width,r.height,b.querySelector('span').checkVisibility(),
        b.offsetWidth>=48 && b.offsetHeight>=48 && b.scrollWidth<=b.clientWidth];
    }));
    assert.deepEqual(results,library.map(({id,spec})=>[id,spec.size,spec.size,names,true]));
  }
  await page.click('[data-grid=true]');
  assert.equal(await buttons.locator('.unit-grid:visible').count(),55);
  assert.equal(await buttons.locator('.keyline:visible').count(),55);
  await buttons.first().click();
  await page.check('#icon-points');
  const proof = await page.evaluate(async states=>{
    const {library} = await import('./icon-library.js');
    const {drawIcon} = await import('../src/view/icons.js');
    const $ = id => document.getElementById(id);
    const parse = id => new DOMParser().parseFromString(decodeURIComponent($(id).href.split(',')[1]),'image/svg+xml');
    const sprite = parse('icon-sprite');
    const errors = [];
    for (const {id,spec,usage,state} of library) {
      const actual = drawIcon(spec);
      const button = document.querySelector('[data-glyph="'+id+'"]');
      const large = $('icon-art').querySelector('svg');
      for (const svg of [large,button.querySelector('svg')]) {
        if (svg.querySelector('.keyline')?.dataset.form!==spec.form) errors.push(id+' keyline');
        const copy = svg.cloneNode(true);
        copy.querySelectorAll('.unit-grid,.construction,.guides').forEach(e=>e.remove());
        if (!copy.isEqualNode(actual)) errors.push(id+' construction');
      }
      if (!large.querySelector('.guides') || $('icon-name').innerText!==spec.name ||
          $('icon-usage-note').textContent!==usage || $('icon-detail').dataset.icon!==id ||
          $('icon-live').hidden===!!state || (state && ($('icon-live').getAttribute('href')!=='patterns.html#state-'+state ||
          !states.includes(state)))) errors.push(id+' details');
      const samples = [...$('icon-samples').querySelectorAll('svg')];
      if (samples.length!==2 || !samples.every(svg=>svg.isEqualNode(actual))) errors.push(id+' sizes');
      const file = parse('icon-download').documentElement;
      if (+file.getAttribute('width')!==(id==='close' ? 20 : 32) ||
          file.getAttribute('height')!==file.getAttribute('width')) errors.push(id+' file size');
      for (const art of [file,sprite.getElementById('pool-'+id)]) {
        if (!art || art.getAttribute('viewBox')!==actual.getAttribute('viewBox') ||
            art.getAttribute('stroke-width')!==actual.getAttribute('stroke-width') ||
            art.childElementCount!==actual.childElementCount ||
            [...art.children].some((el,i)=>!el.isEqualNode(actual.children[i]))) errors.push(id+' export');
      }
      $('icon-next').click();
    }
    return [sprite.querySelectorAll('symbol').length,errors];
  },states);
  assert.deepEqual(proof,[55,[]]);
  await page.uncheck('#icon-keyline');
  await page.uncheck('#icon-lines');
  assert.equal(await page.locator('#icon-art svg :is(.unit-grid,.keyline,.axis):visible').count(),0);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('#icon-detail').getAttribute('data-icon'),'neon');
  await page.keyboard.press('Escape');
  await page.selectOption('#icon-family','Arcade');
  assert.equal(await buttons.count(),6);
  await page.click('[data-grid=false]');
  await page.selectOption('#icon-family','');
  await page.uncheck('#icon-light');
}

async function typographyCheck(page) {
  await page.waitForSelector('#typeproof[data-ready]', { timeout: 60000 });
  assert.equal(await page.locator('iframe.type-source').count(), 0);
  assert.equal(await page.locator('#type-faces .face-study').count(), 3);
  assert.equal(await page.locator('#type-faces .face-chart').count(), 3);
  await page.uncheck('.face-switch input');
  assert.equal(await page.locator('.face-chart path:visible').count(), 0);
  await page.check('.face-switch input');
  const examples = page.locator('.face-example:enabled .type-text');
  assert.equal(await examples.count(), 6);
  assert.equal(await examples.first().innerText(), 'Player 1 wins the rack');
  await examples.first().click();
  assert.equal(await page.locator('#type-position').innerText(), '1 / 6');
  await page.locator('#type-host article[data-ready=result]').first().waitFor();
  await page.click('#type-done');
  await page.click('#type-all');
  const rows = page.locator('#typeproof button');
  const styleCount = await rows.count();
  assert.equal(await page.locator('#type-all').innerText(), 'All ' + styleCount + ' styles ↓');
  await rows.nth(3).click();
  assert.equal(await page.locator('#type-position').innerText(), '4 / ' + styleCount);
  await page.click('#type-next');
  assert.equal(await page.locator('#type-position').innerText(), '5 / ' + styleCount);
  await page.click('#type-done');
  const signatures = () => page.locator('#typeproof .type-text').evaluateAll(els =>
    [...new Set(els.map(el => el.style.cssText))].sort());
  const styles = await signatures();
  assert.equal(styles.length, styleCount);
  await page.selectOption('#type-surface', '');
  assert.equal(await rows.count(), typeRoles.length);
  assert.equal(await page.locator('#typeproof .type-cell').count(), 2 * typeRoles.length);
  assert.ok(await page.locator('#typeproof .type-text').count() >= 260);
  assert.deepEqual(await signatures(), styles);
  assert.equal(await page.locator('#type-tokens code').count(), manifest.tokens.filter(t => t.group === 'text').length);
  const proof = selector => page.locator('[data-type="' + selector + '"]');
  assert.deepEqual(await proof('#endscore .s b').locator('.type-text').evaluateAll(els =>
    els.map(e => [e.style.fontSize, e.style.fontStretch, e.style.fontWeight])), [['40px','72%','800'],['28px','72%','800']]);
  assert.deepEqual(await proof('#status').first().locator('.type-text').evaluateAll(els => els.map(e => e.style.lineHeight)),
    ['20px', '20px']);
  assert.equal(await proof('#taphint').locator('.type-text').count(), 1);
  assert.equal(await proof('.glance b').locator('.type-text').first().innerText(), await page.evaluate(async () => {
    const doc = new DOMParser().parseFromString(await (await fetch('../doc.html')).text(), 'text/html');
    return doc.querySelector('.glance b').textContent;
  }));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  await page.selectOption('#type-surface', 'changes');
  assert.equal(await proof('#obwelcome .wordmark').count(), 0);
  await proof('#endscore .s b').click();
  await page.click('#type-devices [data-view=both]');
  for (const device of ['desktop', 'phone']) {
    const frame = page.frameLocator('#type-host [data-device=' + device + '][data-ready=result] iframe');
    const live = await frame.locator('#endscore .s b').first().evaluate(el => getComputedStyle(el).fontSize);
    assert.equal(live, device === 'phone' ? '28px' : '40px');
    assert.equal(await frame.locator('#endkick').evaluate(el => getComputedStyle(el).letterSpacing), '0.72px');
  }
  assert.equal(await page.locator('#type-host iframe').count(), 2);
  await page.click('#type-done');
  await page.locator('#type-detail').waitFor({ state: 'hidden' });
  await page.click('#type-reset');
  await page.selectOption('#type-family', 'Paper Mono');
  assert.ok(await rows.count() > 2);
  await page.fill('#find-type', '#logtext');
  assert.equal(await rows.count(), 1);
  await rows.first().click();
  await page.click('#type-devices [data-view=phone]');
  const log = page.frameLocator('#type-host [data-device=phone][data-ready=log-manual] iframe');
  assert.deepEqual(await log.locator('#logtext').evaluate(el => {
    const css = getComputedStyle(el);
    return [css.fontFamily.split(',')[0].replaceAll('"',''), css.fontSize, css.lineHeight];
  }), ['Paper Mono','12px','16px']);
  await page.click('#type-done');
  await page.click('#type-reset');
  await page.selectOption('#type-surface', 'Write-up');
  await proof('.toc a').click();
  await page.click('#type-devices [data-view=phone]');
  const nav = page.frameLocator('#type-host [data-device=phone][data-ready=article] iframe').locator('.toc');
  assert.ok(await nav.evaluate(el => el.scrollWidth > el.clientWidth &&
    [...el.children].every(a => a.scrollWidth <= a.clientWidth + 1)));
  await page.click('#type-done');
  await page.click('#type-reset');
}

async function uiColourCheck(page,touch) {
  const swatches = page.locator('#ui-list button');
  const names = manifest.tokens.filter(t => ['page','accent'].includes(t.group)).map(t => t.name);
  assert.deepEqual(await swatches.evaluateAll(all => all.map(b => b.dataset.role).sort()), names.sort());
  assert.ok(await swatches.evaluateAll(all => all.every(b =>
    b.style.getPropertyValue('--paint') === getComputedStyle(b).getPropertyValue(b.dataset.role).trim())));
  const ready = id => page.waitForFunction(id =>
    document.querySelectorAll('#colour-host [data-ready="' + id + '"]').length === 2,id);
  const frames = page.locator('#colour-host iframe');
  await page.click('#ui-list [data-role="--selection"]');
  assert.match(await page.locator('#colour-detail-content').innerText(),/via --ivory/);
  await page.click('#colour-open');
  await page.click('#colour-devices [data-view=both]');
  await ready('setup-eight');
  for (const frame of await frames.all()) {
    const setup = await frame.evaluate(f => {
      const css = s => f.contentWindow.getComputedStyle(f.contentDocument.querySelector(s));
      return {
        panel:css(':root').getPropertyValue('--bg2').trim(),
        yellow:css(':root').getPropertyValue('--accent').trim(),
        choice:css('.tile[aria-pressed=true]').boxShadow,
        opponent:css('.obseg label:has(:checked)').backgroundColor
      };
    });
    assert.equal(setup.panel,'#1b2128');
    assert.equal(setup.yellow,'#f6b40e');
    assert.ok(setup.choice.includes('rgb(241, 234, 210)'));
    assert.equal(setup.opponent,'rgb(241, 234, 210)');
  }
  assert.deepEqual(await frames.evaluateAll(fs=>fs.map(f=>f.contentWindow.innerWidth)),[1280,390]);
  await page.click('#ui-list [data-role="--tool-ink"]');
  await page.click('#colour-open');
  await ready('toolbar');
  const inks = await frames.evaluateAll(fs=>fs.map(f=>{
    const button = f.contentDocument.querySelector('.toolbar button.ic:enabled:not([aria-pressed=true],[aria-expanded=true])');
    return f.contentWindow.getComputedStyle(button).color;
  }));
  assert.deepEqual(inks,['rgb(211, 207, 198)','rgb(211, 207, 198)']);
  if (!touch) {
    for (const id of new Set([...roles.values()].map(r=>r.scene))) {
      await page.selectOption('#colour-scene',id);
      await ready(id);
    }
  }
  await page.click('#colour-reset');
}

async function colourCheck(page) {
  await page.waitForSelector('#colour-grid[data-ready]');
  const tiles = page.locator('#colour-grid .paint-chip');
  const values = await tiles.evaluateAll(all => all.map(el => el.style.getPropertyValue('--paint')));
  assert.ok(values.length >= 227);
  assert.ok(await page.evaluate(list => list.every(value => CSS.supports('color', value)),values));
  const names = await tiles.locator('span:nth-child(2)').allTextContents();
  for (const t of manifest.tokens.filter(t => ['page','accent','chart','shadow','depiction'].includes(t.group)))
    assert.ok(names.includes(t.name), 'Missing paint ' + t.name);
  assert.equal(await page.locator('#colour-balls .ball').count(),32);
  const light = page.locator('#colour-edge .lightmap');
  await page.uncheck('#colour-lamps');
  assert.equal(await light.isVisible(), false);
  await page.check('#colour-lamps');
  assert.equal(await light.isVisible(), true);
  for (const sample of await page.locator('[data-paint]').all()) {
    await sample.click();
    assert.ok(await page.locator('#colour-detail[open] li').count());
    await page.click('#colour-done');
  }
  for (const group of ['Cloth', 'Rails', 'Ball sets','Charts']) {
    await page.selectOption('#colour-group',group);
    assert.ok(await tiles.count() > 0);
    if (group === 'Ball sets') assert.equal(await tiles.count(), 18);
  }
  await page.click('#colour-clear');
  await page.fill('#colour-search','#f6b40e');
  assert.ok(await tiles.count() >= 2);
  await tiles.first().click();
  assert.ok((await page.locator('#colour-detail-content').innerText()).includes('src/view/scene.js'));
  assert.ok((await page.locator('.paint-related').innerText()).includes('--accent'));
  await page.click('#colour-next');
  assert.ok((await page.locator('#colour-position').innerText()).startsWith('2 / '));
  await page.click('#colour-done');
  await page.click('#colour-clear');
  const stripe = page.locator('#colour-balls [data-set=traditional] [data-ball="12"]');
  await stripe.click();
  assert.equal(await page.locator('#colour-detail code').textContent(), await stripe.locator('code').textContent());
  await page.click('#colour-open');
  await page.click('#colour-devices [data-view=both]');
  for (const key of ['cloth','railfin','metal']) await page.selectOption('#colour-' + key, {index:1});
  for (const device of ['desktop','phone']) {
    const frame = page.frameLocator('#colour-host [data-device=' + device + '][data-ready=rack] iframe');
    await frame.locator('#table[data-rail=black][data-metal=nickel] .ball[data-id="12"]').waitFor();
    assert.equal(await frame.locator('#set').inputValue(), 'traditional');
    assert.equal(await frame.locator('#cloth').inputValue(), 't760');
    assert.equal(await frame.locator('#table .ball').count(),16);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  await page.click('#colour-reset');
}

async function interfaceCheck(page) {
  await fieldCheck(page);
  const moments = {welcome:'#obwelcome', lesson:'#obcall', setup:'#obsetup', settings:'#set-view',
    cues:'#set-gear', choice:'#choicecard', result:'#endcard'};
  for (const [value, expected] of Object.entries(moments)) {
    if (value === 'welcome') await page.click('#open-moment');
    else await page.selectOption('#moment', value);
    for (const device of ['desktop', 'phone']) {
      await page.locator('#moment-host [data-device=' + device + '][data-ready="' + value + '"]').waitFor();
      const frame = page.frameLocator('#moment-host [data-device=' + device + '] iframe');
      await frame.locator(expected).waitFor();
      if (value === 'settings') {
        const toggles = frame.locator('#set-view .ui-switch__input[role=switch]');
        assert.equal(await toggles.count(), 6);
        assert.ok(await toggles.evaluateAll(list => list.every(el =>
          el.offsetWidth === 50 && el.offsetHeight === 30 && el.parentElement.offsetHeight === 48)));
      }
    }
    if (value === 'settings') {
      const desk = page.locator('#moment-host [data-device=desktop]');
      const guide = desk.frameLocator('iframe').locator('#guide');
      await guide.focus();
      const box = await guide.evaluate(el => el.getBoundingClientRect().toJSON());
      await desk.locator('dl').getByText(Math.round(box.width) + ' × ' + Math.round(box.height) + ' CSS px', { exact: true }).waitFor();
      await desk.locator('[data-look=focus-visible]').click();
      assert.equal(await guide.evaluate(el => getComputedStyle(el).outlineStyle), 'solid');
      await desk.locator('[data-look=""]').click();
      await guide.press('Space');
      assert.equal(await page.frameLocator('#moment-host [data-device=phone] iframe').locator('#guide').isChecked(), true);
      await desk.locator('dl').getByText(/^Off( · Focused)?$/).waitFor();
    }
  }
  await page.click('#close-moment');
  assert.equal(await page.locator('#moment-host iframe').count(), 0);
}

async function fieldCheck(page) {
  // A real press cancels the guide's post-font scroll back to #components.
  await page.locator('#geometry > summary').click();
  const field = page.locator('#field-sample');
  await field.scrollIntoViewIfNeeded();
  for (const rtl of [false, true]) {
    await page.locator('#rtl').setChecked(rtl);
    for (const wide of [false, true]) {
      await page.locator('#wide-inset').setChecked(wide);
      for (const index of [0,1]) {
        await field.selectOption({ index });
        await field.scrollIntoViewIfNeeded();
        const sample = await field.evaluate(el => {
          const box = el.getBoundingClientRect(), css = getComputedStyle(el);
          const caret = getComputedStyle(el.parentElement, '::after');
          const centre = parseFloat(caret.insetInlineEnd) + parseFloat(caret.width) / 2;
          const x = css.direction === 'rtl' ? box.left + centre : box.right - centre;
          return [css.appearance, box.height, css.paddingInlineStart, css.paddingInlineEnd, centre,
            document.elementFromPoint(x, box.y + box.height / 2) === el];
        });
        assert.deepEqual(sample, ['none', 48, '17px', wide ? '56px' : '47px', wide ? 33 : 24, true]);
      }
    }
  }
  await page.check('#unavailable');
  assert.ok(await field.isDisabled());
  await page.uncheck('#unavailable');
  await page.emulateMedia({ forcedColors: 'active' });
  assert.deepEqual(await field.evaluate(el => [getComputedStyle(el).appearance,
    getComputedStyle(el.parentElement, '::after').content]), ['auto', 'none']);
  await page.emulateMedia({ forcedColors: 'none' });
}

async function materialPlayCheck(page,touch) {
  await page.click('#views [data-view=cloth]');
  await page.selectOption('#fabric','worn');
  await page.click('#views [data-view=cue]');
  await page.selectOption('#study-cue','pl-purpleheart');
  await page.click('#materials a[href="#material-play"]');
  const ready = () => page.waitForSelector('#material-fire:enabled');
  const read = () => page.locator('#material-games iframe').evaluateAll(frames => frames.map(frame => {
    const w = frame.contentWindow, p = w.__pool;
    const table = w.document.querySelector('#table');
    return {
      width:w.innerWidth, snapshot:p.controller.snapshot(), build:p.model().cueBuild.id,
      shaft:table.dataset.cuePaint, cloth:table.dataset.clothPaint, replay:p.replay.state(),
      dots:w.getComputedStyle(table.querySelector('.dots')).transformStyle
    };
  }));
  await ready();
  const start = await read();
  assert.deepEqual(start.map(f=>f.width),touch ? [390] : [1280,390]);
  for (const f of start) {
    assert.equal(f.build,'pl-purpleheart');
    assert.equal(f.shaft,'purpleheart');
    assert.equal(f.cloth,'worn');
    assert.equal(f.dots,'preserve-3d');
    assert.deepEqual(f.snapshot,start[0].snapshot);
  }
  await page.click('#material-fire');
  await page.waitForSelector('#material-replay:enabled', {timeout:20000});
  const end = await read();
  assert.notDeepEqual(end[0].snapshot.balls,start[0].snapshot.balls);
  for (const f of end) assert.deepEqual(f.snapshot,end[0].snapshot);
  await page.click('#material-replay');
  assert.ok((await read()).every(x=>x.replay.active && x.replay.rate === .5));
  await page.click('#material-reset');
  await ready();
  assert.deepEqual((await read())[0].snapshot,start[0].snapshot);
  await page.selectOption('#material-shot','rack');
  await ready();
  assert.ok((await read()).every(f=>f.shaft === 'carbon' && f.snapshot.match.brk));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth),0);
}
