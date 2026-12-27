// Aim preview: the traced paths come from the same physics as the shot, so a full preview ends
// where the shot really ends; a short one stops 0.8 s after the first contact.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { previewPaths, createPreview, SHORT_AFTER } from '../src/app/preview.js';
import { handlePreview } from '../src/app/preview-worker.js';
import { createController } from '../src/app/controller.js';
import { inThreadSim } from '../src/app/sim-port.js';
import { must, playOut } from './builders.js';


test('preview: the full path ends within 0.1 mm of where the shot really stops, cue ball and object ball', () => {
  const c = createController({ game: 'nine', seed: 8, sim: inThreadSim() });
  c.setAim(0.002); c.beginPull(); c.setPull(0.4); c.endPull(); playOut(c);   // break
  const m = c.model(), cue = m.balls[0], lo = m.balls.filter(b => b.on && b.id).sort((a, b) => a.id - b.id)[0];
  const phi = Math.atan2(lo.y - cue.y, lo.x - cue.x) + 0.01, input = { phi, theta: 0, a: 0.2, b: -0.3, V: 2.4 };
  const p = previewPaths(m.params, m.table, m.balls, input, 'full');
  c.setAim(phi); c.setTip(0.2, -0.3); c.setPull(0.3);
  // set the pull that gives V = 2.4 exactly
  let lo2 = 0, hi = 0.45; for (let k = 0; k < 60; k++) { const mid = (lo2 + hi)/2; c.setPull(mid); if (c.power().V < 2.4) lo2 = mid; else hi = mid; }
  c.setPull(hi); const V = c.power().V; assert.ok(Math.abs(V - 2.4) < 1e-9);
  const p2 = previewPaths(m.params, m.table, m.balls, { ...input, V }, 'full');
  c.fire(); playOut(c);
  const after = c.model().balls, endCue = after[0], endObj = after.find(b => b.id === p2.objId);
  assert.equal(p2.objId, m.aim.hit ?? p2.objId);
  assert.ok(endCue.on || (endObj && endObj.on), 'something to compare');
  // the preview runs the event solver and play the stepper: they agree to a fraction of a millimetre
  const gap = (/** @type {[number, number] | undefined} */ q, /** @type {{ x: number, y: number }} */ e) => q ? Math.hypot(q[0] - e.x, q[1] - e.y) : Infinity;
  if (endCue.on) assert.ok(gap(p2.cue.at(-1), endCue) < 1e-4, `cue ball off by ${gap(p2.cue.at(-1), endCue)} m`);
  if (endObj && endObj.on) assert.ok(gap(p2.obj?.at(-1), endObj) < 1e-4, `object ball off by ${gap(p2.obj?.at(-1), endObj)} m`);
  assert.ok(p.cue.length > 10);
});

test('preview: short stops 0.8 s of play after the first contact', () => {
  const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation);
  const balls = [PP.makeBall(0, 0.6, 0.6), PP.makeBall(1, 1.4, 0.65)];
  const p = previewPaths(P, table, balls, { phi: Math.atan2(0.05, 0.8), theta: 0, a: 0, b: 0, V: 4 }, 'short');
  assert.equal(p.objId, 1);
  const obj = must(p.obj);
  // 10 ms per point after contact, plus the contact and end points
  assert.ok(Math.abs(obj.length - SHORT_AFTER/0.01) <= 3, `${obj.length} object-ball points`);
  const full = previewPaths(P, table, balls, { phi: Math.atan2(0.05, 0.8), theta: 0, a: 0, b: 0, V: 4 }, 'full');
  assert.ok(must(full.obj).length > obj.length);
});

test('preview: follows the stroke, and is empty while a shot runs or when off', () => {
  /** @type {import('../src/app/preview.js').PreviewWorkerLike} */
  const sync = { onmessage: null, onerror: null, postMessage(m) { sync.onmessage?.(new MessageEvent('message', { data: handlePreview(structuredClone(m)) })); }, terminate() {} };
  const pv = createPreview({ spawn: () => sync }), c = createController({ game: 'nine', seed: 9, sim: inThreadSim() });
  pv.update(c); const a = pv.paths();
  assert.ok(a && a.cue.length > 1, 'paths at rest');
  c.setAim(0.4); pv.update(c); const b = pv.paths();
  assert.notDeepEqual(a.cue.at(-1), must(b).cue.at(-1), 'new aim, new path');
  c.setPull(0.3); c.fire(); pv.update(c); assert.equal(pv.paths(), null, 'none while the shot runs');
  playOut(c); pv.setLength('off'); pv.update(c); assert.equal(pv.paths(), null, 'off');
});
