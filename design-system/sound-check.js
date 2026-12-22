import assert from 'node:assert/strict';
import { RECIPES, pulseLength } from '../src/audio/voices.js';

export async function soundCheck(page) {
  const section = page.locator('#sound');
  const snapshots = () => section.locator('#sound-contacts button').evaluateAll(buttons =>
    Object.fromEntries(buttons.map(b => [b.dataset.listen, b.querySelector('span').textContent])));
  const before = await snapshots();
  assert.deepEqual(Object.keys(before).sort(), Object.keys(RECIPES).sort());
  const storage = await page.evaluate(() => ({...localStorage}));
  const pot = section.locator('#sound-pot');
  await pot.click();
  await section.locator('#sound-status').getByText('Cue strike → Ball contact → Pocket').waitFor({timeout: 6000});
  await pot.click();
  assert.equal(await pot.innerText(), 'Play straight pot');
  await section.locator('#sound-speed').press('End');
  const after = await snapshots();
  assert.equal(before.off, after.off);
  for (const [key, recipe] of Object.entries(RECIPES)) {
    if (key === 'off') continue;
    assert.notEqual(before[key], after[key]);
    assert.ok(after[key].startsWith((pulseLength(recipe, 6) * 1000).toFixed(2) + ' ms'));
  }
  await section.locator('#sound-volume').press('Home');
  await section.locator('#sound-pan').selectOption('1');
  const status = section.locator('#sound-status');
  await section.locator('[data-listen=ball]').click();
  await status.getByText('Ball contact · 6.0 m/s · Right · Muted').waitFor();
  await section.locator('#sound-volume').press('ArrowRight');
  await section.locator('[data-listen=occupied]').press('Enter');
  await status.getByText('Occupied pocket · 6.0 m/s · Right').waitFor();
  await section.locator('[data-listen=slide]').click();
  await status.getByText('Sliding · 6.0 m/s · 1 second').waitFor();
  const room = section.locator('#sound-room');
  await room.click();
  await status.getByText('Pool hall ambience · 15 seconds').waitFor();
  await room.click();
  await status.getByText('Pool hall ambience stopped.').waitFor();
  await room.click();
  await section.locator('[data-listen=ball]').click();
  assert.equal(await room.innerText(), 'Play room · 15 s');
  assert.equal(await section.locator('a[href*="youtube.com"]').count(), 4);
  assert.deepEqual(await page.evaluate(() => ({...localStorage})), storage);
}
