// Reading a photo with Claude, with a stand-in that answers: what is asked, and what is made of good, odd and broken answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PhotoError, readPhoto } from '../src/app/photoread.js';

/** @typedef {import('../src/app/photoread.js').Rect} Rect */
/** A 4000 x 3000 photo of which Claude is sent at most 1000 px. */
function camera() {
  /** @type {Rect[]} */ const pieces = [];
  /** @type {{ x: number, y: number, half: number }[][]} */ const cells = [];
  return { pieces, cells, photo: { w: 4000, h: 3000,
    piece: async (/** @type {Rect} */ r) => { pieces.push(r); const k = Math.max(r.w, r.h)/1000; return { blob: `piece ${pieces.length}`, w: r.w/k, h: r.h/k, x: r.x, y: r.y, k }; },
    cells: async (/** @type {{ x: number, y: number, half: number }[]} */ at) => { cells.push(at); return 'cells'; } } };
}
/** Answers in turn. @param {unknown[]} answers */
function claude(...answers) {
  /** @type {{ prompt: string, pictures: string[] }[]} */ const asked = [];
  return { asked, ask: async (/** @type {string} */ prompt, /** @type {string[]} */ pictures) => { asked.push({ prompt, pictures }); const a = answers.shift(); return typeof a === 'string' ? a : 'Here it is:\n```json\n' + JSON.stringify(a) + '\n```'; } };
}
const WIDE = [{ kind: 'corner', x: 50, y: 50 }, { kind: 'corner', x: 950, y: 50 }, { kind: 'corner', x: 950, y: 700 }, { kind: 'side', x: 50, y: 700 }];
const first = (/** @type {any[]} */ balls, pockets = WIDE) => ({ table: true, pockets, sights: [{ x: 500, y: 40 }], nose: [], balls });
const fails = (/** @type {string} */ code) => (/** @type {unknown} */ e) => e instanceof PhotoError && e.code === code;

test('photoread: places come from the first look, in the photo\'s own pixels, and names from the second', async () => {
  const c = camera(), a = claude(first([{ id: 3, x: 400, y: 300, d: 20, sure: 0.9 }, { id: 0, x: 600, y: 400, d: 22, sure: 0.99 }]), { balls: [{ cell: 1, id: 11, sure: 0.95 }, { cell: 2, id: 0, sure: 1 }], missed: [] });
  /** @type {string[]} */ const steps = [], m = await readPhoto(c.photo, a.ask, s => steps.push(s));
  assert.deepEqual(steps, ['places', 'names']); assert.deepEqual([m.w, m.h], [4000, 3000]);
  assert.deepEqual(m.balls, [{ id: 11, x: 1600, y: 1200, d: 80, sure: 0.95 }, { id: 0, x: 2400, y: 1600, d: 88, sure: 1 }]);
  assert.deepEqual(m.pockets.map(p => p.kind), ['corner', 'corner', 'corner', 'side']); assert.deepEqual(m.sights, [{ x: 2000, y: 160 }]);
  assert.match(a.asked[0].prompt, /1000 pixels wide and 750 pixels high/); assert.deepEqual(a.asked[1].pictures, ['piece 2', 'cells']);
  assert.deepEqual(c.cells[0].map(q => [q.x, q.y]), [[1600, 1200], [2400, 1600]]);
});

test('photoread: a ball without a clear answer is kept and flagged, never dropped or guessed', async () => {
  const balls = [1, 2, 3, 4].map(id => ({ id, x: 100*id + 100, y: 300, d: 20, sure: 0.99 }));
  const a = claude(first(balls), { balls: [{ cell: 1, id: 1, sure: 0.99 }, { cell: 2, id: null }, { cell: 3, id: 77, sure: 1 }], missed: [{ id: 8, x: 700, y: 500, d: 20, sure: 1 }, { id: 1, x: 201, y: 301, d: 20, sure: 1 }] });
  const m = await readPhoto(camera().photo, a.ask);
  assert.deepEqual(m.balls.map(b => [b.id, b.sure]), [[1, 0.99], [2, 0], [3, 0], [4, 0], [8, 0]], 'the missed ball that stands on another is not added twice');
});

test('photoread: a table far off is looked at again by itself', async () => {
  const far = WIDE.map(p => ({ ...p, x: 400 + p.x/5, y: 300 + p.y/5 })), c = camera();
  const a = claude(first([{ id: 5, x: 500, y: 350, d: 4, sure: 0.4 }], far), first([{ id: 5, x: 500, y: 300, d: 20, sure: 0.9 }]), { balls: [{ cell: 1, id: 5, sure: 0.9 }] });
  /** @type {string[]} */ const steps = [], m = await readPhoto(c.photo, a.ask, s => steps.push(s)), [, near] = c.pieces;
  assert.deepEqual(steps, ['places', 'closer', 'names']); assert.ok(near.w*near.h < 0.35*4000*3000);
  assert.ok(Math.abs(m.balls[0].x - (near.x + 500*Math.max(near.w, near.h)/1000)) < 1e-6);
});

test('photoread: no table, no balls and an answer that is no JSON each say so, and a failed call passes through', async () => {
  const read = (/** @type {unknown[]} */ ...answers) => readPhoto(camera().photo, claude(...answers).ask);
  await assert.rejects(read({ table: false }), fails('table')); await assert.rejects(read(first([], [])), fails('table'));
  await assert.rejects(read(first([])), fails('balls')); await assert.rejects(read('I cannot help with that.'), fails('answer'));
  await assert.rejects(read(first([{ id: 1, x: 'left', y: 3 }])), fails('balls'));
  await assert.rejects(readPhoto(camera().photo, async () => { throw Object.assign(new Error('no'), { code: 'rate_limited' }); }), { code: 'rate_limited' });
});
