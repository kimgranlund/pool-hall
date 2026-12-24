// The first-run onboarding: the view's screens driven through its API (the welcome, a lesson's spotlight, callout and
// lit key strip from the bindings table, a hint after three misses, the setup shelf with Start in view on a phone),
// then the flow as a player meets it, wired by src/input/onboarding.js: the first visit, Skip, Start, the keyboard
// alone through a lesson, a miss laid out again, Esc then Skip, and the resume line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { centre } from './ui.js';
import { GAMES } from '../../src/rules/games/index.js';
import { BINDINGS } from '../../src/input/bindings.js';

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Open the page with the hints for a device (input gives the view the hints from bindings.js). */
async function open(page, url, device) {
  await page.goto(url); await page.waitForFunction(() => window.__pool); await frame(page);
  await page.evaluate(d => window.__pool.onboarding.view.setDevice(d), device);
}
/** Play a lesson: the record opens it and the controller sets it up, as input will. */
const lesson = (page, key) => page.evaluate(k => { window.__pool.onboarding.open(k); window.__pool.controller.newGame('drill', 0, { drill: k }); window.__pool.onboarding.view.show('lesson'); }, key);

test('lesson actions: inset, aligned link and room for Call after three misses', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width:320, height:568 }, hasTouch:true, isMobile:true });
    await open(page, srv.url + '#play', 'touch');
    await page.waitForSelector('.game[data-bleed]');
    for (const key of ['lesson-call', 'lesson-angle']) {
      await lesson(page, key);
      await page.evaluate(k => {
        for (let i = 0; i < 3; i++) window.__pool.onboarding.missed(k, 'Try again.');
      }, key);
      await frame(page);
      await page.locator('#obcall [data-ob=showme]').waitFor();
      const layout = await page.locator('#obcall').evaluate(card => {
        const box = selector => card.querySelector(selector).getBoundingClientRect();
        const label = node => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect();
        };
        const link = card.querySelector('[data-ob=skip]');
        const titles = [...card.querySelectorAll('.obname,.obstep')].filter(n => n.offsetWidth).map(label);
        return {
          clear: titles.length > 0 && titles.every((r, i) =>
            r.right <= (titles[i + 1]?.left ?? box('[data-ob=showme]').left)),
          gap: box('.obhead').right - label(link).right,
          inside: link.offsetHeight >= 44 && box('[data-ob=skip]').right <= card.getBoundingClientRect().right,
          insets: [...card.querySelectorAll('.obacts button:not(.link,[hidden])')].map(b => {
            const r = b.getBoundingClientRect(), text = label(b);
            return Math.min(text.left - r.left, r.right - text.right);
          })
        };
      });
      if (key === 'lesson-call') assert.ok(layout.clear, 'Call and its counter clear Show me');
      else {
        assert.equal(layout.insets.length, 2);
        assert.ok(layout.insets.every(n => n >= 16.5), 'both filled labels have a 17px inset');
        assert.ok(Math.abs(layout.gap) < 1, 'Choose a game ends at the header edge');
      }
      assert.ok(layout.inside, 'the full link target fits inside the card');
    }
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding: welcome, a lesson with its rows, lit caps and veil, a hint after three misses, then nothing shows', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 860 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, srv.url, 'desk');
    for (const id of ['#obwelcome', '#obcall', '#obstrip', '#obsetup']) assert.ok(!(await page.locator(id).isVisible()), `${id} hidden until the flow opens`);

    await page.evaluate(() => window.__pool.onboarding.view.show('welcome')); await frame(page); await frame(page);
    assert.ok(await page.locator('#obwelcome').isVisible());
    assert.equal(await page.locator('#obwline').innerText(), 'Learn the controls in six short lessons.');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-ob')), 'begin', 'focus on Start lessons (story 1)');
    assert.match(await page.locator('#obwdev').innerText(), /mouse and keyboard/);
    const h = await page.locator('#obwelcome [data-ob=begin]').boundingBox();
    assert.ok(h && h.height >= 48, `Start lessons is a 48 px Thumb control: ${h?.height}`);

    await lesson(page, 'lesson-aim'); await frame(page);
    assert.ok(!(await page.locator('#obwelcome').isVisible()) && await page.locator('#obcall').isVisible());
    assert.equal(await page.locator('#obcall .obname').innerText(), 'Aim');
    assert.equal(await page.locator('#obcall .obstep').innerText(), '1 of 6');
    // The guide can pin hover without a pointer, including on a touch screen.
    const skipLink = page.locator('#obcall [data-ob=skip]');
    const ink = () => skipLink.evaluate(node => getComputedStyle(node).color);
    const restingInk = await ink();
    await skipLink.hover();
    assert.equal(await ink(), restingInk, 'hover keeps dark text on the ivory lesson');
    await page.mouse.move(0, 0);
    await skipLink.evaluate(node => node.dataset.look = 'hover');
    assert.equal(await ink(), restingInk, 'the pinned hover keeps the same contrast');
    await skipLink.evaluate(node => delete node.dataset.look);
    assert.equal(await page.locator('#obcall .obrows li').count(), 3, 'every way to aim is listed: the drag, the arrows, Shift');
    assert.match(await page.locator('#obcall .obrows').innerText(), /Drag on the table[\s\S]*←\s*→[\s\S]*Shift/);
    assert.ok(await page.locator('.obveil').isVisible(), 'the table dims round the lit circle');
    assert.match(await page.locator('.obspot').evaluate(e => e.style.transform), /^translate\(.+\) scale\(/, 'the circle moves by transform');
    assert.ok(!(await page.locator('#scoreline').isVisible()), 'the strip stands in for the score line');
    assert.deepEqual(await page.locator('#obstrip .cap.lit').evaluateAll(es => es.map(e => e.dataset.cap)), ['←', '→', 'Shift']);
    await page.evaluate(() => window.__pool.onboarding.view.key('←', true)); 
    assert.equal(await page.locator('#obstrip .cap.hit').count(), 1, 'a pressed key presses its cap');
    assert.equal(await page.locator('#obcall kbd.hit').count(), 1, 'and its cap in the callout');
    await page.evaluate(() => window.__pool.onboarding.view.key('←', false));
    assert.equal(await page.locator('.hit').count(), 0);
    // the callout sits inside the table
    const [cb, tb] = [await page.locator('#obcall').boundingBox(), await page.locator('#table').boundingBox()];
    assert.ok(cb.x >= tb.x && cb.y >= tb.y && cb.x + cb.width <= tb.x + tb.width && cb.y + cb.height <= tb.y + tb.height, 'the callout stays on the table');

    await lesson(page, 'lesson-draw'); await frame(page);
    assert.equal(await page.locator('#obcall .obname').innerText(), 'Spin');
    assert.match(await page.locator('#obcall .obrows').innerText(), /S\s*Lower the tip[\s\S]*↑[\s\S]*Set power.[\s\S]*Space/);
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.light), 'pad', 'the spin control is lit');
    const miss = () => page.evaluate(() => window.__pool.onboarding.missed('lesson-draw', 'Lower the tip for more draw.'));
    await miss(); await miss(); await frame(page);
    assert.match(await page.locator('#obcall .obline').innerText(), /^Hit the cue ball low/);
    const demo = page.locator('#obcall [data-ob=showme]');
    assert.ok(await demo.isHidden(), 'two misses still leave the player to try');
    await miss(); await frame(page);
    const retry = page.locator('#obcall .obretry');
    assert.equal(await retry.innerText(), 'Lower the tip for more draw.');
    await page.evaluate(() => window.__pool.onboarding.missed('lesson-draw', 'Missed the pocket. Aim straight at the 1.'));
    await frame(page);
    assert.equal(await retry.innerText(), 'Missed the pocket. Aim straight at the 1.');
    const live = () => page.evaluate(() => {
      const p = window.__pool;
      return [p.controller.snapshot(), p.model().stroke, p.onboarding.state(), p.log.shots(), p.replay.count()];
    });
    const before = await live();
    await demo.click();
    await page.waitForFunction(() => window.__pool.replay.state().active);
    assert.ok(await page.locator('#sharebtn').isDisabled());
    await page.waitForSelector('#obcall[data-run]', { state: 'attached' });
    await page.waitForFunction(() => !window.__pool.replay.state().active);
    await frame(page);
    assert.deepEqual(await live(), before, 'the example leaves the lesson and history untouched');
    assert.ok(await page.locator('#obcall [data-ob=skip]').isVisible());
    assert.equal((await state(page)).step, 'lesson-draw', 'the hint leaves the same lesson ready to retry');

    await lesson(page, 'lesson-call'); await frame(page);
    assert.doesNotMatch(await page.textContent('#hint'), /called from your aim/);
    await page.locator('.pmark[data-pocket="3"]').click(); await frame(page);
    assert.match(await page.textContent('#hinttext'), /Choose Next ball/);
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.__pool.controller.setPower(.5);
    });
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => window.__pool.controller.model().mode), 'aim');
    await frame(page);
    assert.match(await page.textContent('#status'), /Call a ball/);
    await page.click('#obcall [data-ob=ball]'); await frame(page);
    assert.match(await page.textContent('#status'), /Called shot · 1 in the .*Check your aim/);
    assert.equal(await page.textContent('#hinttext'), await page.textContent('#status'));

    await page.evaluate(() => window.__pool.onboarding.view.show(null)); await frame(page);
    for (const id of ['#obwelcome', '#obcall', '#obstrip', '#obsetup', '.obveil']) assert.ok(!(await page.locator(id).isVisible()), `${id} hidden once the flow closes`);
    assert.ok(await page.locator('#scoreline').isVisible());
    assert.equal(await page.evaluate(() => document.querySelector('.game').dataset.light), undefined);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding: the lesson and shot labels stay inside a phone, with and without cropped rails', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width, height] of [[320,640], [375,667], [390,844], [430,932]]) {
      const opts = { viewport: { width, height }, hasTouch: true, isMobile: true };
      let page = await firstVisit(browser, opts);
      await page.goto(srv.url);
      assert.ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
      // Start with the card partly scrolled toward the write-up.
      if (width === 375) {
        // The write-up arrives after the load event; until then the page is too short to scroll this far.
        await page.waitForFunction(() => document.documentElement.scrollHeight - innerHeight >= 120);
        await page.evaluate(() => window.scrollTo(0, 120));
        assert.equal(await page.evaluate(() => scrollY), 120);
        const start = await centre(page, '#obwelcome [data-ob=begin]');
        await page.touchscreen.tap(start.x, start.y);
      } else await page.tap('#obwelcome [data-ob=begin]');
      await page.waitForSelector('.game[data-lesson=lesson-aim]:not([data-bleed])');
      const check = async selector => {
        const box = await page.locator(selector).boundingBox();
        const {width, height} = page.viewportSize();
        assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
          selector + ' outside ' + width + ' × ' + height + ' ' + JSON.stringify(box));
      };
      const checkLessons = async () => {
        const {width, height} = page.viewportSize();
        for (const name of ['aim', 'shoot', 'power', 'draw', 'angle', 'call']) {
          if (name !== 'aim') await lesson(page, 'lesson-' + name);
          await frame(page); await frame(page);
          await check('#obcall');
          const hits = await page.locator('#table .ball').evaluateAll(balls => balls.map(b => {
            const r = b.getBoundingClientRect();
            return !!document.elementFromPoint(r.x + r.width/2, r.y + r.height/2)?.closest('#table');
          }));
          assert.ok(hits.length && hits.every(Boolean), `${width} × ${height} ${name} ball centres: ${hits}`);
          if (name === 'power' && width === 320 && !await page.locator('.game[data-bleed]').count()) {
            await page.locator('#stroke-actions').scrollIntoViewIfNeeded();
            await check('#power');
          }
        }
      };
      await checkLessons();
      if (width === 320) {
        await page.setViewportSize({ width:height, height:width });
        await lesson(page, 'lesson-aim');
        await checkLessons();
      }
      await page.tap('#obcall [data-ob=skip]');
      await page.waitForSelector('#obsetup');
      await page.close();
      page = await browser.newPage(opts);
      await open(page, srv.url + '#play', 'touch');
      await page.waitForSelector('.game[data-bleed]');
      await lesson(page, 'lesson-aim');
      await checkLessons();
      const action = name => page.tap(`#obcall [data-ob=${name}]`, { timeout:4000 });
      assert.ok(await page.locator('#obcall .obline').isVisible());
      const one = await centre(page, '.ball[data-id="1"]');
      await page.touchscreen.tap(one.x, one.y); await frame(page);
      assert.equal(await page.locator('#obcall .obprogress').innerText(), 'Ball — · Pocket —');
      assert.match(await page.locator('#status').textContent(), /Aiming at the 1/);
      await action('place');
      await page.touchscreen.tap(width/2, height*.61);
      await action('ball');
      await frame(page);
      assert.match(await page.textContent('#status'), /Choose Next pocket/);
      await action('pocket');
      await frame(page);
      assert.match(await page.locator('#obcall .obprogress').innerText(), /^Called shot · 1 in the /);
      assert.equal(await page.textContent('#hinttext'), await page.textContent('#status'));
      assert.ok((await page.textContent('#status')).startsWith(await page.textContent('#obcall .obprogress')));
      assert.ok(await page.evaluate(() => {
        const pocket = window.__pool.model().picks.pocket;
        const title = document.querySelector(`.pmark[data-pocket="${pocket}"]`).title;
        return document.querySelector('#obcall .obprogress').textContent.endsWith(title);
      }), 'the explicit pocket name follows the rotated table');
      await action('ball'); await action('ball'); await frame(page);
      assert.match(await page.locator('#obcall .obprogress').innerText(), /^Ball — · Pocket /, 'cycling past the last ball clears the call');
      assert.match(await page.textContent('#status'), /Choose Next ball/);
      await action('skip'); await frame(page);
      await page.tap('#obsetup [data-game=eight]');
      await frame(page);
      assert.equal(await page.locator('#obsetup [data-ob=back]').innerText(), 'Play 9-ball instead');
      if (width === 320) {
        await page.locator('#obsetup').evaluate(dialog => dialog.requestClose()); // native cancel, same path as system Back
      } else await page.tap('#obsetup [data-ob=back]');
      await frame(page);
      assert.equal(await page.evaluate(() => window.__pool.model().match.game), 'nine', 'Back leaves the pending game uncommitted');
      await page.evaluate(() => {
        window.__pool.onboarding.view.show(null);
        document.querySelector('#fullbtn').click();
        window.__pool.controller.setPower(.45);
      });
      await frame(page);
      await check('#shot');
      await check('#pwv');
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding: tapping the cue ball reveals the spin control in both touch lessons', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width,height] of [[320,568],[320,640],[390,844],[568,320],[844,390]]) {
      const page = await browser.newPage({ viewport:{width,height}, hasTouch:true, isMobile:true, reducedMotion:'reduce' });
      await open(page, srv.url + '#play', 'touch');
      for (const key of ['lesson-angle','lesson-draw']) {
        await lesson(page, key);
        await frame(page);
        const cue = await centre(page, '.ball[data-id="0"]');
        // The strip ignores pointer events, but can still paint over the ball.
        const hints = page.locator('#obstrip');
        const strip = await hints.isVisible() && await hints.boundingBox();
        assert.ok(!strip || cue.y < strip.y || cue.y > strip.y + strip.height, `${width} px: ${key} leaves the cue ball visible`);
        await page.touchscreen.tap(cue.x, cue.y);
        await frame(page);
        const dial = await page.locator('#sbwrap').boundingBox();
        assert.ok(dial && dial.y >= 0 && dial.y + dial.height <= height, `${width} px: ${key} brings the dial into view`);
        const action = key === 'lesson-angle' ? '#raisecue' : '[data-quick=draw]';
        assert.ok(await page.locator(action).evaluate(button => {
          const r = button.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight && button.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
        }), width + ' px: ' + action + ' takes taps without scrolling');
        if (height > width) {
          const hits = await page.locator('#obcall .obacts button:visible').evaluateAll(buttons => buttons.filter(b => {
            const r = b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
          }).map(b => b.dataset.ob));
          assert.deepEqual(hits, key === 'lesson-angle' ? ['raise','skip'] : ['skip'], key + ' actions take taps');
          const stack = await page.locator('#obcall, #status, .right').evaluateAll(parts =>
            parts.map(el => el.getBoundingClientRect().toJSON()).sort((a,b) => a.top - b.top));
          assert.equal(stack.length, 3);
          assert.ok(stack.every((r,i) => r.width > 1 && r.top >= (i ? stack[i-1].bottom : 0) && r.bottom <= height),
            `${width} px: ${key} shows the lesson, referee and spin control without overlap`);
          await page.keyboard.press('Escape');
        } else await page.evaluate(() => scrollTo(0,0));
      }
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding: the setup shelf on a phone: 9-ball against the club computer, race to 3, Start in view and focused; a drill hides the opponent', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await open(page, srv.url, 'touch');
    await page.evaluate(() => window.__pool.onboarding.view.show('setup')); await frame(page); await frame(page);
    assert.equal(await page.locator('#obsetup [aria-pressed=true][data-game]').getAttribute('data-game'), 'nine');
    assert.equal(await page.locator('#obsetup [data-opp]:has(:checked)').getAttribute('data-opp'), 'club');
    assert.equal(await page.locator('#oblenv').innerText(), 'Race to 3');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-ob')), 'start', 'Start has focus (story 7)');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'setup-room', 'Tab wraps inside the shelf');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.ob), 'start');
    assert.ok(await page.locator('#obsetup').evaluate(e => e.matches(':modal')), 'the game beneath is inert');
    const s = await page.locator('#obsetup [data-ob=start]').boundingBox();
    assert.ok(s && s.y >= 0 && s.y + s.height <= 667 && s.height >= 48, `Start is in view on a phone: ${JSON.stringify(s)}`);
    assert.ok(await page.locator('.obscroll').evaluate(e => e.scrollHeight > e.clientHeight), 'the shelf scrolls under a pinned Start');
    // Count games from the rules, so a missing tile cannot hide behind a check of existing buttons.
    const games = Object.keys(GAMES).filter(key => key !== 'drill');
    const tiles = await page.locator('#obsetup [data-game]:not([data-game^="drill:"])').evaluateAll(bs => bs.map(b => {
      const svg = b.querySelector('svg'), rect = svg?.getBoundingClientRect();
      return { game: b.dataset.game, name: b.querySelector('b').innerText, decorative: svg?.ariaHidden,
        size: [rect?.width, rect?.height], art: svg?.innerHTML };
    }));
    assert.deepEqual(tiles.map(t => t.game).sort(), games.sort());
    for (const t of tiles) {
      assert.ok(t.name && t.art && t.decorative === 'true', `${t.game} has a name and a decorative drawing`);
      assert.deepEqual(t.size, [28, 28], t.game);
    }
    assert.equal(new Set(tiles.map(t => t.art)).size, games.length, 'each game has its own drawing');
    for (const name of ['Shorter', 'Longer']) {
      const step = page.getByRole('button', { name, exact: true });
      assert.ok(await step.locator('svg[aria-hidden=true]').isVisible(), name);
    }
    assert.equal(await page.locator('#obsetup [data-ob=back]').innerText(), 'Back to table');
    assert.equal(await page.locator('#obsetup [data-ob=start]').innerText(), 'Start match');
    await page.tap('[data-opp=human]'); await frame(page);
    assert.equal(await page.locator('#oboppnote').innerText(), 'Two people on this device');
    await page.tap('[data-opp=club]');
    await page.keyboard.press('ArrowRight');
    assert.ok(await page.getByRole('radio', { name:'Strong' }).isChecked());
    await frame(page);
    assert.equal(await page.locator('#oboppnote').innerText(), 'Computer opponent · Strong');
    assert.equal(await page.locator('.obseg input:checked:focus').inputValue(),'strong');
    assert.equal(await page.locator('.obseg').evaluate(group => getComputedStyle(group).outlineStyle),'solid');
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('[data-len="-1"]').evaluate(el => el === document.activeElement));
    for (let i=0; i<2; i++) await page.keyboard.press('Enter');
    await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), 'Open play');
    assert.ok(await page.locator('[data-len="-1"]').evaluate(el => el.ariaDisabled === 'true' && el === document.activeElement));
    assert.equal(await page.locator('.obstepper').evaluate(group => getComputedStyle(group).outlineStyle), 'solid');
    const longer = page.getByRole('button', { name:'Longer' });
    await longer.tap();
    const target = await longer.boundingBox();
    // The whole 48 px slot takes a tap, including the padding above the icon.
    await page.touchscreen.tap(target.x + target.width/2, target.y + target.height/2 - 23);
    await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), 'Race to 3');
    await page.evaluate(() => window.__pool.onboarding.view.setPick({ game: 'drill:stop', opponent: 'club', length: 3 })); await frame(page);
    assert.equal(await page.locator('#obsetup [data-ob=start]').innerText(), 'Start drill');
    assert.ok(!(await page.locator('#obopp').isVisible()) && !(await page.locator('#oblen').isVisible()), 'a drill has no opponent or length');
    await page.evaluate(() => window.__pool.onboarding.view.setPick({ game: 'straight', opponent: 'pro', length: 50 })); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '50 points');
    for (const key of ['onepocket', 'bank']) {
      await page.tap(`#obsetup [data-game=${key}]`); await frame(page);
      assert.equal(await page.locator('#oblenl').innerText(), 'Games to win');
    }
    await page.tap('#obsetup [data-game=eight]');
    await page.tap('#obsetup [data-opp=human]');
    const more = '#obsetup [data-ob=more]';
    await page.tap(more);
    assert.equal(await page.inputValue('#game'), 'eight');
    assert.equal(await page.inputValue('#p2'), '');
    assert.equal(await page.inputValue('#race'), '3');
    await page.selectOption('#race', '5');
    await page.selectOption('#p2', 'strong');
    await page.tap('#closesettings'); await frame(page);
    const pick = () => page.evaluate(() => window.__pool.onboarding.view.pick());
    const saved = { game: 'eight', opponent: 'strong', length: 5 };
    assert.deepEqual(await pick(), saved);
    assert.equal(await page.locator('#oblenv').innerText(), 'Race to 5');
    assert.ok(await page.locator(more).evaluate(e => e === document.activeElement));
    await page.tap(more);
    await page.selectOption('#game', 'straight'); await frame(page);
    assert.ok(!(await page.isVisible('#race')));
    await page.selectOption('#goal', '100');
    assert.deepEqual(await pick(), { game: 'straight', opponent: 'strong', length: 100 });
    await page.keyboard.down('Escape'); await page.keyboard.down('Escape'); await page.keyboard.up('Escape'); await frame(page);
    assert.equal(await shown(page), 'setup', 'a held Escape only dismisses Settings');
    assert.deepEqual(await pick(), saved);
    assert.equal(await page.evaluate(() => window.__pool.model().match.game), 'nine', 'the shelf has not started a match');
    await page.tap('[data-game=straight]'); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '50 points', 'the cancelled target stayed out of the saved lengths');
    await page.tap('[data-game=eight]'); await frame(page);
    assert.deepEqual(await pick(), saved);
    await page.tap('#obsetup [data-ob=start]'); await frame(page);
    assert.deepEqual(await page.evaluate(() => {
      const m = window.__pool.model().match;
      return { game: m.game, opponent: window.__pool.ai.level(), length: m.race };
    }), saved);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

/** A page that looks like a first visit: the game keeps the flow away from automation (navigator.webdriver), so turn that off. */
async function firstVisit(browser, opts = { viewport: { width: 1300, height: 860 } }) {
  const page = await browser.newPage(opts);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  return page;
}
const state = page => page.evaluate(() => window.__pool.onboarding.state());
const shown = page => page.evaluate(() => window.__pool.onboarding.view.screen());

/**
 * Turn the aim onto the lesson's line from the keyboard alone: arrow presses to the ghost ball's angle, then one press
 * at a time either side of it until the lesson passes (the guide includes throw, so the line sits a little off the ghost ball).
 */
async function aimByKeys(page) {
  const n = await page.evaluate(() => {
    const m = window.__pool.model(), P = m.params, c = m.balls.find(b => b.id === 0), o = m.balls.find(b => b.id === 1), pk = m.table.pockets[m.match.drill.pocket];
    const d = Math.hypot(pk.x - o.x, pk.y - o.y), gx = o.x - 2*P.R*(pk.x - o.x)/d, gy = o.y - 2*P.R*(pk.y - o.y)/d;
    const [ax, ay] = window.__pool.controller.aimDir(), turn = Math.atan2(gy - c.y, gx - c.x) - Math.atan2(ay, ax);
    return Math.round(Math.atan2(Math.sin(turn), Math.cos(turn))/(0.2*Math.PI/180));
  });
  for (let i = 0; i < Math.abs(n); i++) await page.keyboard.press(n > 0 ? 'ArrowLeft' : 'ArrowRight');
  // the line must stay in the pocket for half a second of game time, which a loaded machine stretches: wait for the pass, not a fixed time
  const passed = () => page.waitForFunction(() => window.__pool.onboarding.state().step !== 'lesson-aim', null, { timeout: 2000 }).then(() => true, () => false);
  for (let k = 1; k < 30; k++) {
    if (await passed()) return;
    for (let i = 0; i < k; i++) await page.keyboard.press(k % 2 ? 'ArrowLeft' : 'ArrowRight');
  }
}

test('onboarding flow: a first visit opens the welcome; Skip leads to the setup, and Start plays 9-ball against the club computer, race to 3', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await firstVisit(browser);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForFunction(() => window.__pool); await frame(page); await frame(page);
    assert.equal(await shown(page), 'welcome', 'no profile and no record: the welcome (story 1)');
    assert.ok(await page.locator('#obwelcome').isVisible());
    await page.click('#obwelcome [data-ob=device]'); await frame(page);
    assert.match(await page.locator('#obwdev').innerText(), /^Hints for keyboard only/, 'Change moves to the next device');
    await page.click('#obwelcome [data-ob=device]'); await frame(page);
    assert.match(await page.locator('#obwdev').innerText(), /Hints for touch/, 'a mouse can reach touch hints');
    await page.click('#obwelcome [data-ob=device]'); await frame(page);
    assert.match(await page.locator('#obwdev').innerText(), /mouse and keyboard/);
    await page.click('#obwelcome [data-ob=skip]'); await frame(page); await frame(page);
    assert.equal(await shown(page), 'setup');
    assert.equal((await state(page)).status, 'skipped', 'the record says skipped');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-ob')), 'start');
    // pick and step back to the default, through the buttons
    await page.click('#obsetup [data-game=straight]'); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '50 points');
    await page.click('#obsetup [data-len="1"]'); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '100 points');
    const longer = page.getByRole('button', { name:'Longer' });
    await longer.press('Enter'); await frame(page);
    assert.ok(await longer.evaluate(el => el.ariaDisabled === 'true' && el === document.activeElement));
    await page.keyboard.press('Enter'); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '150 points');
    await page.getByRole('button', { name:'Shorter' }).click(); await frame(page);
    assert.ok(await longer.isEnabled());
    await page.click('#obsetup [data-game=nine]'); await page.click('#obsetup [data-opp=pro]'); await page.click('#obsetup [data-opp=club]'); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), 'Race to 3');
    await page.click('[data-game=straight]'); await frame(page);
    assert.equal(await page.locator('#oblenv').innerText(), '100 points');
    await page.click('[data-game=nine]'); await frame(page);
    await page.click('#obsetup [data-ob=start]'); await frame(page);
    assert.equal(await shown(page), null);
    await assertRestored(page);
    const m = await page.evaluate(() => ({ game: window.__pool.model().match.game, race: window.__pool.model().match.race, level: window.__pool.ai.level(), p2: document.querySelector('#p2').value, picker: document.querySelector('#race').value }));
    assert.deepEqual(m, { game: 'nine', race: 3, level: 'club', p2: 'club', picker: '3' }, 'Start plays the pick and Settings shows it (story 7)');
    // the record is kept: the next visit goes straight to the game
    await page.reload(); await page.waitForFunction(() => window.__pool); await frame(page);
    assert.equal(await shown(page), null);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding flow: the keyboard alone passes Aim, Shoot opens, a miss is laid out again, and Esc then Skip leaves', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await firstVisit(browser);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(srv.url); await page.waitForFunction(() => window.__pool); await frame(page); await frame(page);
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-ob') === 'begin');
    const aim = () => page.evaluate(() => window.__pool.controller.aimDir());
    const initial = await aim();
    await page.keyboard.press('ArrowLeft'); await frame(page);
    assert.deepEqual(await aim(), initial, 'shot keys leave the table still behind the welcome');
    await page.keyboard.press('Enter');   // Start lessons has focus
    await frame(page);
    assert.equal(await shown(page), 'lesson');
    assert.equal((await state(page)).step, 'lesson-aim');
    await page.keyboard.down('ArrowLeft');
    await frame(page);   // the first shot key turns the hints to the keyboard's, and that frame rebuilds the strip
    assert.equal(await page.evaluate(() => window.__pool.onboarding.view.device()), 'keys');
    assert.deepEqual(await page.locator('#obstrip .cap.hit').evaluateAll(es => es.map(e => e.dataset.cap)), ['←'], 'the held key\'s cap stays pressed through the rebuild');
    await page.keyboard.up('ArrowLeft'); await frame(page);
    assert.equal(await page.locator('#obstrip .cap.hit').count(), 0, 'and comes up with the key');
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => { window.dispatchEvent(new Event('blur')); window.__pool.onboarding.view.setDevice('desk'); }); await frame(page);
    assert.equal(await page.locator('#obstrip .cap.hit, #obcall .hit').count(), 0, 'a lost focus lets go of every cap, past the next rebuild');
    await page.keyboard.up('ArrowRight');
    await page.evaluate(() => window.__pool.onboarding.view.setDevice('keys')); await frame(page);
    assert.equal(await page.evaluate(() => window.__pool.onboarding.view.device()), 'keys', 'a shot key with no mouse in use: the keyboard\'s hints');
    assert.ok(!(await page.locator('#obcall .obrows').innerText()).includes('Drag'), 'no drag named to a keyboard player');
    await aimByKeys(page);
    assert.equal((await state(page)).step, 'lesson-shoot', 'Aim passed from the keys');
    assert.equal(await page.locator('#obcall .obline').innerText(), 'Aim complete. Next up is Shoot.');
    // the passed lesson keeps its own place, and no end card shows or takes focus (Kim, 18 Dec: the flow skipped ahead)
    await page.waitForTimeout(600); await frame(page);
    assert.equal(await page.locator('#obcall .obstep').innerText(), '1 of 6', 'Aim\'s Done still says 1 of 6');
    assert.ok(!(await page.locator('#endcard').isVisible()), 'no end card over a lesson passed');
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'endnext');
    await page.waitForFunction(() => window.__pool.model().match.drill?.key === 'lesson-shoot', null, { timeout: 3000 });
    await frame(page);
    assert.equal(await page.locator('#obcall .obstep').innerText(), '2 of 6');
    assert.match(await page.locator('#obcall .obline').innerText(), /Aim the 1 at the marked corner again/);
    assert.match(await page.locator('#obcall .obrows').innerText(), /←\s*→[\s\S]*↑[\s\S]*Space/);
    // a miss: aim well off and shoot; the layout comes back at once, with no choice to make
    const before = await page.evaluate(() => window.__pool.model().balls.map(b => [b.id, b.x, b.y]));
    for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowLeft');
    for (let i = 0; i < 12; i++) await page.keyboard.press('r');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.__pool.model().mode === 'run');
    await page.waitForFunction(() => { const m = window.__pool.model(); return m.mode === 'aim' && !m.match.choice && m.match.drill.tries > 0; }, null, { timeout: 15000 });
    assert.deepEqual(await page.evaluate(() => window.__pool.model().balls.map(b => [b.id, b.x, b.y])), before, 'the same layout again');
    assert.equal(await shown(page), 'lesson');
    assert.ok(await page.locator('#obcall .obline').isVisible());
    assert.equal(await page.locator('#obcall .obretry').innerText(), (await state(page)).feedback);
    // A second Escape moves focus to Choose a game.
    await page.keyboard.press('Escape');
    assert.ok(await page.locator('#obcall .obescape').isVisible());
    assert.equal(await page.locator('#obcall [data-ob=skip]').innerText(), 'Choose a game');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement?.closest('#obcall') && document.activeElement.getAttribute('data-ob')), 'skip');
    await page.keyboard.press('Enter'); await frame(page);
    assert.equal(await shown(page), 'setup');
    await page.keyboard.press('Escape'); await frame(page);
    assert.equal(await shown(page), null, 'Esc closes the setup');
    assert.equal(await page.evaluate(() => window.__pool.model().match.game), 'nine', 'and the lesson gives way to a game');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

async function assertRestored(page) {
  const roots = '#table, .right, .info, #ctrlbtn, #taphint, #gamebar, #stroke-actions, .writeup-link, #writeup';
  assert.deepEqual(await page.locator(roots).evaluateAll(nodes =>
    nodes.filter(node => node.closest('[inert]')).map(node => node.id || node.className)), []);
}

test('Welcome and Resume block table gestures and shot controls until the card closes', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const screen of ['welcome', 'resume']) for (const width of [1300, 390, 320]) {
      const phone = width < 500;
      const page = await firstVisit(browser, phone ? { viewport: { width, height:844 }, isMobile:true, hasTouch:true } : undefined);
      if (screen === 'resume') await page.addInitScript(() => localStorage.setItem('poolhall.onboarding', JSON.stringify({
        v:1, status:'started', step:'lesson-draw', passed:['lesson-aim', 'lesson-shoot', 'lesson-power']
      })));
      await page.goto(srv.url + (width === 390 ? '#overview' : ''));
      await page.waitForSelector('#obwelcome'); await frame(page);
      assert.equal(await shown(page), screen);
      const shot = () => page.evaluate(() => {
        const { mode, stroke:{ phi, pull, theta, a, b } } = window.__pool.model();
        return { mode, phi, pull, theta, a, b };
      });
      const before = await shot();
      assert.ok(await page.locator('#status').evaluate(el => !!el.closest('[inert]')), 'the referee is quiet behind the card');
      assert.ok(await page.locator('#obwline[role=status]').evaluate(el => !el.closest('[inert]')), 'the card has its own live status');
      // A section link can open the write-up below a still-active card.
      if (width !== 320) {
        if (phone) {
          await page.waitForSelector('#overview');
          await page.waitForFunction(() => document.querySelector('#overview').getBoundingClientRect().top < innerHeight);
          assert.ok(await page.locator('#obwelcome').evaluate(el => el.getBoundingClientRect().bottom <= 0),
            'the card scrolls away with the game on a direct section link');
        } else {
          await page.click('.writeup-link', { timeout: 3000 });
          assert.equal(new URL(page.url()).hash, '#writeup');
        }
        await page.click('#writeup .toc a[href="#phys"]', { timeout: 3000 });
        assert.equal(new URL(page.url()).hash, '#phys');
        assert.equal(await shown(page), screen);
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await frame(page);
      }
      // Hit testing skips inert controls. Check only that the card leaves this point clear.
      const exposed = async (x, y) => assert.ok(await page.evaluate(([x,y]) => {
        const target = document.elementFromPoint(x,y);
        return target && !target.closest('#obwelcome');
      }, [x,y]), screen + ' ' + width + ' exposed at ' + x + ',' + y);
      const begin = page.locator('#obwelcome [data-ob=begin]');
      if (!phone) {
        await begin.press('Shift+Tab');
        assert.ok(await page.locator('.writeup-link:focus').count(), 'About link reachable from the card');
        await page.keyboard.press('ArrowLeft');
        // Space scrolls from a link. Finish that scroll before testing the fragment navigation.
        const scrolled = page.evaluate(() => new Promise(resolve => {
          const timer = setTimeout(() => resolve(0), 3000);
          document.addEventListener('scrollend', () => { clearTimeout(timer); resolve(scrollY); }, { once:true });
        }));
        await page.keyboard.press('Space');
        assert.deepEqual(await shot(), before, 'shot keys leave the table still from How it works');
        assert.ok((await scrolled) > 0, 'Space scrolls the page');
        await page.keyboard.press('Backslash');
        assert.equal(await page.locator('html[data-player]').count(), 0, 'player mode cannot hide the focused link');
        assert.ok(await page.locator('.writeup-link:focus').count());
        await page.keyboard.press('Enter');
        await page.waitForURL('**/#writeup');
      }
      await page.waitForSelector('#writeup .toc');
      await page.locator('#welcome-room').press('Tab');
      assert.ok(await page.locator('#writeup .toc a:focus').count(), 'Tab skips the inert controls');
      await page.keyboard.press('Shift+Tab');
      assert.ok(await page.locator('#welcome-room:focus').count());
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await frame(page);
      for (const id of ['power','nudger','pad','raisecue']) {
        assert.ok(await page.locator('#' + id).evaluate(node => !!node.closest('[inert]')),id);
      }
      if (phone) {
        const { x, y } = await centre(page, '.ball[data-id="1"]');
        await exposed(x,y);
        await page.touchscreen.tap(x, y);
        assert.equal(await page.locator('#table').evaluate(el => el === document.activeElement), false);
        // The 1 starts on the aim line. Drag off it to expose any change of angle.
        const session = await page.context().newCDPSession(page);
        const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', [{ x, y }]);
        await send('touchMove', [{ x:x + 50, y }]);
        await send('touchEnd', []);
        const bar = await page.locator('#power').boundingBox();
        const card = await page.locator('#obwelcome').boundingBox();
        const px = bar.x + bar.width / 2, py = Math.max(bar.y + 2, card.y + card.height + 3);
        // The card can leave only the bar's foot showing. The press owns the drag, so it may end past the bar.
        const endY = Math.max(bar.y + bar.height - 2, py + 20);
        assert.ok(endY - py >= 14, 'exposed power drag clears the 10 px touch threshold');
        await exposed(px,py);
        await send('touchStart', [{ x:px, y:py }]);
        await send('touchMove', [{ x:px, y:endY }]);
        await frame(page);
        assert.deepEqual(await shot(), before, 'touch cannot load power');
        await send('touchEnd', []);
      } else {
        const box = await page.locator('#table').boundingBox();
        const x = box.x + box.width * .18, y = box.y + box.height * .32;
        await exposed(x,y);
        for (const id of ['nudger','spinbtn']) {
          const point = await centre(page, '#' + id);
          await exposed(point.x,point.y);
          await page.mouse.click(point.x,point.y);
        }
        assert.deepEqual(await shot(),before,'no toolbar nudge');
        assert.equal(await page.locator('#spinbtn').getAttribute('aria-pressed'),'false');
        // Also exercise a panel already open when the card appears.
        await page.locator('.game').evaluate(game => game.dataset.shot = 'open');
        const bar = await page.locator('#power').boundingBox();
        const px = bar.x + bar.width / 2, py = bar.y + bar.height * .1;
        await exposed(px,py);
        await page.mouse.move(px,py);
        await page.mouse.down();
        await page.mouse.move(px,bar.y + bar.height * .55,{steps:5});
        assert.deepEqual(await shot(),before,'mouse cannot load power');
        await page.mouse.up();
        assert.deepEqual(await shot(),before,'release cannot fire');
        await page.locator('.game').evaluate(game => delete game.dataset.shot);
        await page.keyboard.down('ControlOrMeta');
        await page.mouse.move(x, y); await page.mouse.down();
        await page.mouse.move(x + 90, y, { steps:6 });
        assert.deepEqual(await shot(), before, screen + ' blocks power');
        await page.mouse.up(); await page.keyboard.up('ControlOrMeta');
      }
      await frame(page);
      assert.deepEqual(await shot(), before, screen + ' blocks aim and shots');
      if (width === 320) {
        // A #play navigation can enter full bleed while the card is already open.
        await page.evaluate(() => { location.hash = 'play'; });
        await page.waitForSelector('.game[data-bleed]');
        const controls = () => page.locator('#ctrlbtn').getAttribute('aria-expanded');
        const initial = await controls();
        await page.keyboard.press('h');
        assert.equal(await controls(), initial, 'H leaves the inert toolbar alone');
        await page.tap('#obwelcome [data-ob=skip]');
        await page.tap('#obsetup [data-ob=back]');
        assert.equal(await shown(page),null);
      } else {
        await begin.click();
        assert.equal(await shown(page), 'lesson');
      }
      await frame(page);
      await assertRestored(page);
      const ball = await centre(page, '.ball[data-id="1"]');
      if (phone) await page.touchscreen.tap(ball.x, ball.y);
      else await page.mouse.click(ball.x, ball.y);
      assert.ok(await page.locator('#table').evaluate(el => el === document.activeElement), 'lesson accepts table presses');
      const aim = (await shot()).phi;
      await page.keyboard.press('ArrowRight');
      assert.notEqual((await shot()).phi, aim, 'aim restored after leaving ' + screen);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

// A shot already in progress cannot consume the first visit or change a saved lesson.
async function checkMovingWelcome(page, screen) {
  const before = await state(page);
  assert.equal(before.status, screen === 'welcome' ? 'new' : 'started');
  const first = page.locator('#obwelcome [data-ob=begin]');
  await first.focus();
  const message = page.locator('#obwline[role=status]');
  const line = await message.innerText();
  await page.evaluate(() => {
    const c = window.__pool.controller;
    c.setTimeScale(.1); c.setPower(.3); c.fire();
    document.querySelector('#obwelcome [data-ob=begin]').click();
  });
  await frame(page);
  assert.equal(await message.innerText(), 'Wait for the balls to stop.');
  assert.ok(await first.evaluate(el => el === document.activeElement));
  await page.keyboard.press('Enter');
  assert.deepEqual(await state(page), before);
  const actions = page.locator('#obwelcome .obacts button');
  assert.equal(await actions.count(), 2);
  for (const button of await actions.all()) {
    assert.equal(await button.getAttribute('aria-disabled'), 'true');
    assert.ok(await button.evaluate(el => Number(getComputedStyle(el).opacity) < 1));
    await button.evaluate(el => el.click());
    assert.equal(await shown(page), screen);
    assert.deepEqual(await state(page), before);
  }
  await page.evaluate(() => window.__pool.controller.setTimeScale(1));
  // Let the browser deliver the worker's shot samples before checking the restored actions.
  await page.waitForFunction(() => window.__pool.model().mode !== 'run');
  await frame(page);
  assert.notEqual(await page.evaluate(() => window.__pool.model().mode), 'run');
  assert.equal(await message.innerText(), line);
  assert.equal(await actions.evaluateAll(els => els.every(el => !el.hasAttribute('aria-disabled'))), true);
  assert.equal(await shown(page), screen);
}

test('onboarding flow: a flow left part way offers to carry on from that lesson', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await firstVisit(browser);
    await page.addInitScript(() => localStorage.setItem('poolhall.onboarding', JSON.stringify({ v: 1, status: 'started', step: 'lesson-draw', passed: ['lesson-aim', 'lesson-shoot', 'lesson-power'] })));
    await page.goto(srv.url); await page.waitForFunction(() => window.__pool); await frame(page); await frame(page);
    assert.equal(await shown(page), 'resume');
    await checkMovingWelcome(page, 'resume');
    assert.equal(await page.locator('#obwline').innerText(), 'Spin · Lesson 4 of 6');
    await page.click('#obwelcome [data-ob=begin]'); await frame(page);
    assert.equal(await page.evaluate(() => window.__pool.model().match.drill?.key), 'lesson-draw');
    assert.equal(await page.locator('#obcall .obstep').innerText(), '4 of 6');
  } finally { await browser.close(); await srv.close(); }
});

test('onboarding flow: a game started during a lesson\'s Done is not replaced by the next lesson', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await firstVisit(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await page.goto(srv.url); await page.waitForFunction(() => window.__pool); await frame(page);
    assert.ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
    await checkMovingWelcome(page, 'welcome');
    await page.tap('#obwelcome [data-ob=device]'); await frame(page);
    assert.match(await page.locator('#obwdev').innerText(), /mouse and keyboard/);
    await page.tap('#obwelcome [data-ob=device]'); await frame(page);
    await page.tap('#obwelcome [data-ob=begin]'); await frame(page);
    assert.equal(await page.locator('#obstrip').getAttribute('data-device'), 'keys', 'tapping Start lessons keeps the chosen hints');
    await lesson(page, 'lesson-angle');
    await page.tap('#obcall [data-ob=raise]', { timeout:4000 });
    await page.waitForFunction(() => window.__pool.model().match.winner === 0);   // the cue angle lesson passes with no stroke
    await page.waitForFunction(() => document.querySelector('#obcall .obline')?.textContent === 'Jump cue ready. The Call lesson starts next.');
    assert.equal(await page.textContent('#hinttext'), await page.textContent('#obcall .obline'));
    await page.waitForTimeout(300);   // input has seen the pass
    await page.evaluate(() => window.__pool.controller.newGame('eight'));   // as Settings or a card would, inside the Done second
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.__pool.model().match.game), 'eight', 'the game the player chose stays');
    assert.ok(await page.locator('#obcall').isHidden());
    assert.ok(await page.locator('#scoreline').isVisible());
    assert.equal((await state(page)).status, 'skipped');
  } finally { await browser.close(); await srv.close(); }
});

test('Welcome and Resume offer full screen, and say so when only the window can be filled', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const key = BINDINGS.find(b => b.ctx === 'player').keys[0];
    // A phone in both orientations; `refused` stands in for an iPhone, which has no element full screen.
    for (const [w, h, refused] of [[1300, 860, false], [428, 745, true], [320, 568, true], [844, 390, false]]) {
      const touch = w !== 1300, at = `${w}x${h}`;
      const page = await browser.newPage({ viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
      if (refused) await page.addInitScript(() => Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined }));
      await open(page, srv.url, touch ? 'touch' : 'desk');
      for (const screen of ['welcome', 'resume']) {
        await page.evaluate(s => { if (s === 'resume') window.__pool.onboarding.open('lesson-power'); window.__pool.onboarding.view.show(s); }, screen);
        await frame(page);
        const btn = page.getByRole('button', { name: 'Full screen', exact: true }), note = page.locator('#obfullnote');
        const press = () => touch ? btn.tap() : btn.click();
        const player = () => page.locator('html[data-player]').count();
        assert.ok((await note.innerText()).includes(touch ? 'toolbar' : `press ${key} `), `${at}: where to find it later`);
        assert.ok(await btn.evaluate(b => b.offsetWidth >= 48 && b.offsetHeight >= 48), `${at}: a 48 px Thumb control`);
        await press();
        await page.waitForFunction(r => !!document.fullscreenElement === !r, refused); await frame(page);
        assert.equal(await player(), 1, `${at}: player mode`);
        assert.equal(await btn.getAttribute('aria-pressed'), 'true');
        assert.match(await note.innerText(), refused ? /bars around it stay/ : /again to leave/);
        assert.equal(await shown(page), screen, `${at}: the card stays`);
        // Player mode's own controls and message must not cover the card on a phone.
        assert.deepEqual(await page.locator('#obwelcome button').evaluateAll(bs => bs.filter(b => {
          const r = b.getBoundingClientRect(); if (!r.width) return false;
          return !b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).map(b => b.id || b.dataset.ob)), [], `${at} ${screen}: every button can be reached`);
        if (await page.locator('.game[data-bleed]').count()) assert.equal(await page.locator('#ctrlbtn, .info').evaluateAll(es => es.filter(e => getComputedStyle(e).visibility !== 'hidden').length), 0);
        await press();
        await page.waitForFunction(() => !document.fullscreenElement); await frame(page);
        assert.equal(await player(), 0, `${at}: the same button leaves`);
      }
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
