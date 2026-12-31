// Strokes and shortcuts use Command on macOS and Control elsewhere.

// CDP can acknowledge touchCancel before the renderer delivers pointercancel.
// Wait for delivery so a missed or incomplete rollback still fails the caller's assertion.
/** @param {import('playwright').Page} page @param {import('playwright').CDPSession} cdp */
export async function cancelTouch(page, cdp) {
  const cancel = await page.evaluateHandle(() => {
    const event = { delivered:false };
    document.addEventListener('pointercancel', () => { event.delivered = true; }, { capture:true, once:true });
    return event;
  });
  try {
    await cdp.send('Input.dispatchTouchEvent', { type:'touchCancel', touchPoints:[] });
    await page.waitForFunction(event => event.delivered, cancel, { timeout:2000 });
  } finally {
    await cancel.dispose();
  }
}

/** @param {import('playwright').Page} page @param {(dlg: import('playwright').Locator) => Promise<void>} fn */
export async function inSettings(page, fn) {
  await page.click('#settingsbtn');
  await fn(page.locator('#settings'));
  await page.click('#closesettings');
}
/** Show the settings tab that holds a setting (the dialog open), so it can be changed. @param {import('playwright').Page} page @param {string} sel */
export async function settingTab(page, sel) {
  const id = await page.$eval(sel, e => /** @type {HTMLElement} */ (e.closest('[role=tabpanel]')).id);
  await page.click(`#settings [role=tab][aria-controls="${id}"]`);
}
/** @param {import('playwright').Page} page @param {string} game */
export async function pickGame(page, game) {
  if (await page.locator('.game[data-bleed]').count()) {   // the full-bleed phone starts a game from the Menu
    await page.click('#menubtn');
    await page.click('[data-menu=new]');
    await page.click(`#obsetup [data-game="${game}"]`);
    await page.click('#obsetup [data-ob=start]');
  } else await inSettings(page, async () => { await page.selectOption('#game', game); });
  await page.waitForTimeout(120);
}

/** @param {import('playwright').Page} page @param {string} sel */
export async function centre(page, sel) { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width/2, y: b.y + b.height/2 }; }

/**
 * Aim at the screen point (x, y) the way a player does: a drag never points the cue, it turns it, so this drags along an
 * arc around the cue ball by the angle between the aim and the target (an aim drag turns by the pointer's turn around
 * the cue ball). @param {import('playwright').Page} page @param {number} x @param {number} y
 */
export async function aimAt(page, x, y) {
  const cb = await page.locator('.ball[data-id="0"]').boundingBox(), tb = await page.locator('#table').boundingBox();
  const cx = cb.x + cb.width/2, cy = cb.y + cb.height/2;
  const { delta, sign } = await page.evaluate(([x, y, cx, cy]) => {
    const p = /** @type {any} */ (window).__pool, c = p.controller, cue = c.cuePos(), [dx, dy] = c.aimDir(), t = p.toWorld(x, y);
    const wa = (/** @type {number} */ sx, /** @type {number} */ sy) => { const w = p.toWorld(sx, sy); return Math.atan2(w[1] - cue[1], w[0] - cue[0]); };
    const wrap = (/** @type {number} */ d) => Math.atan2(Math.sin(d), Math.cos(d));
    return { delta: wrap(Math.atan2(t[1] - cue[1], t[0] - cue[0]) - Math.atan2(dy, dx)), sign: Math.sign(wrap(wa(cx, cy + 100) - wa(cx + 100, cy))) };
  }, [x, y, cx, cy]);
  const r = 90, inside = (/** @type {number} */ a) => { const px = cx + r*Math.cos(a), py = cy + r*Math.sin(a); return px > tb.x + 6 && px < tb.x + tb.width - 6 && py > tb.y + 6 && py < tb.y + tb.height - 6; };
  let s0 = 0; for (let k = 0; k < 16; k++) { const a = k*Math.PI/8; if (inside(a)) { s0 = a; break; } }
  const turn = delta*sign, n = Math.max(2, Math.ceil(Math.abs(turn)/(3*Math.PI/180)));
  await page.mouse.move(cx + r*Math.cos(s0), cy + r*Math.sin(s0)); await page.mouse.down();
  for (let i = 1; i <= n; i++) { const a = s0 + turn*i/n; await page.mouse.move(cx + r*Math.cos(a), cy + r*Math.sin(a)); }
  await page.mouse.up();
}

/** Stroke from (x, y) by (dx, dy) and release. @param {import('playwright').Page} page */
export async function stroke(page, x, y, dx, dy) {
  await page.keyboard.down('ControlOrMeta');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  await page.keyboard.up('ControlOrMeta');
}
/**
 * Load the game with Player 2 set for the test: human (null) unless a test is about the computer, so a
 * suite's turns stay its own and parallel suites don't all run computer searches at once.
 * @param {import('playwright').Page} page @param {string} url @param {null | 'club' | 'strong' | 'pro'} [p2]
 */
export async function openTable(page, url, p2 = null) {
  await page.goto(url); await page.waitForSelector('.ball[data-id="0"]');
  await page.evaluate(l => window.__pool.ai.setLevel(l), p2);
}

/** Pin the spin and power controls open with the toolbar's spin button (they are hidden by default off a touch screen). @param {import('playwright').Page} page */
export async function showShotControls(page) {
  if (await page.locator('#spinbtn').getAttribute('aria-pressed') !== 'true') await page.click('#spinbtn');
}
