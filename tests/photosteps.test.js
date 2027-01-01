// The twelve steps from a photo to the best play (src/app/photosteps.js): their order, and that a score says what was measured.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { certainty } from '../src/app/ai/compare.js';
import { STEPS, createSteps, scores } from '../src/app/photosteps.js';
import { photo, VIEWS } from './photoscene.js';

/** @typedef {import('../src/contracts').PlayComparison} PlayComparison */
/** Two plays by how many racks of 400 each won and lost. @param {[number, number]} a @param {[number, number] | null} b @returns {PlayComparison} */
const compared = (a, b) => /** @type {any} */ ({ recommended: 'run-out', runnerUp: b && 'safety', strategies: [['run-out', a], ['safety', b], ['hook', null]].map(([strategy, r]) =>
  r ? { strategy, on: true, plan: { strategy, win: { hits: r[0], of: 400 }, loss: { hits: r[1], of: 400 } } } : { strategy, on: false }) });
const states = (/** @type {ReturnType<typeof createSteps>} */ s) => s.model().map(x => ({ waiting: '.', now: '*', done: 'x' })[x.state]).join('');

test('photo steps: twelve in order, each with a name and what its score counts; starting one forgets it and all after it', () => {
  let told = 0; const s = createSteps({ changed: () => told++ });
  s.start('open'); assert.equal(STEPS.length, 12); assert.deepEqual(s.model().map(x => x.key), STEPS); assert.ok(s.model().every(x => x.name && x.means)); assert.equal(states(s), '*...........');
  s.done({ open: 1 }); s.start('table', 'balls'); assert.equal(states(s), 'x**.........');
  s.done({ table: 1, balls: 0.9 }); s.start('numbers'); s.done({ numbers: 0.8 }); s.start('sights', 'camera', 'size', 'places'); assert.equal(states(s), 'xxxx****....');
  s.start('table', 'balls'); assert.equal(states(s), 'x**.........'); assert.equal(s.model()[3].score, null); assert.equal(told, 8);
});

test('photo steps: a reading given up puts the last one back, and with no photo only the last four show', () => {
  const s = createSteps(); assert.deepEqual(s.model().map(x => x.key), ['check', 'shots', 'playouts', 'best']);
  s.start('open'); s.done({ open: 0.5, table: 1 }); s.start('check'); const was = s.model(), undo = s.hold();
  s.start('open'); s.done({ open: 1 }); assert.notDeepEqual(s.model(), was); undo(); assert.deepEqual(s.model(), was);
  s.back('open'); assert.equal(s.model().length, 4);
});

test('photo steps: each score follows what its step measured', () => {
  const m = photo(2.54, VIEWS['from a side']), fit = { rough: false, sights: 9, inside: 18, error: 4, ball: 40, ratio: 0.9, sized: /** @type {const} */ ('measured'), hidden: 0 };
  assert.equal(scores.open({ w: 1920, h: 1080 }), 1); assert.equal(scores.open({ w: 540, h: 960 }), 0.5);
  assert.equal(scores.table(m), 1); assert.equal(scores.table({ ...m, pockets: m.pockets.slice(0, 3) }), 0.5); assert.ok(Math.abs(scores.sure(m) - 0.9) < 1e-9);
  assert.deepEqual(scores.solved(fit), { sights: 0.5, camera: 0.9, size: 1 });
  assert.deepEqual(scores.solved({ ...fit, rough: true, ratio: null, sized: 'said' }), { sights: 0.5, camera: 'Rough', size: 'You said' });
  assert.equal(scores.solved({ ...fit, ratio: 1.13, sized: 'guessed' }).size, 'Unsure'); const near = scores.solved({ ...fit, ratio: 1.02 }).size; assert.ok(typeof near === 'number' && near < 0.2, 'a width close to the limit tells little');
  assert.equal(scores.places(/** @type {any} */ ({ balls: [{ doubt: null }, { doubt: 'place' }, { doubt: 'unsure' }, { doubt: 'overlap' }] })), 0.5);
});

test('photo steps: the margin narrows with more play-outs, and the best play is surer the further it is ahead', () => {
  const few = compared([20, 10], null); for (const r of few.strategies) if (r.on) r.plan.win.of = r.plan.loss.of = 40;
  const [a, b] = [scores.playouts(few), scores.playouts(compared([200, 100], null))]; assert.ok(a != null && b != null && a < b);
  assert.ok(Math.abs(b - 0.951) < 0.002, `${b}`);   // 200 of 400: 4.9 points either way
  assert.ok(Math.abs((certainty(compared([200, 100], [200, 100])) ?? 0) - 0.5) < 1e-6);
  // 200-200 against 180-220: the difference is 0.1 and its spread 0.0705, so 1.42 of them, which 92% lie under
  assert.ok(Math.abs((certainty(compared([200, 200], [180, 220])) ?? 0) - 0.922) < 0.003); assert.ok((certainty(compared([300, 50], [100, 250])) ?? 0) > 0.999);
  assert.equal(certainty(compared([200, 100], null)), null); assert.equal(scores.best(compared([200, 100], null)), 'Only one');
});
