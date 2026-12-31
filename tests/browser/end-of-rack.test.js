// The end of a rack or a match: the result card over the table and its next steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { pickGame, openTable } from './ui.js';

/** Put the controller in a finished rack: `who` won it with this message. */
const finish = (page, who, msg) => page.evaluate(([who, msg]) => {
  const c = window.__pool.controller, s = c.snapshot();
  s.match.winner = who; s.match.players[who].racks++; s.match.msg = msg; c.restore(s);
}, [who, msg]);
const match = page => page.evaluate(() => { const st = window.__pool.model().match; return { winner: st.winner, breaker: st.breaker, racks: st.players.map(p => p.racks) }; });
const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

test('end of a rack: result card, hide and show, next rack, new match; a match to a goal offers a rematch', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    assert.equal(await page.locator('#endcard').isVisible(), false, 'no card during a rack');

    await finish(page, 1, 'Player 2 pockets the 9.'); await frame(page);
    assert.ok(await page.locator('#endcard').isVisible(), 'the card shows when the rack is won');
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 2 wins the rack');
    assert.equal(await page.locator('#endhow').innerText(), 'Player 2 pockets the 9.');
    assert.equal(await page.locator('#endnext').innerText(), 'Next rack');
    assert.equal(await page.locator('#endnew').innerText(), 'New match');
    for (const id of ['#statvalues', '#endxp', '#endcap', '#statguide']) assert.ok(await page.locator(id).isHidden(), `${id} waits under Match details`);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'endnext', 'focus goes to the next step');
    assert.match(await page.locator('#endscore').innerText(), /0[\s\S]*Player 1[\s\S]*1[\s\S]*Player 2/);
    assert.equal(await page.locator('#endcap').textContent(), 'Next rack keeps 0–1. Player 2 breaks next. New match resets the score to 0–0.');
    const xp = await page.locator('#endxp').textContent();
    assert.match(xp, /\d\u00a0XP total/);
    assert.doesNotMatch(xp, /\d XP/);
    await page.locator('#endnew').focus();
    assert.equal(await page.locator('#endnew').getAttribute('aria-describedby'), 'endcap');

    // hide to look at the table, then bring it back; Escape hides too
    await page.click('#endhide');
    assert.ok(!(await page.locator('#endcard').isVisible()) && await page.locator('#endshow').isVisible(), 'hidden card leaves a pill');
    await page.click('#endshow');
    assert.ok(await page.locator('#endcard').isVisible(), 'the pill brings the card back');
    await page.keyboard.press('Escape');
    assert.ok(!(await page.locator('#endcard').isVisible()), 'Escape hides the card');
    await page.click('#endshow');

    // next rack: the card goes, the rack count stays, the other player breaks
    await page.keyboard.press('Enter'); await frame(page);
    let m = await match(page);
    assert.ok(m.winner === null && m.racks[1] === 1 && m.breaker === 1, `next rack keeps the count: ${JSON.stringify(m)}`);
    assert.ok(!(await page.locator('#endcard').isVisible()) && !(await page.locator('#endshow').isVisible()), 'no card in the new rack');

    await page.click('#undo'); await frame(page);
    assert.equal(await page.locator('#endhow').innerText(), 'Player 2 pockets the 9.', 'Undo restores the deciding event');
    await page.click('#endnext'); await frame(page);

    // new match: counts go back to zero
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    await page.click('#endnew'); await frame(page);
    m = await match(page);
    assert.ok(m.winner === null && m.racks[0] === 0 && m.racks[1] === 0, `new match resets the count: ${JSON.stringify(m)}`);

    // Settings opens the Play tab
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    await page.click('#endchange');
    assert.ok(await page.locator('#settings').isVisible(), 'Settings opens settings');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'endchange', 'Escape returns to Settings');
    await page.keyboard.press('Enter');
    await page.click('#closesettings');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'endchange', 'Done returns to Settings');

    // a game played to a goal: the match is over and the next step is to play again
    await pickGame(page, 'straight');
    await finish(page, 0, 'Player 1 reaches 50 points.'); await frame(page);
    assert.match(await page.locator('#endkick').innerText(), /match over/i);
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 1 wins');
    assert.equal(await page.locator('#endscore .kick').textContent(), 'Points');
    assert.equal(await page.locator('#endcap').textContent(), 'Player 2 breaks in a rematch. Player 1 breaks in a new match. Both reset the score and match stats.');
    assert.equal(await page.locator('#endnext').innerText(), 'Rematch');
    assert.equal(await page.locator('#endnew').innerText(), 'New match');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('race to N: the card counts the race and shows the match stats; winning the race ends the match and Rematch starts from 0–0', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url); await page.waitForSelector('.ball[data-id="0"]');
    assert.equal(await page.locator('#gamerace').innerText(), 'race to 5', 'the visible race and the spoken target agree');
    assert.ok(!(await page.locator('#gamename').isVisible()) || (await page.locator('#gamename').boundingBox()).width <= 1, 'no game name in the score line');
    await page.click('#settingsbtn');
    assert.equal(await page.locator('#race').inputValue(), '5', 'the settings show the race');
    await page.selectOption('#race', '3'); await page.click('#closesettings'); await frame(page);
    let m = await page.evaluate(() => window.__pool.model().match.race);
    assert.equal(m, 3, 'picking a race starts a match to it');

    // a rack won 1–0 in a race to 3: not over, the stats table is there
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.players[0].stats = { shots: 9, pots: 7, made: 6, fouls: 1, bestRun: 5, breakAndRuns: 1 }; c.restore(s); });
    await page.evaluate(() => {
      document.querySelector('#endnext').addEventListener('focus', () => {
        window.resultOpacity = getComputedStyle(document.querySelector('#endcard')).opacity;
      }, { once: true });
    });
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    assert.equal(await page.evaluate(() => window.resultOpacity), '1', 'the decision is visible when Enter can advance');
    assert.match(await page.locator('#endkick').innerText(), /race to 3/i);
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 1 wins the rack');
    assert.equal(await page.locator('#endnext').innerText(), 'Next rack');
    await page.locator('#statfold').press('Enter');
    assert.match(await page.locator('#endcap').innerText(), /Next rack keeps 1–0\./);
    const table = page.getByRole('table', { name: 'Match stats' });
    assert.deepEqual(await table.getByRole('columnheader').allTextContents().then(labels => labels.slice(1)), ['Player 1', 'Player 2']);
    assert.equal(await table.getByRole('rowheader').count(), 5);
    assert.equal(await table.getByRole('cell').count(), 10);
    const guide = page.locator('#statguide > summary');
    assert.ok(await guide.isVisible());
    assert.equal(await guide.innerText(), 'Stats guide');
    assert.equal(await table.getByRole('columnheader', { name: 'Statistic' }).count(), 1);
    assert.ok(await guide.evaluate(row => row.offsetHeight >= 44));
    const stats = await table.innerText();
    assert.match(stats, /Balls credited\s+7\s+0/); assert.match(stats, /Shots with a credited ball\s+6 of 9\s+0 of 0/); assert.match(stats, /Break and runs\s+1\s+0/);

    await guide.press('Space');
    assert.ok(await page.locator('#statguide p:first-of-type').isVisible());
    assert.match(await page.locator('#statguide').innerText(), /21 of your 31 shots/);
    await guide.press('Enter');
    assert.ok(await page.locator('#statguide p:first-of-type').isHidden());
    await page.locator('#endnext').focus();

    // the third rack: the match is over
    await page.keyboard.press('Enter'); await frame(page);
    await page.evaluate(() => { const c = window.__pool.controller, s = c.snapshot(); s.match.players[0].racks = 2; c.restore(s); });
    await finish(page, 0, 'Player 1 pockets the 9.'); await frame(page);
    assert.match(await page.locator('#endkick').innerText(), /match over/i);
    assert.equal(await page.locator('#endtitle').innerText(), 'Player 1 wins the match');
    assert.ok(await page.locator('#statvalues').isHidden(), 'a new result starts folded');
    assert.match(await page.locator('#endscore').innerText(), /3[\s\S]*Player 1[\s\S]*0[\s\S]*Player 2/);
    assert.equal(await page.locator('#endnext').innerText(), 'Rematch');
    assert.ok(await page.locator('#endnew').isHidden(), 'both actions would let Player 1 break');
    assert.equal(await page.locator('#endcap').textContent(), 'Rematch resets the score and match stats. Player 1 breaks.');
    assert.equal(await page.locator('#restart').getAttribute('aria-label'), 'Rematch');
    await page.keyboard.press('Enter'); await frame(page);
    m = await page.evaluate(() => { const st = window.__pool.model().match; return { race: st.race, racks: st.players.map(p => p.racks), pots: st.players[0].stats.pots, winner: st.winner }; });
    assert.deepEqual(m, { race: 3, racks: [0, 0], pots: 0, winner: null }, 'a rematch is the same race from 0–0');
    assert.equal(await page.locator('#status').innerText(), 'Player 1 breaks.');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('a refused stroke brings back the choice and accepting it returns focus to play', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const touch of [false, true]) {
      const viewport = touch ? { width:390, height:844 } : { width:1280, height:800 };
      const page = await browser.newPage({ viewport, hasTouch:touch, isMobile:touch, reducedMotion:'reduce' });
      await openTable(page, srv.url + (touch ? '#play' : ''));
      const press = selector => touch ? page.tap(selector) : page.click(selector);
      const active = () => page.evaluate(() => document.activeElement.id);
      // Restart acts on the entire match. Undo must restore both the score and the stats.
      await page.evaluate(() => {
        const c = window.__pool.controller, s = c.snapshot();
        s.match.players[0].racks = 3;
        s.match.players[1].racks = 2;
        s.match.players[0].stats.shots = 27;
        s.match.breaker = 1;
        c.restore(s);
      });
      const counts = () => page.evaluate(() => {
        const { players, breaker } = window.__pool.model().match;
        return [players[0].racks, players[1].racks, players[0].stats.shots, breaker];
      });
      assert.equal(await page.locator('#restart').getAttribute('aria-label'), 'Restart match at 0–0');
      if (touch) await page.keyboard.press('h');
      if (touch) { await press('#menubtn'); await press('[data-menu=new]'); await press('#obsetup [data-ob=start]'); }   // the phone restarts from New game
      else await press('#restart');
      assert.deepEqual(await counts(), [0,0,0,0]);
      await press('#undo');
      assert.deepEqual(await counts(), [3,2,27,1]);
      if (touch) await page.keyboard.press('h');
      await page.evaluate(() => {
        const c = window.__pool.controller, s = c.snapshot();
        s.match.pushAvail = true;
        c.restore(s);
      });
      if (touch) await page.keyboard.press('h');   // Push out comes with the controls
      await press('#push');
      assert.equal(await page.locator('#status').innerText(), 'Push out is on for this shot. If legal, Player 2 chooses who shoots.');
      await press('#push');
      assert.equal(await page.locator('#status').innerText(), 'Push out cancelled.');
      if (touch) await page.keyboard.press('h');
      await page.evaluate(() => {
        const c = window.__pool.controller, s = c.snapshot();
        s.match.pushAvail = false;
        s.match.choice = { prompt:'Take this shot?', options:[{ id:'take', label:'Take' }, { id:'give', label:'Give back' }] };
        c.restore(s);
      });
      await press('#choicehide');
      assert.equal(await active(), 'choiceshow');
      const cue = await page.locator('.ball[data-id="0"]').boundingBox();
      const pos = [cue.x + cue.width/2, cue.y + cue.height/2];
      if (touch) await page.touchscreen.tap(...pos);
      else await page.mouse.click(...pos);
      await page.waitForSelector('#choice button:focus');
      assert.equal(await page.locator('#choice button:focus').getAttribute('data-choice'), 'take');
      assert.equal(await page.locator('.game[data-face="open"]').count(), 0);
      assert.equal(await page.evaluate(() => window.__pool.model().mode), 'aim');
      await press('[data-choice=take]');
      assert.equal(await active(), 'table');
      const phi = () => page.evaluate(() => window.__pool.model().stroke.phi);
      const before = await phi();
      await page.keyboard.press('ArrowLeft');
      assert.notEqual(await phi(), before);
      await finish(page, 0, 'Player 1 pockets the 9.');
      await page.waitForSelector('#endcard');
      if (touch) {
        assert.ok(await page.locator('.game[data-bleed]').isVisible());
        assert.ok((await page.locator('#status').boundingBox()).width <= 1, 'the ruling stays live without covering the title');
        assert.ok(await page.locator('#ctrlbtn').isHidden(), 'the controls handle cannot overlap result actions');
      }
      const targets = await page.locator('#endhide,.endacts button:not([hidden])').evaluateAll(es => es.map(e => e.offsetHeight));
      assert.equal(targets.length, 5);
      assert.ok(targets.every(h => h >= 44), targets.join(', '));
      await press('#endhide');
      assert.equal(await active(), 'endshow');
      await press('#endshow');
      assert.equal(await active(), 'endnext');
      assert.equal(await page.locator('#endcard').evaluate(card => card.getAnimations().length), 0, 'reduced motion reveals the result immediately');
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('phone results: Next rack is in view and Show result clears the score when Controls opens', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width, height] of [[320, 568], [320, 640], [390, 844], [568, 320], [844, 390]]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
      await openTable(page, srv.url + '#play');
      if (width > height) {
        await page.evaluate(() => {
          const c = window.__pool.controller, s = c.snapshot();
          s.match.pushAvail = true;
          c.restore(s);
        });
        await page.tap('#push');
        assert.ok(await page.locator('#status').evaluate(el => el.offsetHeight <= el.parentElement.clientHeight), 'the full push out notice fits beside the button');
        await page.tap('#push');
      }
      await finish(page, 0, 'Player 1 pockets the 9.');
      await page.waitForSelector('#endnext:focus');
      assert.ok(await page.locator('#endnext').evaluate(button => {
        const rect = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }), `Next rack is visible at ${width}px`);
      assert.ok(await page.locator('.endacts button:visible').evaluateAll(buttons => buttons.every(b =>
        b.scrollWidth <= b.clientWidth && b.offsetHeight === 48 && !b.querySelector('span'))), 'single-line result actions');
      assert.ok(await page.locator('#statvalues').isHidden());
      await page.tap('#statfold');
      assert.ok(await page.getByRole('table', { name: 'Match stats' }).isVisible());
      assert.ok(await page.locator('#statguide p:first-of-type').isHidden());
      await page.tap('#statfold');
      if (width < height) {
        await page.tap('#endhide');
        await page.tap('#ctrlbtn');
        await page.waitForFunction(() => getComputedStyle(document.querySelector('#scoreline')).opacity === '1');
        const score = await page.locator('#scoreline').boundingBox();
        const show = await page.locator('#endshow').boundingBox();
        assert.ok(show.y > score.y + score.height, `Show result clears both scores and the race at ${width}px`);
        await page.tap('#endshow');
        await page.locator('#endnext:focus').waitFor();
        assert.ok(await page.locator('#endundo').evaluate(button => {
          const rect = button.getBoundingClientRect();
          const bar = document.querySelector('#gamebar').getBoundingClientRect();
          return rect.bottom < bar.top && button.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2));
        }), 'Undo shot clears the toolbar and the raised aim nudges');
        await page.tap('#endchange');
        await page.tap('#closesettings');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'endchange');
      }
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});

test('phone choices: the penalty appears once and the folded choice clears the score', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    for (const [width,height] of [[320,640],[390,844],[568,320]]) {
      const page = await browser.newPage({ viewport:{width,height}, hasTouch:true, isMobile:true, reducedMotion:'reduce' });
      await openTable(page, srv.url + '#play');
      await page.evaluate(() => {
        const c = window.__pool.controller, s = c.snapshot();
        const prompt = 'Player 1 loses 2 points for a breaking violation. Player 2, choose how to continue.';
        s.match.msg = prompt;
        s.match.choice = {prompt, options:[{id:'accept',label:'Shoot from here'}, {id:'rerack',label:'Rerack for Player 1 to break'}]};
        c.restore(s);
      });
      await page.waitForSelector('#choicecard');
      const status = page.locator('#status');
      assert.equal(await status.textContent(),await page.textContent('#choiceprompt'));
      const choices = await page.locator('#choice button').evaluateAll(buttons => buttons.map(button => {
        const r = button.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && button.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
      }));
      assert.deepEqual(choices, [true,true], width + ' px: both actions reachable before scrolling');
      assert.ok((await status.boundingBox()).width <= 1, 'only the card paints the ruling');
      if (width > height) { await page.close(); continue; } // The folded phone controls are portrait only.
      await page.tap('#choicehide');
      await page.tap('#ctrlbtn');
      await page.waitForSelector('#scoreline');
      const score = await page.locator('#scoreline').boundingBox();
      const show = await page.locator('#choiceshow').boundingBox();
      assert.ok(show.y >= score.y + score.height + 6);
      await page.tap('#choiceshow');
      await page.waitForSelector('#choice button:focus');
      const card = await page.locator('#choicecard').boundingBox();
      assert.ok(card.y >= score.y + score.height && card.y + card.height < (await page.locator('#gamebar').boundingBox()).y);
      await page.close();
    }
  } finally { await browser.close(); await srv.close(); }
});
