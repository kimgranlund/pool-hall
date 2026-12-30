// The lean game screen: an icon toolbar under the table, a score line along the trays, the spin and power controls
// out of sight until asked for (always shown on a touch screen). Checks what the icon-only design must still give:
// a name and a big enough target for every button, readable names in the score line for both players, a turn shown
// by more than brightness, and a way to every shot control without a modifier key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable, pickGame, showShotControls } from './ui.js';

/** WCAG relative luminance contrast of two computed CSS colours (rgb() or rgba() over an opaque one). */
const contrastIn = page => page.evaluate(() => {
  const rgb = s => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v/12.92 : ((v + 0.055)/1.055)**2.4; }); return 0.2126*r + 0.7152*g + 0.0722*b; };
  const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05)/(y + 0.05); };
  // Selected tools have an opaque face. Idle icons sit on the toolbar.
  const backdrop = el => {
    for (let node = el; node; node = node.parentElement) {
      const colour = getComputedStyle(node).backgroundColor;
      if (colour.startsWith('rgb(')) return colour;
    }
    return getComputedStyle(document.body).backgroundColor;
  };
  return [...document.querySelectorAll('#scoreline .nm, #scoreline .det:not(:empty), #scoreline .pts, #scoreline .gm, .toolbar button.ic:not(:disabled)')]
    .filter(e => e.getClientRects().length)
    .map(e => ({ who: e.id || e.className, ratio: ratio(getComputedStyle(e).color, backdrop(e)) }));
});

test('toolbar: every button is named and big enough; the score line reads; shot controls hide until asked for', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url);
    // the cue is not cut off at the table's column: at the break its butt runs out over the empty side column to the
    // window edge, and the page still does not scroll sideways (Kim, 2026-12-15: "the table is being cropped")
    const crop = await page.evaluate(() => {
      const col = document.querySelector('.center').getBoundingClientRect(), cue = document.querySelector('.cue').getBoundingClientRect();
      const y = cue.top + cue.height/2, pe = document.createElement('style');
      pe.textContent = '.cue,.cue *{pointer-events:auto!important}'; document.head.append(pe);   // the cue ignores the pointer; let the hit test find it
      const hit = document.elementsFromPoint(Math.max(2, col.left - 40), y).find(e => e.closest('.cue')); pe.remove();   // under the empty side column
      return { cueLeft: cue.left, colLeft: col.left, hit: !!hit?.closest('.cue'), wide: document.documentElement.scrollWidth - innerWidth };
    });
    assert.ok(crop.cueLeft < crop.colLeft - 40 && crop.hit && crop.wide === 0, `cue crop ${JSON.stringify(crop)}`);
    // the table and its trays (with the score line) sit in the middle of the window, at 1280x800 and 1920x1080 (Kim, 2026-12-15: "center
    // table on canvas"); --bar-h must be the toolbar's real height, or the centring drifts
    for (const [w, h] of [[1280, 800], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
      const c = await page.evaluate(() => {
        const t = document.getElementById('table').getBoundingClientRect(), low = Math.max(...[...document.querySelectorAll('.tray')].map(e => e.getBoundingClientRect().bottom));
        const bar = document.querySelector('.toolbar').getBoundingClientRect().height, game = getComputedStyle(document.querySelector('.game'));
        return { y: (t.top + low)/2 - innerHeight/2, x: (t.left + t.right)/2 - innerWidth/2, bar, barVar: parseFloat(game.getPropertyValue('--bar-h')) };
      });
      assert.ok(Math.abs(c.y) <= 3 && Math.abs(c.x) <= 1 && Math.abs(c.bar - c.barVar) < 0.5, `${w}x${h}: centring ${JSON.stringify(c)}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(150);
    // the column still leaves room above the table for its focus corners (6 px out), which the cue's clip must not
    // cut; at 1920x1080 the table fills the column's height
    await page.setViewportSize({ width: 1920, height: 1080 }); await page.waitForTimeout(150);
    const room = await page.evaluate(() => {
      const col = document.querySelector('.center').getBoundingClientRect(), t = document.getElementById('table').getBoundingClientRect();
      return { top: t.top - col.top, bottom: col.bottom - t.bottom };
    });
    assert.ok(room.top >= 6 && room.bottom >= 6, `focus corner room ${JSON.stringify(room)}`);
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(150);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.toolbar button')].filter(b => b.getClientRects().length).map(b => {
      const r = b.getBoundingClientRect(); return { id: b.id, name: b.getAttribute('aria-label') ?? '', w: r.width, h: r.height };
    }));
    assert.ok(buttons.length >= 9, `nine or more toolbar buttons: ${buttons.length}`);
    for (const b of buttons) {
      assert.ok(b.name.trim().length > 2, `${b.id} has a name`);
      assert.ok(b.w >= 24 && b.h >= 24, `${b.id} is at least 24 px (WCAG 2.5.8): ${b.w}×${b.h}`);
    }
    // The button supplies the name. Scaling the 32-unit icon to its actual slot must preserve its stroke.
    const broken = await page.locator('.toolbar button.ic:visible').evaluateAll(bs => bs.filter(b => {
      const svg = b.querySelector('svg'), r = svg?.getBoundingClientRect();
      return svg?.ariaHidden !== 'true' || svg.getAttribute('viewBox') !== '0 0 32 32' ||
        r.width !== 24 || r.height !== 24 || getComputedStyle(svg).strokeWidth !== '2px';
    }).map(b => b.id));
    assert.deepEqual(broken, []);
    assert.ok(await page.locator('#replaybtn').evaluate(button => {
      const icon = button.querySelector('svg').getBoundingClientRect(), box = button.getBoundingClientRect();
      return Math.abs(icon.y + icon.height / 2 - box.y - box.height / 2) < .5;
    }), 'an empty speed badge leaves Replay centred');
    assert.equal(await page.locator('#gamebar.ui-toolbar .ui-toolbar__item').count(),15);   // Read a table photo is the fifteenth, hidden here: this page cannot ask Claude
    assert.equal(await page.locator('#gamebar .ui-toolbar__group').count(),5);
    // the tooltip prints the name on keyboard focus too, not only on mouse hover
    await page.focus('#table');
    await page.keyboard.press('h');
    assert.ok(await page.locator('#settingsbtn:focus').count(), 'H reaches the toolbar');
    await page.keyboard.press('Tab'); await page.waitForTimeout(250);   // reached by Tab: focus-visible
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#fullbtn'), '::after').content), '"Enter player mode (\\\\)"');
    assert.deepEqual(await page.evaluate(() => {
      const item = getComputedStyle(document.activeElement);
      return [getComputedStyle(document.querySelector('#gamebar')).outlineWidth, item.outlineStyle, item.borderWidth];
    }), ['3px','none','0px'], 'one keyboard ring around the bar');
    // the fade-in may still be running on a slow runner: wait for it to finish, and fail if it never does
    await page.waitForFunction(() => getComputedStyle(document.querySelector('#fullbtn'), '::after').opacity === '1', null, { timeout: 2000 })
      .catch(() => assert.fail('the tooltip shows on focus'));

    // contrast: names, details, scores and enabled icons at 4.5:1 or more against the page, for both players; a foul
    // each puts text in both details, since 9-ball has none at the start
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.players.forEach(p => { p.fouls = 1; }); c.restore(s); });
    await page.waitForFunction(() => [...document.querySelectorAll('#scoreline .det')].every(e => e.textContent === '1 foul'));
    for (const c of await contrastIn(page)) assert.ok(c.ratio >= 4.5, `${c.who} contrast ${c.ratio.toFixed(2)}:1`);
    // the shooter is marked by a dot and by text for a screen reader, not by brightness alone
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#p0'), '::before').backgroundColor !== getComputedStyle(document.querySelector('#p1'), '::before').backgroundColor), true, 'a dot marks the shooter');
    assert.equal(await page.locator('#p0 .turnsr').textContent(), ' (to shoot), score 0');
    assert.equal(await page.locator('#p1 .turnsr').textContent(), ', score 0');

    // the shot controls: hidden; the stroke key shows the power bar; power loaded by key keeps it; the spin button pins both
    assert.equal(await page.locator('#power').isVisible(), false);
    await page.keyboard.down('ControlOrMeta'); await page.mouse.move(640, 300); await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), true, 'holding the stroke key shows the power bar');
    assert.equal(await page.locator('#pad').isVisible(), false, 'but not the spin control');
    await page.keyboard.up('ControlOrMeta'); await page.mouse.move(640, 310); await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), false);
    await page.locator('#table').focus(); await page.keyboard.press('r'); await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), true, 'power loaded by key shows the bar');
    for (let i = 0; i < 20 && await page.evaluate(() => window.__pool.controller.power().fraction) > 0; i++) await page.keyboard.press('f');
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#power').isVisible(), false, 'no power loaded: the bar hides again');
    await page.keyboard.press('Shift+r');
    await page.waitForFunction(() => document.querySelector('#power').hasAttribute('data-loaded'));
    assert.equal(await page.locator('#pwv').textContent(), 'Below minimum');
    assert.equal(await page.locator('#power').getAttribute('aria-valuenow'), '0.2');
    assert.match(await page.locator('#power').getAttribute('aria-valuetext'), /below minimum/i);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => window.__pool.model().mode), 'aim');
    await page.keyboard.press('r');
    await page.waitForFunction(() => document.querySelector('#pwv').textContent.includes('mph'));
    await page.keyboard.press('f');
    await page.keyboard.press('f');
    const tableBox = () => page.evaluate(() => { const r = document.querySelector('#table').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); });
    const before = await tableBox();
    await page.click('#spinbtn');
    assert.equal(await page.locator('#spinbtn').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#spinbtn').getAttribute('aria-label'), 'Hide spin, cue angle and power');
    assert.ok(await page.locator('#pad').isVisible() && await page.locator('#power').isVisible(), 'the spin button shows spin and power');
    assert.equal(await tableBox(), before, 'the table does not move or resize when they show');
    await page.click('#spinbtn');
    assert.equal(await page.locator('#pad').isVisible(), false, 'and hides them again');

    // speed: steps the playback speed in Settings and says which
    await page.click('#speedbtn');
    assert.equal(await page.locator('#speed').inputValue(), '0.5');
    assert.equal(await page.locator('#speedbtn').getAttribute('aria-label'), 'Live speed ½×');
    // a game with no race to show (14.1 plays one game to its points) puts a dash between the scores instead
    await pickGame(page, 'straight');
    const mid = await page.evaluate(() => ({ rv: document.querySelector('#gamerace').textContent, dash: getComputedStyle(document.querySelector('#gamerace'), '::before').content }));
    assert.ok(mid.rv === '' && mid.dash === '"–"', `no race: a dash between the scores ${JSON.stringify(mid)}`);
    await pickGame(page, 'nine');
    assert.deepEqual(errors, []);

    // a touch screen has no modifier keys: spin and power show from the start, the targets are 44 px
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const phone = await ctx.newPage();
    await openTable(phone, srv.url);
    assert.ok(await phone.locator('#pad').isVisible() && await phone.locator('#power').isVisible(), 'touch: spin and power show');
    assert.equal(await phone.locator('#spinbtn').getAttribute('aria-pressed'), 'true');
    const sizes = await phone.evaluate(() => [...document.querySelectorAll('.toolbar button')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect()));
    // Thumb (docs/geometry.md): seven 48 px buttons across 390 px, six more behind More (WCAG 2.5.5 asks 44)
    assert.equal(sizes.length, 7, 'seven buttons in the bar on a phone');
    for (const r of sizes) { assert.ok(r.height >= 44 && r.width >= 44, `touch target ${r.width}×${r.height}`); assert.ok(r.left >= 0 && r.right <= 390, 'inside the screen'); }
    // 9-ball: the racks won are the big numbers, so no "0 racks" label repeats them between the names (Kim, 16 Dec 2026)
    { const t = await phone.evaluate(() => [...document.querySelectorAll('#scoreline .det')].map(e => e.textContent).join('|'));
      assert.equal(t, '|', `no racks label in 9-ball: ${t}`); }
    // fouls alone, with no separator left over in front of them; this also gives the contrast and fit checks a detail to read
    await phone.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.players[0].fouls = 1; s.match.players[1].fouls = 2; c.restore(s); });
    await phone.waitForFunction(() => document.querySelector('#p1 .det')?.textContent === '2 fouls');
    assert.equal(await phone.evaluate(() => [...document.querySelectorAll('#scoreline .det')].map(e => e.textContent).join('|')), '1 foul|2 fouls');
    for (const c of await contrastIn(phone)) assert.ok(c.ratio >= 4.5, `phone: ${c.who} contrast ${c.ratio.toFixed(2)}:1`);
    // the score line sits under the turned table, inside the screen, and shows both names whole
    const names = await phone.evaluate(() => [...document.querySelectorAll('#scoreline .nm')].map(e => ({ cut: e.scrollWidth > e.clientWidth, r: e.getBoundingClientRect().right })));
    for (const n of names) assert.ok(!n.cut && n.r <= 390, `phone: a name is cut or off screen: ${JSON.stringify(n)}`);
    const dets = await phone.evaluate(() => [...document.querySelectorAll('#scoreline .det')].map(e => e.scrollWidth - e.clientWidth));
    assert.equal(dets.length, 2);
    for (const d of dets) assert.equal(d, 0, 'phone: each player\'s detail (fouls) shows whole');
    assert.equal(await phone.locator('#gamerace').innerText(), 'race to 5');
    assert.ok((await phone.locator('#gamerace').boundingBox()).width > 20, 'race is visible on phones');
    assert.ok((await phone.locator('#gamename').boundingBox())?.width <= 1, 'phone: no game name');
    const pBox = () => phone.evaluate(() => { const r = document.querySelector('#table').getBoundingClientRect(); return [r.width, r.height].map(Math.round).join(); });
    const pb = await pBox(); await phone.click('#spinbtn'); await phone.waitForTimeout(100);
    assert.equal(await phone.locator('#pad').isVisible(), false, 'touch: the spin button hides them');
    assert.equal(await pBox(), pb, 'touch: the table keeps its size when they hide');
    await phone.locator('#fullbtn').tap();
    await phone.waitForSelector('.game[data-bleed]');
    const spin = phone.locator('#spinbtn');
    const handle = phone.getByRole('button', { name:'Controls', exact:true });
    // the table stays clear while playing: the button is there for a screen reader, and shows when a keyboard reaches it
    assert.ok((await handle.boundingBox()).height <= 1);
    await phone.keyboard.press('Tab'); await handle.focus();
    assert.ok((await handle.boundingBox()).height >= 44);
    await phone.keyboard.press('Enter');
    await phone.waitForSelector('#settingsbtn:focus');
    const targets = await phone.locator('#gamebar button:visible').evaluateAll(bs => bs.map(b => b.getBoundingClientRect()));
    assert.equal(targets.length, 8);
    for (const r of targets) assert.ok(r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= 390, JSON.stringify(r));
    assert.equal(await spin.getAttribute('aria-label'), 'Spin and cue angle');
    assert.equal(await spin.getAttribute('aria-expanded'), 'false');
    assert.equal(await spin.getAttribute('aria-pressed'), null);
    await spin.tap();
    await phone.waitForSelector('.game[data-face=open]');
    assert.equal(await spin.getAttribute('aria-expanded'), 'true');
    await phone.keyboard.press('Escape');
    assert.equal(await spin.getAttribute('aria-expanded'), 'false');
    await phone.keyboard.press('h');
    await phone.tap('#morebtn');
    await phone.keyboard.press('h');
    assert.equal(await phone.locator('#moremenu:popover-open').count(), 0, 'hiding Controls dismisses More even after a tap');
    const aim = () => phone.evaluate(() => window.__pool.model().stroke.phi);
    const beforeAim = await aim();
    await phone.keyboard.press('ArrowLeft');
    assert.notEqual(await aim(), beforeAim, 'the hidden toolbar releases shot keys');
    await phone.keyboard.press('h');
    await phone.locator('#morebtn').press('ArrowDown');
    assert.ok(await phone.locator('#moremenu #fullbtn:focus').count(), 'full bleed moves player mode into the first row');
    await phone.locator('#moremenu #fullbtn').tap();
    await phone.waitForSelector('.game:not([data-bleed])');
    assert.equal(await spin.getAttribute('aria-pressed'), 'false', 'standard view retains its panel preference');
    assert.equal(await spin.getAttribute('aria-expanded'), null);
    await ctx.close();

    // a phone on its side: the toolbar runs down the left, the status line shows whole inside the rules text, the table keeps most of the height
    const side = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const land = await side.newPage();
    await openTable(land, srv.url);
    const lay = await land.evaluate(() => { const R = s => document.querySelector(s).getBoundingClientRect(); return { st: R('#status'), info: R('.info'), bar: R('.toolbar'), table: R('#table') }; });
    assert.ok(lay.st.top >= lay.info.top && lay.st.bottom <= lay.info.bottom, `landscape: status inside the rules text ${lay.st.top}..${lay.st.bottom} vs ${lay.info.top}..${lay.info.bottom}`);
    assert.ok(lay.bar.right < lay.table.left && lay.bar.height > lay.bar.width, 'landscape: the toolbar stands left of the table');
    assert.ok(lay.table.height >= 0.7*390, `landscape: the table keeps the height: ${lay.table.height}`);
    // the gap from the table to the score line: 6 px on a phone on its side, 24 px on a desktop window just as short
    const gapOf = pg => pg.evaluate(() => document.getElementById('scoreline').getBoundingClientRect().top - document.getElementById('table').getBoundingClientRect().bottom);
    const phoneGap = await gapOf(land), desk = await browser.newPage({ viewport: { width: 1000, height: 480 } });
    await openTable(desk, srv.url);
    const deskGap = await gapOf(desk); await desk.close();
    assert.ok(Math.abs(phoneGap - 6) < 1 && Math.abs(deskGap - 24) < 1, `score line gap: phone on its side ${phoneGap}, short desktop ${deskGap}`);
    await side.close();
  } finally { await browser.close(); await srv.close(); }
});

// A choice in the rules text (one-pocket opens by asking each player to choose a pocket): its buttons and the status
// line show whole, inside the rules text and the screen, at every size, and so do a long status and Push out.
test('rules text and the choice card: a choice shows whole on desktop, an upright phone and a phone on its side', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true], [844, 390, true], [1000, 480, false], [700, 600, false]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      const page = await ctx.newPage();
      await openTable(page, srv.url);
      await pickGame(page, 'onepocket');
      await page.waitForSelector('#choice button');
      const r = await page.evaluate(() => {
        const R = e => { const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
        return { info: R(document.querySelector('.info')), status: R(document.querySelector('#status')), card: R(document.querySelector('#choicecard')),
          parts: [...document.querySelectorAll('#choiceprompt, #choice button')].map(R), prompt: document.querySelector('#choiceprompt').textContent,
          hint: getComputedStyle(document.querySelector('#hint')).display, hintW: document.querySelector('#hint').getBoundingClientRect().width };
      });
      assert.ok(r.status.t >= r.info.t - 0.5 && r.status.b <= r.info.b + 0.5, `${w}×${h}: the status inside the rules text ${JSON.stringify(r)}`);
      assert.match(r.prompt, /choose your scoring pocket/, `${w}×${h}: the card says what to choose`);
      for (const p of [r.card, ...r.parts]) assert.ok(p.t >= 0 && p.b <= h && p.r <= w && p.l >= 0, `${w}×${h}: ${JSON.stringify(p)} inside the screen`);
      for (const p of r.parts) assert.ok(p.t >= r.card.t - 0.5 && p.b <= r.card.b + 0.5, `${w}×${h}: ${JSON.stringify(p)} inside the card ${JSON.stringify(r.card)}`);
      // a refused shot overwrites the status line, but the card keeps the prompt (Kim, 2026-12-19)
      await page.evaluate(() => { document.getElementById('status').textContent = 'Choose an option first.'; });
      assert.ok(await page.locator('#choiceprompt').isVisible(), `${w}×${h}: the prompt stays in view`);
      // hidden to see the table, and shown again
      await page.locator('#choicehide').click();
      assert.ok(!(await page.locator('#choicecard').isVisible()) && await page.locator('#choiceshow').isVisible(), `${w}×${h}: hide`);
      await page.locator('#choiceshow').click();
      assert.ok(await page.locator('#choicecard').isVisible(), `${w}×${h}: shown again`);
      assert.ok(r.hint !== 'none' && r.hintW <= 1, `${w}×${h}: the hint is for screen readers only (${r.hint}, ${r.hintW} px)`);
      // a long status (it wraps to two lines in a narrow column) with Push out showing: neither covers the other
      if (!touch) {
        const q = await page.evaluate(() => {
          document.getElementById('choice').replaceChildren(); document.getElementById('push').hidden = false;
          document.getElementById('status').textContent = 'Scratch on the break. Player 2 has ball in hand behind the head string.';
          const R = e => { const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
          const st = document.getElementById('status'), info = document.querySelector('.info');
          return { stOver: st.scrollHeight - st.clientHeight, info: R(info), status: R(st), push: R(document.querySelector('#push button') ?? document.getElementById('push')), scrolled: info.scrollHeight - info.clientHeight };
        });
        assert.ok(q.stOver <= 1 && q.status.r <= q.push.l + 0.5 && q.scrolled <= 0 &&
          q.push.b <= q.info.b + 0.5 && q.push.r <= q.info.r + 0.5 && q.push.b - q.push.t >= 44,
          `${w}×${h}: long status beside Push out ${JSON.stringify(q)}`);
      }
      await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// Kim, 2026-12-15 (comments on the potted balls): each tray's balls line up with that player's text, and both players'
// text sits the same distance in from its table edge (player 2's turn dot is at the outer edge too)
test('score line: potted balls line up with each player\'s text, the same distance in on both sides', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h, touch] of [[1280, 800, false], [390, 844, true]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await openTable(page, srv.url);
    await page.evaluate(() => {
      const c = window.__pool.controller, s0 = c.snapshot(), pot = [[1, 0], [2, 0], [9, 1], [4, 1]];
      const balls = s0.balls.map(b => pot.some(([id]) => id === b.id) ? { ...b, on: false, pocket: 2 } : b);
      c.restore({ ...s0, balls, potted: pot.map(([id, seat]) => ({ id, seat })) });
    });
    await page.waitForFunction(() => document.querySelectorAll('.gully .ball').length === 4);
    const g = await page.evaluate(() => {
      const R = e => e.getBoundingClientRect(), t = R(document.getElementById('table'));
      const text = id => { const r = [...document.querySelectorAll(`#${id} .nm, #${id} .det:not(:empty)`)].map(R); return { l: Math.min(...r.map(x => x.left)), r: Math.max(...r.map(x => x.right)) }; };
      const tray = seat => [...document.querySelectorAll('.tray')][seat].querySelectorAll('.gully .ball');
      const b0 = [...tray(0)].map(R), b1 = [...tray(1)].map(R);
      return { t: { l: t.left, r: t.right }, p0: text('p0'), p1: text('p1'), b0: Math.min(...b0.map(b => b.left)), b1: Math.max(...b1.map(b => b.right)) };
    });
    assert.ok(Math.abs(g.b0 - g.p0.l) <= 1 && Math.abs(g.b1 - g.p1.r) <= 1, `${w}x${h}: balls line up with the text ${JSON.stringify(g)}`);
    assert.ok(Math.abs((g.p0.l - g.t.l) - (g.t.r - g.p1.r)) <= 1, `${w}x${h}: both players' text the same distance in ${JSON.stringify(g)}`);
    await ctx.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// Kim, 2026-12-27: a 24 px icon in a 40 px round fill in a 44 to 48 px target, and short dividers centred between groups
// (docs/geometry.md). The fill was the target itself, so a 44 px wide button painted an egg.
test('toolbar: every fill is a 40 px circle and every divider is 20 px, centred between its groups', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [w, h, space, rules] of [[1280, 800, 10, 4], [940, 700, 8, 4], [390, 844, 6, 2], [360, 780, 6, 2], [844, 390, 6, 2], [320, 640, 0, 0]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await openTable(page, srv.url);
      const at = `${w}x${h}`;
      const got = await page.evaluate(() => {
        const bar = document.querySelector('#gamebar'), down = getComputedStyle(bar).flexDirection === 'column';
        const shown = [...bar.querySelectorAll('button')].filter(b => b.getClientRects().length);
        const start = r => down ? r.top : r.left, end = r => down ? r.bottom : r.right;
        const faces = shown.map(b => {
          const s = getComputedStyle(b), r = b.getBoundingClientRect();
          return [r.width - 2*parseFloat(s.paddingLeft), r.height - 2*parseFloat(s.paddingTop), s.borderRadius, s.backgroundClip];
        });
        const lines = [...bar.querySelectorAll('.ui-toolbar__group')].filter(g => g.getClientRects().length).flatMap(g => {
          const s = getComputedStyle(g), r = g.getBoundingClientRect();
          if (s.backgroundImage === 'none' || s.getPropertyValue('--bar-rule') === 'transparent') return [];
          // A trailing rule (the aim nudges, inside the More group) sits at the group's far end.
          const x = s.backgroundPosition.startsWith('100%') ? end(r) - 1 : start(r);
          const before = Math.max(...shown.map(b => end(b.getBoundingClientRect())).filter(v => v <= x + .5));
          const after = Math.min(...shown.map(b => start(b.getBoundingClientRect())).filter(v => v >= x + .5));
          return [{ size: s.backgroundSize, space: after - before, off: Math.abs((before + after)/2 - x - .5) }];
        });
        return { down, faces, lines };
      });
      for (const [fw, fh, radius, clip] of got.faces)
        assert.ok(Math.abs(fw - 40) < .1 && Math.abs(fh - 40) < .1 && radius === '50%' && clip === 'content-box', `${at}: fill ${fw}x${fh} ${radius} ${clip}`);
      assert.equal(got.lines.length, rules, `${at}: dividers`);
      for (const line of got.lines)
        assert.ok(line.size === (got.down ? '20px 1px' : '1px 20px') && Math.abs(line.space - space) < .1 && line.off <= .6, `${at}: ${JSON.stringify(line)}`);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// Thumb on a phone (docs/geometry.md; Kim, 2026-12-18: an overflow menu): the bar keeps seven buttons of 44 to 48 px and
// Fine aim, Ask a pro, Keys, Speed, Share and the rack go behind More, a menu of 48 px rows inside the screen. A row closes the menu, but
// Speed and fine aim step, so they stay open. The wide toolbar shows all actions.
test('toolbar: the More menu holds seven 48 px rows on a phone; a wide window shows all thirteen', async () => {
  const srv = await serve(), browser = await chromium.launch();
  const MORE = ['nudgel', 'nudger', 'askbtn', 'keysbtn', 'speedbtn', 'sharebtn', 'restart'];
  try {
    for (const [w, h] of [[320, 640], [360, 780], [390, 844], [844, 390], [667, 375], [667, 320]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      await openTable(page, srv.url);
      const bar = await page.evaluate(() => [...document.querySelectorAll('.toolbar button')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return { id: b.id, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
      assert.deepEqual(bar.map(b => b.id), ['settingsbtn', 'fullbtn', 'spinbtn', 'replaybtn', 'undo', 'redo', 'morebtn'], `${w}x${h}: the bar`);
      for (const b of bar) assert.ok(b.w >= 44 && b.h >= 44 && b.w <= 48.5 && b.h <= 48.5 && b.l >= 0 && b.r <= w && b.t >= 0 && b.b <= h, `${w}x${h}: ${JSON.stringify(b)}`);
      await page.click('#morebtn');
      assert.ok(await page.locator('#moremenu').evaluate(menu => {
        const css = getComputedStyle(menu);
        return menu.matches('.ui-menu[data-variant=actions]:popover-open') &&
          menu.scrollWidth <= menu.clientWidth && menu.scrollHeight <= menu.clientHeight &&
          css.padding === '4px' && css.borderRadius === '29px' &&
          [...menu.querySelectorAll('button')].every(b => b.matches('.ui-menu__item') && getComputedStyle(b).borderWidth === '0px') &&
          [...menu.querySelectorAll('button:not([hidden])')].every(button =>
            button.scrollWidth <= button.clientWidth && button.querySelector('svg').getBoundingClientRect().width === 24);
      }), `${w}x${h}: More shows entire labels and keeps the icon slot`);
      const rows = await page.evaluate(ids => ids.map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom, label: getComputedStyle(document.getElementById(id), '::after').content }; }), MORE);
      for (const r of rows) {
        assert.ok(Math.abs(r.h - 48) < 0.5 && r.l >= 0 && r.r <= w && r.t >= 0 && r.b <= h, `${w}x${h}: a 48 px row inside the screen ${JSON.stringify(r)}`);
        assert.ok(r.label.length > 4, `${w}x${h}: ${r.id} shows its name`);
      }
      await page.click('#speedbtn');
      assert.equal(await page.locator('#speedbtn').isVisible(), true, `${w}x${h}: Speed leaves the menu open`);
      assert.equal(await page.locator('#speed').inputValue(), '0.5');
      await page.click('#keysbtn');
      assert.equal(await page.locator('#sharebtn').isVisible(), false, `${w}x${h}: Keys closes the menu`);
      assert.equal(await page.locator('#keysbtn').getAttribute('aria-expanded'), 'true', 'and does its own job');
      if (w === 390) {
        await page.tap('#morebtn');
        await page.focus('#speedbtn');
        await page.keyboard.press('Tab');
        assert.deepEqual(await page.evaluate(() => ['#gamebar','#moremenu','#restart'].map(q =>
          getComputedStyle(document.querySelector(q)).outlineStyle)), ['none','solid','none'], 'focus follows the More surface');
        await page.focus('#speedbtn');
        await page.keyboard.press('Enter');
        await page.setViewportSize({ width:1280, height:800 });
        await page.waitForSelector('#morebtn', { state:'hidden' });
        await page.waitForFunction(() => !document.querySelector('#moremenu:popover-open'), null, { timeout:2000 });
        assert.equal(await page.evaluate(() => document.activeElement.id), 'speedbtn');
        const obscured = await page.locator('.toolbar button:visible').evaluateAll(bs => bs.filter(b => {
          const r = b.getBoundingClientRect();
          return document.elementFromPoint(r.left + r.width/2, r.top + r.height/2)?.closest('button') !== b;
        }).map(b => b.id));
        assert.deepEqual(obscured, [], 'each inline button owns its centre after More closes');
      }
      await ctx.close();
    }
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await openTable(page, srv.url);
    const wide = await page.evaluate(() => [...document.querySelectorAll('.toolbar button')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(); return `${b.id}:${r.width}x${r.height}`; }));
    assert.deepEqual(wide, ['settingsbtn', 'fullbtn', 'spinbtn', 'replaybtn', ...MORE, 'undo', 'redo'].map(id => `${id}:48x48`), 'desktop: thirteen 48 px buttons, no More');

    const focus = () => page.evaluate(() => document.activeElement.id);
    const pull = () => page.evaluate(() => window.__pool.model().stroke.pull);
    await page.focus('#speedbtn');
    await page.setViewportSize({ width:840, height:660 });
    await page.waitForSelector('#morebtn:focus');
    const initial = await pull();
    for (const [key, id] of [
      ['ArrowUp','restart'], ['ArrowDown','nudgel'], ['End','restart'],
      ['ArrowUp','speedbtn'], ['ArrowDown','restart'], ['Home','nudgel'],
      ['Escape','morebtn'], ['ArrowDown','nudgel'], ['End','restart']
    ]) {
      await page.keyboard.press(key);
      assert.equal(await focus(), id, key + ' moves to ' + id);
    }
    assert.equal(await pull(), initial, 'More never adjusts shot power');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#moremenu:popover-open').count(), 0, 'Tab out dismisses More');
    assert.notEqual(await focus(), 'morebtn', 'Tab continues to the next control');
  } finally { await browser.close(); await srv.close(); }
});

test('table focus: only Tab navigation marks the playing surface', async t => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const mode of ['mouse', 'touch', 'full bleed']) await t.test(mode, async () => {
      const touch = mode !== 'mouse', bleed = mode === 'full bleed';
      const viewport = touch ? { width:390, height:844 } : { width:1300, height:860 };
      const page = await browser.newPage({ viewport, hasTouch:touch, isMobile:touch });
      await openTable(page, srv.url + (bleed ? '#play' : ''));
      assert.equal(await page.locator('.game[data-bleed]').count(), Number(bleed));
      const table = page.locator('#table');
      const sign = () => table.evaluate(node => {
        const marks = el => {
          const css = getComputedStyle(el, '::after');
          return css.backgroundImage !== 'none' || css.borderTopWidth !== '0px' || css.outlineStyle !== 'none';
        };
        return [node === document.activeElement, getComputedStyle(node).outlineStyle, marks(node), marks(node.parentElement)];
      });
      const quiet = async () => assert.deepEqual(await sign(), [true, 'none', false, false]);
      const marked = async () => assert.deepEqual(await sign(), [true, 'none', !bleed, bleed]);
      const { x, y, width, height } = await table.boundingBox();
      const point = { x:x + width * .42, y:y + height * .42 };
      const drag = async () => {
        if (touch) {
          const session = await page.context().newCDPSession(page);
          const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
          await send('touchStart', [point]);
          await send('touchMove', [{ ...point, x:point.x + 38 }]);
          await send('touchEnd', []);
          await session.detach();
        } else {
          await page.mouse.move(point.x, point.y);
          await page.mouse.down();
          await page.mouse.move(point.x + 38, point.y, { steps:4 });
          await page.mouse.up();
        }
      };
      await drag();
      await quiet();
      const keys = page.keyboard;
      const aim = () => page.evaluate(() => window.__pool.controller.aimDir());
      if (!touch) {
        for (const key of ['Shift','Meta','Control','c','v']) {
          await keys.down(key);
          await quiet();
          await keys.up(key);
          await quiet();
        }
        const before = await aim();
        await keys.press('ArrowLeft');
        assert.notDeepEqual(await aim(), before);
        await quiet();
      }
      // Leave the table and tab back through the browser's own focus order.
      await keys.press('Tab');
      await keys.press('Shift+Tab');
      await marked();
      const before = await aim();
      await keys.press('ArrowRight');
      assert.notDeepEqual(await aim(), before);
      await marked();
      await page.emulateMedia({ forcedColors:'active' });
      const host = bleed ? page.locator('#tablewrap') : table;
      assert.equal(await host.evaluate(node => getComputedStyle(node, '::after').outlineStyle), 'solid');
      await keys.down('Shift');
      await drag();
      await keys.up('Shift');
      await quiet();
      await page.emulateMedia({ forcedColors:'none' });
      await quiet();
      if (!touch) {
        await page.evaluate(() => window.__pool.controller.setTimeScale(8));
        await keys.press('ArrowUp');
        await keys.press('Space');
        await page.waitForFunction(() => window.__pool.model().mode === 'run');
        await quiet();
        await page.waitForFunction(() => window.__pool.model().mode !== 'run');
        await quiet();
      }
      await page.close();
    });
  } finally { await browser.close(); await srv.close(); }
});

// Kim, 2026-12-29: "why are we cluttering the UI again?" The table on a desktop is as clear as on the phone.
test('desktop: nothing but the score and the toolbar sits round the table in play', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await openTable(page, srv.url);
    const parts = ['#lesspower', '#morepower', '#finepull', '#shoot', '#placecue', '#firstcontact', '.writeup-link', '#status'];
    const inView = () => page.evaluate(sels => sels.filter(s => {
      const e = document.querySelector(s), r = e.getBoundingClientRect();
      return r.width > 1 && e.checkVisibility({ visibilityProperty: true });
    }), parts);
    // who breaks and the first ball are still announced
    await page.waitForFunction(() => document.querySelector('#status').textContent === 'Player 1 breaks.' &&
      document.querySelector('#firstcontact').textContent.startsWith('First contact'));
    assert.deepEqual(await inView(), []);
    const table = await page.locator('#table').boundingBox();
    await showShotControls(page);
    assert.deepEqual(await inView(), ['#lesspower', '#morepower', '#finepull', '#shoot', '#placecue']);
    assert.deepEqual(await page.locator('#table').boundingBox(), table, 'the table keeps its size');
    await page.click('#spinbtn');
    assert.deepEqual(await inView(), []);
    // a ruling still shows
    await page.evaluate(() => {
      const c = window.__pool.controller, s = c.snapshot();
      c.restore({ ...s, match: { ...s.match, msg: 'Scratch. Player 1 has ball in hand.' } });
    });
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Scratch'));
    assert.deepEqual(await inView(), ['#status']);
  } finally { await browser.close(); await srv.close(); }
});
