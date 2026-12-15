// Shared steps for the browser tests: settings live in a dialog, strokes are Ctrl-drags (the
// tests run on Linux, where the stroke key is Ctrl).

/** @param {import('playwright').Page} page @param {(dlg: import('playwright').Locator) => Promise<void>} fn */
export async function inSettings(page, fn) {
  await page.click('#settingsbtn');
  await fn(page.locator('#settings'));
  await page.click('#closesettings');
}
/** @param {import('playwright').Page} page @param {string} game */
export async function pickGame(page, game) { await inSettings(page, async () => { await page.selectOption('#game', game); }); await page.waitForTimeout(120); }

/** @param {import('playwright').Page} page @param {string} sel */
export async function centre(page, sel) { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width/2, y: b.y + b.height/2 }; }

/** Plain click: point the cue at (x, y). @param {import('playwright').Page} page */
/** Aim by a short drag that ends on (x, y): a click alone leaves the aim alone. */
export async function aimAt(page, x, y) { await page.mouse.move(x - 8, y - 8); await page.mouse.down(); await page.mouse.move(x, y, { steps: 2 }); await page.mouse.up(); }

/** Ctrl-drag from (x, y) by (dx, dy) and release. @param {import('playwright').Page} page */
export async function stroke(page, x, y, dx, dy) {
  await page.keyboard.down('Control');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 6 }); await page.mouse.up();
  await page.keyboard.up('Control');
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
