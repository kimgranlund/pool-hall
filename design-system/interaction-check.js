import assert from 'node:assert/strict';
import { STEP, FINE } from '../src/input/gestures.js';

export async function interactionCheck(page) {
  await reviewCheck(page);
  const host = page.locator('#interaction-game');
  const ready = () => host.locator('[data-ready="interaction"]').waitFor();
  const model = () => host.locator('iframe').evaluate(frame => {
    const { stroke, mode } = frame.contentWindow.__pool.model();
    return { ...stroke, mode };
  });
  const press = name => page.locator('#interaction-keys [data-action="' + name + '"]').click();
  await page.locator('#interaction-demo').scrollIntoViewIfNeeded();
  await ready();
  const start = await model();
  await press('aimLeft');
  assert.equal((await model()).phi, start.phi + STEP.aim);
  await page.locator('#interaction-fine').click();
  await press('aimRight');
  assert.equal((await model()).phi, start.phi + STEP.aim - STEP.aim * FINE);
  await press('tipUp');
  assert.equal((await model()).b, STEP.tip * FINE);
  // The inspector also follows direct game input.
  await page.frameLocator('#interaction-game iframe').locator('#table').press('ArrowUp');
  await page.locator('#interaction-steps output').getByText('52%', { exact:true }).waitFor();
  await press('shoot');
  assert.equal((await model()).mode, 'run');
  await page.locator('#interaction-reset').click();
  await ready();
  assert.deepEqual(await model(), start);
  const other = page.locator('#interaction-devices [aria-pressed="false"]');
  const device = await other.getAttribute('data-view');
  await other.click();
  await ready();
  assert.equal(await host.locator('article').getAttribute('data-device'), device);
  assert.deepEqual(await model(), start);
}

// Use browser input across the frame boundary, including the fitted (scaled) phone.
export async function reviewCheck(page) {
  const touch = await page.evaluate(() => matchMedia('(pointer:coarse)').matches);
  assert.equal(touch, page.viewportSize().width < 600, 'Expected pointer emulation');
  const device = touch ? 'phone' : 'desktop';
  const host = page.locator('#review-tables');
  const article = host.locator('[data-device=' + device + ']');
  const frame = article.frameLocator('iframe');
  const ready = async id => {
    await article.locator('.window').evaluate(el => el.scrollIntoView({ block:'center' }));
    await host.locator('[data-device=' + device + '][data-ready="' + id + '"]').waitFor();
  };
  await page.locator('#review-nav').scrollIntoViewIfNeeded();
  assert.equal(await page.inputValue('#review-category'), '');
  assert.equal(await page.locator('#review-action option').count(), 142);
  // The caret and both arrows can fit while the actual group name is clipped.
  const clipped = await page.locator('#review-category').evaluate(async select => {
    await document.fonts.ready;
    const style = getComputedStyle(select);
    const available = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    return [...select.options].map(o => o.label).filter(label => ctx.measureText(label).width > available);
  });
  assert.deepEqual(clipped, []);
  await page.selectOption('#review-category', 'Replay');
  assert.ok(await page.locator('#review-action option').count() < 142);
  await page.selectOption('#review-action', 'replay-step-by-a-quarter-second');
  await ready('replay-seek-500');
  // A selected 1:1 button keeps its own face. On touch the resting
  // face must also survive the tap that returns the frame to Fit.
  const zoom = article.locator('.view-heading button');
  const face = () => zoom.evaluate(b => [getComputedStyle(b).backgroundColor, b.offsetWidth, b.offsetHeight]);
  if (touch) {
    const idle = await face();
    await zoom.tap();
    await zoom.tap();
    assert.deepEqual(await face(), idle, 'no hover after returning to Fit');
  } else {
    await zoom.click();
    await page.mouse.move(0, 0);
    const selected = await face();
    await zoom.hover();
    assert.deepEqual(await face(), selected, 'selected zoom keeps its fill and dimensions');
    await zoom.click();
  }
  // Resizing changes the height of the host outside the iframe.
  await ready('replay-seek-500');
  const time = () => article.locator('iframe').evaluate(el => el.contentWindow.__pool.replay.state().t);
  const initial = await time();
  const step = frame.getByRole('button', { name:'Forward a quarter second' });
  if (touch) await step.tap();
  else await step.click();
  assert.ok(Math.abs(await time() - initial - .25) < 1e-6);
  await page.click('#review-reset');
  await ready('replay-seek-500');
  assert.equal(await time(), initial);
  await page.selectOption('#review-category', '');
  await page.selectOption('#review-action', 'referee-recover-a-jumped-ball');
  await ready('ref-jumped');
  await frame.locator('.ball[data-id="2"][data-returned]').waitFor();
  assert.match(await frame.locator('#status').textContent(), /The 2 is back .*foot spot/);
  await frame.locator('#table').press('ArrowLeft');
  assert.equal(await frame.locator('[data-returned]').count(), 0);
  const activate = async selector => {
    const button = frame.locator(selector);
    await article.locator('iframe').evaluate(el => el.scrollIntoView({ block:'center' }));
    await button.scrollIntoViewIfNeeded();
    // Centre the target in the outer page too. At 320 px the sticky
    // navigation can otherwise receive the tap meant for Done.
    const bounds = await button.boundingBox();
    assert.ok(bounds);
    await page.evaluate(y => scrollBy(0,y - innerHeight/2),bounds.y + bounds.height/2);
    if (touch) await button.tap();
    else await button.click();
  };
  await page.selectOption('#review-action', 'spin-step-the-tip-across-and-up');
  await ready('spin-stop-1');
  await frame.locator('#tipx').press('Shift+ArrowUp');
  await article.locator('.review-trace').getByText(/top 0.005 R/).waitFor();
  await page.selectOption('#review-action', 'game-shelf-open-more-options');
  await ready('setup-eight');
  await activate('[data-ob=more]');
  await frame.locator('#settings[open]').waitFor();
  await frame.locator('#game option[value=eight]:checked').waitFor({state:'attached'});
  await frame.locator('#p2').selectOption('club');
  await activate('#closesettings');
  await frame.locator('#settings').waitFor({state:'hidden'});
  await frame.locator('#obsetup [data-opp=club]:has(:checked)').waitFor();
  await page.selectOption('#review-action', 'replay-recover-a-refused-copy');
  await ready('replay-refused');
  const link = frame.locator('#sharelink');
  const address = await link.inputValue();
  assert.ok(address.length > 100);
  assert.deepEqual(await link.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, address.length]);
  await activate('#retryshare');
  await frame.locator('#sharefallback').waitFor({state:'hidden'});
  assert.equal(await link.evaluate(el => el.ownerDocument.defaultView.navigator.clipboard.text), address);
  await page.selectOption('#review-action', 'welcome-change-the-hints');
  await ready('welcome');
  const change = frame.locator('[data-ob=device]');
  await article.locator('iframe').evaluate(el => el.scrollIntoView({ block:'center' }));
  await change.scrollIntoViewIfNeeded();
  assert.ok(await change.evaluate(button => {
    const r = button.getBoundingClientRect();
    return button.contains(button.ownerDocument.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
  }));
  if (touch) await change.tap();
  else await change.click();
  assert.match(await article.locator('.review-trace').textContent(), touch ? /touch · Change/ : /mouse · Change/);
  if (!touch) assert.match(await host.locator('[data-device=phone] .review-trace').textContent(), /Waiting for input/);
  await page.selectOption('#review-state', 'welcome-keys');
  await ready('welcome-keys');
  assert.ok(page.url().endsWith('#try-welcome-change-the-hints/welcome-keys'));
  await page.click('#review-next');
  assert.ok(await page.textContent('#review-usage'));
  await page.click('#review-prev');
  await ready('welcome');
  await page.click('#review-index summary');
  await page.fill('#review-search', 'turn the cue');
  await page.click('a[href="#try-aim-turn-the-cue"]');
  await page.locator('#review-title', { hasText:'Turn the cue' }).waitFor();
  await ready('aim-straight');
  assert.equal(await page.inputValue('#review-category'), '');
  const table = frame.locator('#table');
  // A real drag must reach the framed table and change its shot, even when scaled.
  const angle = () => table.evaluate(el => el.ownerDocument.defaultView.__pool.model().stroke.phi);
  const before = await angle();
  const rect = await table.boundingBox();
  const x = rect.x + rect.width * .55, y = rect.y + rect.height * .45;
  if (!touch) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 50, { steps:4 });
    await page.mouse.up();
  } else if (page.context().browser().browserType().name() === 'chromium') {
    const session = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y }]);
    for (const delta of [20, 40, 60]) await send('touchMove', [{ x:x + delta, y }]);
    await send('touchEnd', []);
    await session.detach();
  } else {
    // WebKit's Playwright touch API only supplies taps.
    await table.press('ArrowLeft');
  }
  assert.notEqual(await angle(), before);
  await table.press('b');
  await article.locator('.review-trace').getByText(/no ball to call/).waitFor();
  await page.click('#review-reset');
  await ready('aim-straight');
  assert.match(await article.locator('.review-trace').textContent(), /No new message/);
  await page.click('#review-devices [data-view=both]');
  await ready('aim-straight');
  await host.locator('[data-device=desktop] .window').scrollIntoViewIfNeeded();
  await host.locator('[data-device=desktop][data-ready=aim-straight]').waitFor();
  assert.equal(await host.locator('iframe').count(), 2);

  // Find the action in the directory. Resize the running game, keeping the speed
  // change and the original toolbar buttons in the same document.
  await page.click('#review-index summary');
  await page.fill('#review-search', 'open more');
  await page.click('#review-list a[href="#try-toolbar-open-more"]');
  await page.locator('#review-title', { hasText:'Open More' }).waitFor();
  await ready('play-standard');
  const resize = article.locator('.review-resize');
  if (!touch) await resize.click();
  await activate('#morebtn');
  await activate('#speedbtn');
  await frame.locator('#moremenu:popover-open').waitFor();
  await resize.click();
  await frame.locator('#moremenu:popover-open').waitFor({ state:'detached' });
  assert.equal(await frame.locator('#speed').inputValue(), '0.5');
  assert.equal(await article.locator('iframe').evaluate(f => f.contentWindow.innerWidth), 1280);
  await page.click('#review-next');
  await ready('play-standard');
  assert.ok(page.url().endsWith('#try-toolbar-pin-the-key-legend'));
  await page.goto(new URL('#fix-spin-adjust-beside-the-cue-ball', page.url()).href);
  await page.locator('#review-title', {hasText:'Adjust beside the cue ball'}).waitFor();
  await ready('spin-follow-2');
  assert.ok(page.url().endsWith('#try-spin-adjust-beside-the-cue-ball/spin-follow-2'));
  assert.equal(await page.inputValue('#review-category'), '');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
}
