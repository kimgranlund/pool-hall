// The on-table controls Kim specified: plain drag turns the aim (never points it), Cmd/Ctrl drag loads power by distance in any direction, Shift drags at one tenth, Cmd/Ctrl+Shift shows the
// mini controls and drags spin, V held drags the cue angle (Shift: a tenth), Option does nothing, Cmd/Ctrl drags a stroke that
// shoots on release (Esc cancels), C+click calls a ball; plus keys, undo/redo, settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { aimAt, cancelTouch, centre, pickGame, stroke, openTable, showShotControls } from './ui.js';

const model = page => page.evaluate(() => { const m = window.__pool.model(); return { mode: m.mode, stroke: { ...m.stroke }, picks: { ...m.picks }, canUndo: m.canUndo, canRedo: m.canRedo, hit: m.aim.hit, msg: m.match.msg, choice: !!m.match.choice, cueOn: m.balls[0].on, cueX: m.balls[0].x }; });

test('table controls and keys', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    // A system interruption ends a held chevron without generating a click.
    // The next keyboard activation must still move exactly one step.
    const phone = await browser.newPage({ viewport:{width:390, height:844}, isMobile:true, hasTouch:true });
    await openTable(phone, srv.url + '#play');
    assert.equal(await phone.evaluate(() => matchMedia('(pointer:coarse)').matches), true);
    await phone.keyboard.press('h');
    const left = phone.locator('#nudgel');
    await left.waitFor();
    await left.tap({ trial:true });   // wait for the toolbar slide
    const point = await centre(phone, '#nudgel');
    const session = await phone.context().newCDPSession(phone);
    const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [point]);
    await cancelTouch(phone, session);
    const initial = (await model(phone)).stroke.phi;
    await left.press('Enter');
    const delta = (await model(phone)).stroke.phi - initial;
    assert.ok(Math.abs(delta - 0.05*Math.PI/180) < 1e-9, 'Enter after a cancelled chevron press steps once');
    await phone.locator('#spinbtn').tap();
    await phone.locator('#paddot').tap({ trial:true });
    const pos = await centre(phone, '#paddot');
    const start = (await model(phone)).stroke;
    await send('touchStart', [pos]);
    for (const shift of [12, 24, 36]) await send('touchMove', [{ x:pos.x + shift, y:pos.y }]);
    await phone.waitForFunction(() => window.__pool.model().stroke.a > 0.1, null, { timeout:2000 });
    await cancelTouch(phone, session);
    assert.deepEqual((await model(phone)).stroke, start, 'cancelled touch restores the tip');
    await phone.close();

    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    await page.waitForSelector('.ball[data-id="0"]');
    await pickGame(page, 'nine');
    const cue = await centre(page, '.ball[data-id="0"]');

    // plain drag: once the pointer moves, it turns the aim around the cue ball (aimAt drags an arc); it never points the cue
    await aimAt(page, cue.x + 300, cue.y);
    let phi0 = (await model(page)).stroke.phi;
    assert.ok(Math.abs(phi0) < 0.01, `aim along the string: ${phi0}`);
    // hover alone no longer moves the aim
    await page.mouse.move(cue.x + 300, cue.y - 200);
    assert.equal((await model(page)).stroke.phi, phi0, 'hover does not aim');
    // a click, or a press that wobbles under 4 px, leaves the aim alone
    await page.mouse.click(cue.x + 150, cue.y - 100);
    await page.mouse.move(cue.x + 120, cue.y + 90); await page.mouse.down(); await page.mouse.move(cue.x + 122, cue.y + 92); await page.mouse.up();
    assert.equal((await model(page)).stroke.phi, phi0, 'a click does not re-aim');
    // a drag pressed on the other side of the table turns the aim by the pointer's turn around the cue ball, and never points at it
    { const p0 = [cue.x - 200, cue.y + 150], p1 = [cue.x - 150, cue.y + 200];
      await page.mouse.move(p0[0], p0[1]); await page.mouse.down(); await page.mouse.move(p1[0], p1[1], { steps: 10 }); await page.mouse.up();
      const phi = (await model(page)).stroke.phi, ptr = Math.atan2(-(p1[1] - cue.y), p1[0] - cue.x) - Math.atan2(-(p0[1] - cue.y), p0[0] - cue.x);
      assert.ok(Math.abs((phi - phi0) - ptr) < 0.01, `turned ${(phi - phi0).toFixed(3)} vs the pointer's ${ptr.toFixed(3)}`);
      assert.ok(Math.abs(phi) < 1, `the cue was not pointed at the pointer (which is behind the ball): aim ${phi.toFixed(2)}`);
      await aimAt(page, cue.x + 300, cue.y);
      phi0 = (await model(page)).stroke.phi; assert.ok(Math.abs(phi0) < 0.01, "turned back along the string"); }

    // Shift drag: a pointer turn of θ around the cue ball turns the aim by θ/10, with no jump at the press
    await page.keyboard.down('Shift');
    await page.mouse.move(cue.x + 300, cue.y); await page.mouse.down();
    assert.equal((await model(page)).stroke.phi, phi0, 'Shift press keeps the aim');
    const th = Math.atan2(100, 300);
    await page.mouse.move(cue.x + 300, cue.y - 100, { steps: 8 }); await page.mouse.up();
    await page.keyboard.up('Shift');
    const phi1 = (await model(page)).stroke.phi;
    assert.ok(Math.abs((phi1 - phi0) - th/10) < 0.002, `fine turn ${(phi1 - phi0).toFixed(4)} vs ${(th/10).toFixed(4)}`);

    // Ctrl+Shift held (Cmd+Shift on a Mac): the pod shows the face and the cue angle, the legend lights spin
    await page.mouse.move(cue.x + 150, cue.y + 120);
    await page.keyboard.down('ControlOrMeta'); await page.keyboard.down('Shift');
    await page.mouse.move(cue.x + 151, cue.y + 120);
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'spin');
    assert.ok(await page.locator('.pod .face').isVisible() && await page.locator('.pod .side').isVisible(), 'pod shows face and angle');
    // Ctrl+Shift drag right and up: right english and follow, at full rate, and no stroke loads
    await page.mouse.down(); await page.mouse.move(cue.x + 175, cue.y + 100, { steps: 5 });
    assert.equal((await model(page)).mode, 'adjust', 'a spin drag adjusts the tip and loads no stroke');
    await page.mouse.up();
    let s = (await model(page)).stroke;
    assert.ok(s.a > 0.2 && s.b > 0.15 && s.theta === 0, `tip ${s.a.toFixed(2)}, ${s.b.toFixed(2)}, angle ${s.theta}`);
    await page.keyboard.up('Shift'); await page.keyboard.up('ControlOrMeta');
    // Option (Alt) does nothing: Claude's artifact viewer opens commenting with it
    await page.keyboard.down('Alt'); await page.mouse.move(cue.x + 150, cue.y + 121);
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'aim', 'Alt picks no tool');
    await page.keyboard.up('Alt');
    // V held, drag up: raise the cue
    await page.keyboard.down('v');
    await page.mouse.move(cue.x + 150, cue.y + 120);
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'angle');
    assert.ok(await page.locator('.pod .side').isVisible(), 'pod shows the cue angle');
    await page.mouse.down(); await page.mouse.move(cue.x + 150, cue.y + 60, { steps: 5 }); await page.mouse.up();
    // V+Shift drag up: a tenth as far
    await page.keyboard.down('Shift');
    { const t0 = (await model(page)).stroke.theta;
      await page.mouse.down(); await page.mouse.move(cue.x + 150, cue.y + 0, { steps: 5 }); await page.mouse.up();
      const d = ((await model(page)).stroke.theta - t0)*180/Math.PI;
      assert.ok(Math.abs(d - 1.5) < 0.1, `fine cue angle step ${d.toFixed(2)}°`); }
    await page.keyboard.up('Shift'); await page.keyboard.up('v');
    s = (await model(page)).stroke;
    assert.ok(Math.abs(s.theta*180/Math.PI - 16.5) < 0.5, `elevation ${(s.theta*180/Math.PI).toFixed(1)}°`);
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'aim', 'letting go of V ends the angle tool');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.pod')).display === 'none', null, { timeout: 500 });   // next frame

    // Reserve the stroke gesture on press, but keep the loaded power until it arms.
    await page.keyboard.press('r');
    const loaded = (await model(page)).stroke.pull;
    assert.ok(loaded > 0);
    await page.keyboard.down('ControlOrMeta');
    await page.mouse.move(cue.x + 200, cue.y); await page.mouse.down();
    await page.mouse.move(cue.x + 203, cue.y, { steps: 3 });
    const held = (await model(page)).stroke.pull;
    await page.mouse.up(); await page.keyboard.up('ControlOrMeta');
    assert.equal((await model(page)).mode, 'aim', '3 px of travel never shoots');
    assert.equal(held, loaded);
    assert.equal((await model(page)).stroke.pull, loaded);
    await page.keyboard.press('f');
    // Ctrl drag loads power without moving the aim; Esc cancels and release then does nothing
    const before = (await model(page)).stroke.phi;
    await page.keyboard.down('ControlOrMeta');
    await page.mouse.move(cue.x + 200, cue.y); await page.mouse.down(); await page.mouse.move(cue.x + 120, cue.y, { steps: 5 });
    const loading = await model(page);
    assert.ok(loading.mode === 'pull' && loading.stroke.pull > 0.1 && loading.stroke.phi === before, `loading: ${JSON.stringify(loading.stroke)}`);
    assert.ok(await page.locator('.pod .pw').isVisible(), 'pod shows the power bar');
    // Shift pressed mid-stroke makes it fine; it does not turn the drag (or the pod) into spin
    await page.keyboard.down('Shift'); await page.mouse.move(cue.x + 110, cue.y, { steps: 2 });
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'power', 'Shift mid-stroke keeps the stroke tool');
    assert.equal(await page.locator('#table').getAttribute('data-fine'), 'true', 'Shift mid-stroke shows fine');
    assert.ok(await page.locator('.pod .pw').isVisible(), 'the power bar stays up with Shift');
    await page.keyboard.press('Escape'); await page.mouse.up(); await page.keyboard.up('Shift'); await page.keyboard.up('ControlOrMeta');
    assert.equal((await model(page)).mode, 'aim', 'Esc cancelled the stroke');
    // letting go of Ctrl (Cmd on a Mac) mid-stroke calls it off and drops the power; the release after it shoots nothing
    { const shots = (await model(page)).canUndo;
      await page.keyboard.down('ControlOrMeta'); await page.mouse.move(cue.x + 200, cue.y); await page.mouse.down();
      await page.mouse.move(cue.x + 120, cue.y, { steps: 5 });
      assert.ok((await model(page)).stroke.pull > 0.1, 'power loaded');
      await page.keyboard.up('ControlOrMeta');
      let m = await model(page);
      assert.ok(m.mode === 'aim' && m.stroke.pull === 0, `Ctrl let go: ${m.mode}, pull ${m.stroke.pull}`);
      await page.mouse.move(cue.x + 100, cue.y, { steps: 3 }); await page.mouse.up();
      m = await model(page);
      assert.ok(m.mode === 'aim' && m.stroke.pull === 0 && m.canUndo === shots, `no shot after: ${m.mode}, pull ${m.stroke.pull}`);
      assert.equal(await page.locator('#table').getAttribute('data-tool'), 'aim', 'back to the aim tool'); }
    // a stroke drag loads by distance from the press in any direction: sideways and forward load the same as back
    { const pulls = [];
      for (const [dx, dy] of [[-80, 0], [0, -80], [80, 0]]) {
        await page.keyboard.down('ControlOrMeta'); await page.mouse.move(cue.x + 200, cue.y + 100); await page.mouse.down();
        await page.mouse.move(cue.x + 200 + dx, cue.y + 100 + dy, { steps: 5 }); pulls.push((await model(page)).stroke.pull);
        await page.keyboard.press('Escape'); await page.mouse.up(); await page.keyboard.up('ControlOrMeta'); }
      assert.ok(pulls[0] > 0.1 && pulls.every(v => Math.abs(v - pulls[0]) < 0.01), `pull by distance, any way: ${pulls.map(v => v.toFixed(3))}`); }
    // Ctrl, press, then Shift before the pointer has really moved: that is Ctrl+Shift, a spin drag, and release shoots nothing
    { const a0 = (await model(page)).stroke.a;
      await page.keyboard.down('ControlOrMeta'); await page.mouse.move(cue.x + 200, cue.y); await page.mouse.down();
      await page.keyboard.down('Shift'); await page.mouse.move(cue.x + 160, cue.y, { steps: 6 });
      const mid = await model(page);
      assert.ok(mid.mode === 'adjust' && mid.stroke.pull === 0, `late Shift: ${mid.mode}, pull ${mid.stroke.pull}`);
      assert.equal(await page.locator('#table').getAttribute('data-tool'), 'spin');
      await page.mouse.up(); await page.keyboard.up('Shift'); await page.keyboard.up('ControlOrMeta');
      const after = await model(page);
      assert.ok(after.mode === 'aim' && after.stroke.a < a0 - 0.2, `no shot, spin set: ${after.mode} a ${after.stroke.a.toFixed(2)}`);
      await page.keyboard.press('ControlOrMeta+z'); }
    // Cmd ends a held V (a Mac sends no keyup for V let go while Cmd is down)
    await page.keyboard.down('v'); await page.mouse.move(cue.x + 150, cue.y + 120);
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'angle');
    await page.keyboard.down('Meta'); await page.keyboard.up('Meta'); await page.mouse.move(cue.x + 151, cue.y + 120);
    assert.equal(await page.locator('#table').getAttribute('data-tool'), 'aim', 'Cmd cleared the held V');
    await page.keyboard.up('v');

    assert.equal(await page.locator('#presetsbtn').count(), 0, 'no Presets button');

    // keys: arrows aim 0.2°, Shift 0.02°; R loads power; Space shoots
    await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.blur());   // a focused button (Settings, after the dialog closes) takes Space itself
    const p0 = (await model(page)).stroke.phi;
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Shift+ArrowLeft');
    assert.ok(Math.abs((await model(page)).stroke.phi - p0 - 0.22*Math.PI/180) < 1e-9, 'arrow aim steps');
    await page.keyboard.press('Space');
    assert.equal((await model(page)).mode, 'aim', 'Space with no power does nothing');
    for (let i = 0; i < 30; i++) await page.keyboard.press('r');
    await page.keyboard.press('Space');
    assert.equal((await model(page)).mode, 'run', 'Space shoots at the loaded power');
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });

    // History feedback is separate from the referee's recorded result.
    const ruling = (await model(page)).msg;
    await page.keyboard.press('ControlOrMeta+z');
    assert.ok((await model(page)).canRedo, 'undo leaves a redo');
    await page.getByText(/(First|Previous) position restored/).waitFor();
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.ok(!(await model(page)).canRedo, 'redo used');
    await page.getByText('Latest position restored.', { exact:true }).waitFor();
    assert.equal((await model(page)).msg, ruling);

    // C + click calls a ball (14.1 calls every shot)
    const racklines = () => page.evaluate(() => [...document.querySelectorAll('.rackline')].filter(e => getComputedStyle(e).display !== 'none' && parseFloat(e.style.width) > 20).length);
    assert.equal(await racklines(), 0, 'no rack outline in 9-ball');
    await pickGame(page, 'straight');
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.equal(await racklines(), 3, '14.1 draws the triangle rack outline');
    const rackarcs = await page.evaluate(() => [...document.querySelectorAll('.rackarc')].filter(e => getComputedStyle(e).display !== 'none' && parseFloat(e.style.width) > 4 && e.style.mask.includes('conic')).length);
    assert.equal(rackarcs, 3, 'with three rounded corners');
    const target = await page.evaluate(() => window.__pool.model().balls.find(b => b.id && b.on).id);
    const tb = await centre(page, `.ball[data-id="${target}"]`);
    await page.keyboard.down('c'); await page.mouse.click(tb.x, tb.y); await page.keyboard.up('c');
    assert.equal((await model(page)).picks.ball, target, 'C+click called the ball');
    // the call ring is centred on the called ball and its strokes (2 px ring, 1 px inner keyline) clear it by 3 px
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const fit = await page.evaluate(id => { const r = document.querySelector('.callring').getBoundingClientRect(), b = document.querySelector(`.ball[data-id="${id}"]`).getBoundingClientRect();
      return { dx: r.x + r.width/2 - (b.x + b.width/2), dy: r.y + r.height/2 - (b.y + b.height/2), gap: r.width/2 - 3 - b.width/2 }; }, target);
    assert.ok(Math.abs(fit.dx) < 0.5 && Math.abs(fit.dy) < 0.5 && fit.gap >= 2.5, `call ring centred and clear of the ball: ${JSON.stringify(fit)}`);

    // settings: Escape closes the dialog, and shot keys are ignored while it is open
    await page.click('#settingsbtn');
    const pBefore = (await model(page)).stroke.phi;
    await page.keyboard.press('ArrowLeft');
    assert.equal((await model(page)).stroke.phi, pBefore, 'keys stay out of the open dialog');
    await page.keyboard.press('Escape');
    assert.ok(!(await page.locator('#settings').isVisible()), 'Escape closes settings');

    // the spin and power controls are out of sight until the spin button pins them
    assert.equal(await page.locator('#power').isVisible(), false, 'the power bar is hidden at first');
    await showShotControls(page);
    assert.ok(await page.locator('#power').isVisible() && await page.locator('#pad').isVisible(), 'the spin button shows spin and power');
    // the power bar: a click alone never shoots, and Esc calls a drag off
    const bar = await page.locator('#power').boundingBox();
    await page.mouse.click(bar.x + bar.width/2, bar.y + bar.height*0.5);
    { const m = await model(page), pf = await page.evaluate(() => window.__pool.controller.power().fraction);
      assert.ok(m.mode === 'aim' && pf === 0, `a click on the power bar does nothing: ${m.mode} ${pf}`); }
    await page.mouse.move(bar.x + bar.width/2, bar.y + 4); await page.mouse.down();
    await page.mouse.move(bar.x + bar.width/2, bar.y + bar.height*0.6, { steps: 4 });
    await page.keyboard.press('Escape'); await page.mouse.up();
    { const m = await model(page), pf = await page.evaluate(() => window.__pool.controller.power().fraction);
      assert.ok(m.mode === 'aim' && pf === 0, `Esc calls off a bar drag: ${m.mode} ${pf}`); }
    // a press on the spin ball doesn't take the arrow keys: they still aim
    { const pad = await page.locator('#pad').boundingBox(), p0 = (await model(page)).stroke;
      await page.mouse.click(pad.x + pad.width/2, pad.y + pad.height/2);
      await page.keyboard.press('ArrowLeft');
      const p1 = (await model(page)).stroke;
      assert.ok(Math.abs(p1.phi - p0.phi - 0.2*Math.PI/180) < 1e-9 && p1.a === 0, `← aims after a click on the spin ball: Δφ ${p1.phi - p0.phi}, a ${p1.a}`); }
    // the power bar: a drag loads power and the release shoots; spin set before it resets after
    await page.evaluate(() => window.__pool.controller.setTip(0.4, 0));
    assert.ok((await model(page)).stroke.a > 0.3, 'side spin set');
    await page.mouse.move(bar.x + bar.width/2, bar.y + 4); await page.mouse.down();
    await page.mouse.move(bar.x + bar.width/2, bar.y + bar.height*0.4, { steps: 4 });
    { const m = await model(page), pf = await page.evaluate(() => window.__pool.controller.power().fraction); assert.equal(m.mode, 'aim', 'dragging the bar only loads power');
      assert.ok(Math.abs(pf - 0.4) < 0.05, `pulling down to 40% of the bar loads about 40% power: ${pf}`); }
    await page.waitForSelector('#shoot:enabled');
    { const f = await page.locator('#power .fill').boundingBox();
      assert.ok(Math.abs(f.y - bar.y) < 3 && f.height > bar.height*0.3, 'the fill grows down from the top'); }
    await page.mouse.up();
    const after = await model(page);
    assert.ok(after.mode === 'run' && after.stroke.a === 0 && after.stroke.b === 0, `bar release shoots and spin resets: ${after.mode} a=${after.stroke.a}`);
    await page.locator('#shoot').waitFor({ state:'hidden' });
    await page.waitForFunction(() => window.__pool.model().mode === 'aim', null, { timeout: 30000 });
    await page.keyboard.press('ControlOrMeta+z');   // back to the rack, so the next stroke has a known table
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));   // let the view draw the restored table before reading ball positions

    // a Ctrl-drag release with power loaded shoots
    const c2 = await centre(page, '.ball[data-id="0"]');
    const mid = await centre(page, '.cloth'), dir = Math.sign(mid.x - c2.x) || 1;   // aim toward the table's middle, so the drag stays on the cloth
    await aimAt(page, c2.x + dir*250, c2.y);
    await stroke(page, c2.x + dir*250, c2.y, -dir*150, 0);
    { const m = await model(page); assert.equal(m.mode, 'run', `Ctrl-drag release shoots (pull ${m.stroke.pull}, choice ${m.choice}, cue ${m.cueOn} ${m.cueX}, hit ${m.hit}, c2 ${JSON.stringify(c2)}, msg ${m.msg})`); }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});
