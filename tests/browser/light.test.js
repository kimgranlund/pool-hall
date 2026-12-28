// The light pass in a real page. Headless Chromium draws WebGL on the processor, which the game refuses, so each page
// here hides the renderer's name first; the plain shadows used otherwise are covered in smoke.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.js';
import { openTable } from './ui.js';

const hideRenderer = () => {
  const get = WebGLRenderingContext.prototype.getExtension;
  WebGLRenderingContext.prototype.getExtension = function (/** @type {string} */ name) { return name === 'WEBGL_debug_renderer_info' ? null : get.call(this, name); };
};

test('light pass: one canvas over the balls and under the cue, which replaces every plain shadow', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage(); await page.addInitScript(hideRenderer);
    /** @type {string[]} */ const errors = []; page.on('pageerror', e => errors.push(e.message));
    await openTable(page, srv.url + '#play');
    const look = () => page.evaluate(() => {
      const kids = [...document.querySelectorAll('#table > *')], at = (/** @type {string} */ s) => kids.findLastIndex(e => e.matches(s));
      return { canvases: document.querySelectorAll('#table .lightpass').length, plain: document.querySelectorAll('.bshadow,.cueshadow,.table[data-plain]').length,
        order: at('.ball') < at('.lightpass') && at('.lightpass') < at('.cue') };
    });
    assert.deepEqual(await look(), { canvases: 1, plain: 0, order: true });
    await page.setViewportSize({ width: 900, height: 700 });   // a rebuilt table takes the same canvas back
    await page.waitForTimeout(300);
    assert.deepEqual(await look(), { canvases: 1, plain: 0, order: true });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('light pass: shadows fall away from the light, soften with height, and fall on balls, cushions and not in pockets', async () => {
  const srv = await serve(), browser = await chromium.launch();
  try {
    const page = await browser.newPage(); await page.addInitScript(hideRenderer);
    await openTable(page, srv.url + '#play');
    const got = await page.evaluate(async () => {
      const { createLightPass, castAt } = await import(new URL('src/view/light.js', location.href).href);
      const { Mapping, B, keyLight } = await import(new URL('src/view/scene.js', location.href).href);
      const m = window.__pool.model(), P = m.params, light = keyLight(P), pass = createLightPass(), gl = pass.canvas.getContext('webgl');
      pass.fit(new Mapping(P, 600), m.table, light);
      let draws = 0; const draw = gl.drawArrays.bind(gl); gl.drawArrays = (/** @type {[number, number, number]} */ ...a) => { draws++; draw(...a); };
      const px = new Uint8Array(4), scale = pass.canvas.width/(P.L + 2*B);
      /** Share of the light lost at a point. */
      const at = (/** @type {number} */ x, /** @type {number} */ y) => { gl.readPixels(Math.round((x + B)*scale), Math.round((y + B)*scale), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px[3]/255; };
      const ball = (/** @type {number} */ x, /** @type {number} */ y, z = 0) => ({ on: true, x, y, z });
      const show = (/** @type {object[]} */ balls, /** @type {object | null} */ cue = null) => pass.draw({ balls, cue });
      const R = P.R, x = 1.5, y = 0.5, [sx, sy] = castAt(light, [x, y, R]), n = Math.hypot(sx - x, sy - y), ux = (sx - x)/n, uy = (sy - y)/n;
      /** @type {Record<string, number | boolean>} */ const out = {};
      show([ball(x, y)]);
      out.away = at(x + ux*R*1.15, y + uy*R*1.15); out.towards = at(x - ux*R*1.15, y - uy*R*1.15); out.far = at(x + .3, y);
      draws = 0; show([ball(x, y)]); out.still = draws;
      const [hx, hy] = castAt(light, [x, y, R + .15]);
      show([ball(x, y, .15)]); out.high = at(hx, hy); out.highEdge = at(hx + uy*R*1.5, hy - ux*R*1.5);
      show([ball(x, y, .02)]); const [lx, ly] = castAt(light, [x, y, R + .02]); out.lowEdge = at(lx + uy*R*1.5, ly - ux*R*1.5);
      const by = [x + ux*2.02*R, y + uy*2.02*R];
      show([ball(by[0], by[1])]); out.faceAlone = at(by[0] - ux*R*.92, by[1] - uy*R*.92);
      show([ball(x, y), ball(by[0], by[1])]); out.faceShaded = at(by[0] - ux*R*.92, by[1] - uy*R*.92);
      const cue = { tip: [1, .6, R], butt: [-.4, .6, .15] }, half = [.3, .6, R + .5*(.15 - R)], [cx, cy] = castAt(light, half);
      show([], cue); out.cue = at(cx, cy); out.rail = at(...castAt(light, [-.03, .6, R + 1.03/1.4*(.15 - R)], .036));
      show([]); out.noCue = at(cx, cy);
      out.nose = at(.6, P.W - .004); out.bed = at(.6, .5);
      const p = m.table.pockets[0];
      show([ball(p.x - ux*.03, p.y - uy*.03 , .05)]); out.pocket = at(p.x + .03*Math.sign(p.x - P.L/2 || 1), p.y);
      // a lost context comes back with the same picture
      const ext = gl.getExtension('WEBGL_lose_context');
      const heard = (/** @type {string} */ e) => new Promise(r => pass.canvas.addEventListener(e, r, { once: true }));
      let on = heard('webglcontextlost'); ext.loseContext(); await on; show([ball(x, y)]);
      await new Promise(r => setTimeout(r, 50));   // a context can come back only once the event that lost it is over
      on = heard('webglcontextrestored'); ext.restoreContext(); await on; show([ball(x, y)]);
      out.back = at(x + ux*R*1.15, y + uy*R*1.15);
      return out;
    });
    const n = /** @type {Record<string, number>} */ (got), say = JSON.stringify(got);
    assert.ok(n.away > .3 && n.away > 2*n.towards && n.far < .02, `a resting ball's shadow lies away from the light: ${say}`);
    assert.equal(n.still, 0, 'a frame where nothing moved is not drawn');
    assert.ok(n.high > .1 && n.high < .85 && n.highEdge/n.high > n.lowEdge, `a raised ball's shadow is paler and softer: ${say}`);
    assert.ok(n.faceShaded > n.faceAlone + .1, `a ball shades its neighbour: ${say}`);
    assert.ok(n.cue > .15 && n.rail > .15 && n.noCue < .02, `the cue shades the cloth and the rail it crosses: ${say}`);
    assert.ok(n.nose > .2 && n.bed < .02, `the cushion nearest the light shades the cloth: ${say}`);
    assert.equal(n.pocket, 0, `no shadow lies across a hole: ${say}`);
    assert.ok(Math.abs(n.back - n.away) < .01, `a lost context comes back: ${say}`);
  } finally { await browser.close(); await srv.close(); }
});
