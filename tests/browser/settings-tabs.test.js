// The settings dialog's tabs in a real browser: Play first, one panel at a time, arrow keys and Home and End move
// between tabs (and never turn the aim), the last tab comes back next visit, Settings on the end card opens Play,
// and Controls lists the touch gestures on a phone but not with a mouse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

// Cross both sides of the stacked layout while Equipment stays open.
async function checkEquipmentColumns(page) {
  const original = page.viewportSize();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1280,800], [901,1100], [900,1100], [600,900], [441,760], [440,760], [390,844], [320,640], [600,390], [651,390]]) {
    await page.setViewportSize({ width, height });
    const fields = await page.locator('#set-gear select').evaluateAll(selects => selects.map(select => {
      const label = select.labels[0], box = select.getBoundingClientRect(), text = label.getBoundingClientRect();
      const css = getComputedStyle(select);
      return { id: select.id, left: box.left, right: box.right, stacked: text.bottom <= box.top,
        labelStart: text.left + parseFloat(getComputedStyle(label).paddingInlineStart),
        valueStart: box.left + parseFloat(css.borderInlineStartWidth) + parseFloat(css.paddingInlineStart) };
    }));
    const [pockets, cloth] = fields;
    assert.equal(pockets.id, 'pockets');
    assert.equal(cloth.id, 'cloth');
    assert.equal(pockets.left, cloth.left, `Table field starts at ${width}px`);
    assert.equal(pockets.right, cloth.right, `Table field ends at ${width}px`);
    for (const field of fields) {
      if (width <= 650 || (width <= 900 && height >= width && !['railfin','metal'].includes(field.id)))
        assert.ok(field.stacked, `${field.id} stacks at ${width}px`);
      if (field.stacked) assert.equal(field.labelStart, field.valueStart, `${field.id} text edge at ${width}px`);
    }
  }
  await page.setViewportSize(original);
}

// The long Equipment tab must not leave a shorter tab scrolled to its end.
async function checkTabScroll(page, touch) {
  const activate = id => touch ? page.tap(id) : page.click(id);
  await activate('#tab-gear');
  await page.locator('#set').scrollIntoViewIfNeeded();
  await activate('#tab-view');
  const visible = el => {
    const box = el.getBoundingClientRect();
    return box.top >= document.querySelector('.sethead').getBoundingClientRect().bottom
      && box.bottom <= document.querySelector('#settings').getBoundingClientRect().bottom;
  };
  assert.ok(await page.locator('#previewlen').evaluate(visible), 'Prediction starts below the tabs');
  await page.focus('#bleedset');
  for (let i = 0; i < 20; i++) {
    const field = page.locator(':focus');
    assert.ok(await field.evaluate(visible), `focus on ${await field.getAttribute('id')} is unobscured`);
    if (await field.getAttribute('id') === 'previewlen') return;
    await page.keyboard.press('Shift+Tab');
  }
  assert.fail('Shift+Tab never reached Prediction');
}

test('settings tabs: Play, Equipment, Aim & view, Controls', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    const shown = () => page.evaluate(() => ({
      tab: document.querySelector('#settings [role=tab][aria-selected=true]')?.getAttribute('data-tab'),
      panels: [...document.querySelectorAll('#settings [role=tabpanel]')].filter(p => !p.hidden).map(p => p.id),
      focus: document.activeElement?.getAttribute('data-tab') ?? document.activeElement?.id,
    }));
    await page.click('#settingsbtn');
    assert.deepEqual((await shown()).panels, ['set-play'], 'Play opens first, alone');
    assert.ok(await page.locator('#game').isVisible() && await page.locator('#logbtn').isVisible(), 'Play holds the game and the game log');
    assert.match(await page.textContent('#gamehint'), /To reverse the last restart, close Settings and select Undo\./);
    assert.equal(await page.textContent('#racehint'), 'Racks to win. Open play has no limit.');
    assert.ok(!(await page.locator('#pockets').isVisible()), 'equipment is on its own tab');

    // Opening and closing the native popup, including from the keyboard,
    // turns the caret independently of the focus ring.
    const game = page.locator('#game');
    const caret = open => page.waitForFunction(expected => {
      const field = document.querySelector('#game');
      const icon = getComputedStyle(field.parentElement,'::after');
      return field.matches(':open') === expected && new DOMMatrix(icon.transform).a === (expected ? -1 : 1);
    },open);
    await game.press('Alt+ArrowDown');
    await caret(true);
    await game.blur();
    await caret(false);
    await game.focus();
    await caret(false);
    await page.emulateMedia({ forcedColors:'active' });
    assert.deepEqual(await game.evaluate(el => [getComputedStyle(el).appearance,
      getComputedStyle(el.parentElement,'::after').content]), ['auto','none']);
    await page.emulateMedia({ forcedColors:'none' });

    await page.click('#tab-gear');
    assert.deepEqual(await shown(), { tab: 'gear', panels: ['set-gear'], focus: 'gear' });
    assert.ok(await page.locator('#pockets').isVisible() && await page.locator('#cue-break').isVisible() && await page.locator('#set').isVisible(), 'Equipment holds the table, the cues and the balls');
    await checkEquipmentColumns(page);

    // the arrow keys move between tabs and wrap; they turn no aim while the dialog is open
    const aim = await page.evaluate(() => window.__pool.model().aim.phi);
    await page.keyboard.press('ArrowRight');
    assert.deepEqual(await shown(), { tab: 'view', panels: ['set-view'], focus: 'view' }, 'ArrowRight goes to Aim & view');
    assert.ok(await page.locator('#tab-view').evaluate(tab =>
      tab.matches('.ui-tabs__tab:focus-visible') && getComputedStyle(tab).outlineStyle === 'none' &&
      getComputedStyle(tab.parentElement).outlineWidth === '3px'), 'one keyboard ring on the shared track');
    assert.ok(await page.locator('#spots').isVisible() && await page.locator('#bleedset').isVisible(), 'the dotted cue ball and the phone layout are under Aim & view');
    await page.keyboard.press('End');
    assert.equal((await shown()).tab, 'ctl');
    await page.keyboard.press('ArrowRight');
    assert.equal((await shown()).tab, 'play', 'ArrowRight wraps to Play');
    await page.keyboard.press('ArrowLeft');
    assert.equal((await shown()).tab, 'ctl', 'ArrowLeft wraps to Controls');
    assert.equal(await page.evaluate(() => window.__pool.model().aim.phi), aim, 'arrow keys in the tabs turn no aim');
    assert.ok(await page.locator('#keyhelp dt').first().isVisible(), 'Controls lists the keys');
    const help = await page.textContent('#keyhelp');
    assert.match(help, /click or tap on empty cloth leaves the aim/i);
    assert.match(help, /click or tap an object ball.*click or tap a pocket/i);
    assert.ok(!(await page.locator('#touchhelp').isVisible()), 'with a mouse, no touch gestures');
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('#set-ctl:focus').count(), 'Controls is keyboard scrollable');
    await checkTabScroll(page, false);
    await page.click('#tab-gear');
    const pockets = page.getByRole('combobox', { name: /Pocket widths/ });
    const mouth = page.locator('label[for=pockets] svg[aria-hidden=true]');
    assert.equal(await pockets.inputValue(), 'regulation');
    const regular = await mouth.innerHTML();
    await pockets.selectOption('matchroom');
    await page.waitForFunction(before => document.querySelector('label[for=pockets] svg')?.innerHTML !== before, regular);
    const tight = await mouth.innerHTML();
    assert.notEqual(tight, regular);
    for (const value of ['tv', 'protight']) {
      await pockets.selectOption(value);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
      assert.equal(await mouth.innerHTML(), tight, value);
    }
    // Undo restores the model without firing a change event on the select.
    await page.evaluate(() => {
      const c = window.__pool.controller;
      c.restore({ ...c.snapshot(), pockets: 'regulation' });
    });
    await page.waitForFunction(() => document.querySelector('#pockets').value === 'regulation');
    assert.equal(await mouth.innerHTML(), regular, 'the pocket symbol follows the restored setting');
    await page.keyboard.press('Escape');
    assert.ok(!(await page.locator('#settings').isVisible()), 'Escape closes the dialog');

    // the last tab comes back next visit
    await page.reload(); await page.waitForSelector('.ball[data-id="0"]');
    await page.click('#settingsbtn');
    assert.equal((await shown()).tab, 'gear', 'the tab last shown comes back');
    await page.click('#closesettings');
    // Settings on the end card opens Play, with the game picker focused
    await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#endchange')).click());
    assert.deepEqual(await shown(), { tab: 'play', panels: ['set-play'], focus: 'game' }, 'Settings opens Play');
    assert.deepEqual(errors, []);

    // on a phone, Controls lists the touch gestures
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await ctx.newPage(); await openTable(phone, srv.url);
    await phone.evaluate(() => /** @type {HTMLDialogElement} */ (document.querySelector('#settings')).showModal());
    await phone.tap('#tab-ctl');
    assert.ok(await phone.locator('#touchhelp').isVisible(), 'a phone shows the touch gestures');
    assert.match(await phone.locator('#touchhelp').textContent(), /Pull back on the cue/);
    assert.match(await phone.locator('#touchhelp').textContent(), /Tap empty cloth.*Tap an object ball.*Tap a pocket/s);
    for (const selector of ['#touchhelp', '#keyhelp']) {
      const help = await phone.textContent(selector);
      assert.match(help, /Phone layout on, .*?(?:show or hide|tap empty cloth)/i);
      assert.match(help, /Tap the cue ball.*?Phone layout on, open the spin control/i);
      assert.match(help, /Show spin, cue angle and power on the toolbar/);
    }
    const box = await phone.locator('#settings [role=tablist]').boundingBox();
    assert.ok(box && box.width <= 390, `the four tabs fit a phone: ${box?.width}`);
    // the tabs are a Thumb segmented control: 38 px segments whose hit area (::before) reaches into the track, 44 px or more both ways
    for (const t of await phone.locator('#settings [role=tab]').all()) {
      const { hit, fits } = await t.evaluate(e => {
        const h = getComputedStyle(e, '::before'), r = document.createRange(); r.selectNodeContents(e);
        const b = e.getBoundingClientRect(), text = r.getBoundingClientRect();
        return { hit: { w: parseFloat(h.width), h: parseFloat(h.height) }, fits: text.left >= b.left && text.right <= b.right };
      });
      assert.ok(hit.w >= 44 && hit.h >= 44 && fits, `${await t.textContent()} is a 44 px target and its label fits: ${JSON.stringify(hit)}`);
    }
    // a switch's box is the 48 px target, and a hint keeps the width: a select with one goes under its label
    await checkTabScroll(phone, true);
    const target = phone.locator('.ui-switch:has(#guide)');
    const input = target.getByRole('switch', { name: /Aim guide/ });
    const sw = await target.boundingBox(), track = await input.boundingBox();
    assert.ok(sw && sw.height === 48 && sw.width === 50, 'the switch keeps its full tap target');
    assert.ok(track && track.height === 30 && track.width === 50 && track.y - sw.y === 9, 'the track is centred');
    const checked = await input.isChecked();
    await target.tap({ position:{ x:25, y:3 } });
    assert.equal(await input.isChecked(), !checked, 'the inset above the track toggles the setting');
    await phone.tap('label[for=guide]');
    assert.equal(await input.isChecked(), checked, 'the visible name toggles the same switch');
    await phone.tap('#tab-play');
    const [lab, sel] = [await phone.locator('label[for=game]').boundingBox(), await phone.locator('#game').boundingBox()];
    assert.ok(lab && sel && sel.y >= lab.y + lab.height - 1, 'on a phone the game picker sits under its label and hint');
    await phone.setViewportSize({ width:320, height:568 });
    await phone.tap('#lessonsbtn');
    const list = phone.locator('#lessonlist');
    assert.equal(await list.locator('[data-start-lesson]').count(), 6);
    assert.ok(await list.locator('.setbody').evaluate(el => el.scrollWidth <= el.clientWidth));
    await phone.keyboard.press('Escape');
    assert.ok(await phone.locator('#settings[open]').isVisible());
    await phone.tap('#lessonsbtn');
    await phone.tap('#start-lesson-angle');
    await phone.waitForSelector('.game[data-lesson=lesson-angle]');
    assert.equal(await phone.locator('dialog[open]').count(), 0);
    await phone.tap('[data-ob=raise]');
    await phone.waitForSelector('.game[data-lesson=lesson-call]');
    await phone.tap('#settingsbtn');
    await phone.tap('#lessonsbtn');
    assert.match(await list.locator('label[for=start-lesson-angle]').innerText(), /Passed/);
    assert.match(await list.locator('label[for=start-lesson-call]').innerText(), /In progress/);
    await phone.tap('#lessonsall');
    await phone.waitForSelector('.game[data-lesson=lesson-aim]');
    assert.deepEqual(await phone.evaluate(() => window.__pool.onboarding.state().passed), ['lesson-angle']);
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
});

test('settings: a delayed log write cannot replace a newer result, and Retry preserves the original text', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await openTable(page, srv.url);
    await page.evaluate(() => {
      window.writes = [];
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: text => new Promise((resolve, reject) => window.writes.push({ text, resolve, reject }))
      } });
    });
    await page.click('#settingsbtn');
    const copy = page.getByRole('button', { name: 'Copy game log', exact: true });
    assert.equal(await copy.getAttribute('aria-describedby'), 'loghint');
    assert.match(await page.textContent('#loghint'), /500 recent shots/);
    await copy.click();
    assert.match(await page.textContent('#lognote'), /No shots yet/);
    assert.equal(await page.evaluate(() => window.writes.length), 0);
    await page.click('#closesettings');
    await page.evaluate(() => {
      const c = window.__pool.controller;
      c.setPower(.3); c.fire();
      for (let i = 0; i < 120 && c.model().mode === 'run'; i++) c.tick(.1);
    });
    await page.waitForFunction(() => window.__pool.log.shots().length === 1);
    await page.click('#settingsbtn');
    await page.click('#logbtn');
    await page.click('#logbtn');
    await page.evaluate(() => { window.writes[1].resolve(); window.writes[0].reject(); });
    assert.match(await page.textContent('#lognote'), /Copied 1 shot/);
    assert.ok(await copy.isVisible());
    assert.ok(await page.locator('#logtext').isHidden());
    await page.click('#logbtn');
    await page.evaluate(() => window.writes[2].reject());
    assert.ok(await copy.isVisible());
    assert.ok(await page.locator('#logtext').evaluate(el => el.value.length && el.selectionStart === 0 && el.selectionEnd === el.value.length));
    await page.click('#retrylog');
    assert.equal(await page.evaluate(() => window.writes[3].text === window.writes[2].text), true);
    await page.click('#closesettings');
    await page.click('#settingsbtn');
    await page.evaluate(() => window.writes[3].resolve());
    assert.ok(await page.locator('#lognote').isHidden());
    assert.equal(await page.inputValue('#logtext'), '');
  } finally { await browser.close(); await srv.close(); }
});

test('settings: changing equipment, targets and sound gives feedback without spending a stroke', async () => {
  const srv = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await openTable(page, srv.url, 'club');
    if (!await page.locator('#settingsbtn').isVisible()) await page.tap('#table');
    await page.tap('#settingsbtn');
    await page.selectOption('#race', '7');
    assert.equal(await page.textContent('#racenote'), 'New match. First to 7 racks.');
    await page.selectOption('#game', 'drill:stop');
    await page.waitForSelector('#racewrap', {state:'hidden'});
    assert.ok(await page.locator('#p2').isHidden());
    await page.tap('#tab-gear');
    assert.match(await page.textContent('#cuecard .hand th'), /^Playing cue.*in hand$/, 'Stop shot uses the playing cue');
    await page.tap('#tab-play');
    await page.selectOption('#game', 'straight');
    await page.waitForSelector('#goal');
    assert.equal(await page.textContent('#racelabel'), 'Games to win');
    assert.equal(await page.textContent('#racehint'), 'Open play has no limit.');
    assert.equal(await page.inputValue('#p2'), 'club');
    await page.selectOption('#race', '3');
    assert.equal(await page.textContent('#racenote'), 'New match. First to 3 games.');
    await page.selectOption('#goal', '100');
    assert.match(await page.textContent('#goalnote'), /100 points per game/);
    await page.selectOption('#race', '0');
    assert.match(await page.textContent('#racenote'), /Open play/);
    await page.tap('#tab-gear');
    await page.selectOption('#cloth', 't760');
    await page.waitForFunction(() => document.querySelector('#clothhint').textContent.includes('farther'));
    await page.selectOption('#railfin', 'black');
    await page.selectOption('#metal', 'nickel');
    await page.waitForSelector('#finish-table[data-rail=black][data-metal=nickel] .casting');
    await page.selectOption('#cue-break', 'brk-maple');
    assert.ok((await page.textContent('#rating-break')).includes(await page.locator('#cuecard .rt').first().evaluate(el => el.lastChild.textContent)));
    await page.selectOption('#set', 'traditional');
    await page.tap('#tab-view');
    assert.ok(await page.isChecked('#spots'));
    await page.selectOption('#previewlen', 'off');
    assert.ok(await page.locator('#ghostkey').isVisible());
    await page.tap('#guide');
    assert.ok(await page.locator('#nomarks').isVisible());
    await page.selectOption('#volume', '0.5');
    const before = await page.evaluate(() => window.__pool.audio.state().scheduled);
    await page.tap('#teststrike');
    await page.waitForFunction(() => document.querySelector('#testnote').textContent.includes('Medium'));
    assert.equal(await page.evaluate(() => window.__pool.audio.state().scheduled), before + 1);
    assert.equal(await page.evaluate(() => window.__pool.log.shots().length), 0);
    await page.tap('#sound');
    assert.ok(await page.isDisabled('#teststrike'));
  } finally { await browser.close(); await srv.close(); }
});

test('settings: a slow break locks live changes until the balls stop on desktop and phone', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1300, height: 900 },
        isMobile: mobile, hasTouch: mobile });
      await openTable(page, srv.url);
      if (!await page.locator('#settingsbtn').isVisible()) await page.tap('#table');
      await page.click('#settingsbtn');
      await page.selectOption('#game', 'straight');
      await page.waitForSelector('#goal');
      // The computer can shoot while a live picker has keyboard focus.
      await page.focus('#goal');
      await page.evaluate(() => {
        const c = window.__pool.controller;
        c.setTimeScale(.1); c.setPower(.9); c.fire();
      });
      await page.waitForSelector('#gamewait');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'tab-play');
      await page.click('#closesettings');
      if (!await page.locator('#settingsbtn').isVisible()) await page.tap('#table');
      await page.click('#settingsbtn');
      await page.waitForSelector('#gamewait');
      const before = await page.evaluate(() => {
        const { match, pockets } = window.__pool.model();
        return { game: match.game, race: String(match.race), goal: String(match.goal), pockets };
      });
      for (const [id, value] of Object.entries({ game: 'eight', race: '7', goal: '100', pockets: 'matchroom' })) {
        if (id === 'pockets') await page.click('#tab-gear');
        const field = page.locator('#' + id);
        assert.ok(await field.isVisible() && await field.isDisabled(), id);
        // A queued change from a picker that opened before the shot must also be rejected.
        await field.evaluate((select, value) => { select.value = value; select.dispatchEvent(new Event('change')); }, value);
        assert.equal(await field.inputValue(), before[id]);
      }
      assert.ok(await page.isVisible('#pocketwait'));
      assert.deepEqual(await page.locator('#set-play .length-note').allTextContents(), ['', '', '']);
      assert.deepEqual(await page.evaluate(() => {
        const { match, pockets } = window.__pool.model();
        return { game: match.game, race: String(match.race), goal: String(match.goal), pockets };
      }), before);
      await page.evaluate(() => {
        const c = window.__pool.controller;
        c.setTimeScale(1);
        for (let i = 0; i < 300 && c.model().mode === 'run'; i++) c.tick(.1);
      });
      await page.waitForSelector('#pockets:enabled');
      assert.ok(await page.isHidden('#pocketwait'));
      await page.click('#tab-play');
      assert.ok(await page.isHidden('#gamewait'));
      for (const id of ['game', 'goal', 'race']) assert.ok(await page.isEnabled('#' + id), id);
      await page.selectOption('#goal', '100');
      assert.equal(await page.textContent('#goalnote'), 'New match. 100 points per game.');
      assert.equal(await page.evaluate(() => window.__pool.model().match.goal), 100);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
