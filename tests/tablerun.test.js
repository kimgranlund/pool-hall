// The coach's look at a real table (src/app/tablerun.js) and its words (runwords.js): what a picture leaves open is settled and said, and only size and group are asked.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { bedOf } from '../src/app/photolayout.js';
import { nearRail, pocketSeen, runWords, seenFrom } from '../src/app/runwords.js';
import { SIZE_KEY, createTableRun, settled } from '../src/app/tablerun.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @typedef {import('../src/app/photoreading.js').PhotoReading} PhotoReading */
/** @typedef {import('../src/app/ai/runout.js').RunShot} RunShot */
/** @typedef {import('../src/contracts').PhotoLayout} PhotoLayout */
const pool = nodePool(2);
after(() => pool.close());
const { params: P, table } = bedOf('9ft');
const ball = (/** @type {number} */ id, /** @type {number} */ x, /** @type {number} */ y, sure = 1) => ({ id, x, y, sure });

/** A table run whose reader gives `layout`, once its size is known when it has to be asked. @param {PhotoLayout} layout @param {{ guessed?: boolean, fail?: string, saved?: Record<string, string> }} [how] */
function session(layout, { guessed = false, fail, saved = {} } = {}) {
  let state = 'choose';
  /** @type {string[]} */ const did = [];
  /** @type {(() => void)[]} */ const late = [];
  const run = createTableRun({ runner: pool, size: () => 2, level: () => 'strong', storage: { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } },
    reading: ({ done, changed }) => {
      const go = (/** @type {string} */ s) => { state = s; changed(); }, read = (/** @type {PhotoLayout['size']} */ size) => done(/** @type {any} */ ({ layout: { ...layout, size }, pose: [0, 0, 0, 0, 0, 0, 0], marks: { w: 100, h: 100 }, fit: { sized: guessed ? 'said' : 'measured' } }), false);
      return /** @type {PhotoReading} */ (/** @type {unknown} */ ({ model: () => ({ state, text: fail ?? state }), begin() {}, end() {}, cancel() { did.push('cancel'); },
        choose() { go('busy'); late.push(() => { if (fail) go('failed'); else if (guessed) go('size'); else read(layout.size); }); }, size(/** @type {PhotoLayout['size']} */ s) { did.push(s); go('busy'); read(s); } }));
    } });
  return { run, did, saved, arrive: () => late.shift()?.() };
}
const NINE = { size: /** @type {const} */ ('9ft'), balls: [ball(0, 0.7, 0.6), ball(7, 0.9, 1, 0.5), ball(8, 1.9, 0.3), ball(9, 2.1, 0.9)] };

test('table run: a picture becomes 9-ball and its whole run, and a ball put right or a pocket wanted is planned again', async () => {
  const { run, arrive } = session(NINE), ends = run.read(new Blob()); assert.deepEqual([run.model().state, run.facts()], ['reading', null]);
  arrive(); assert.equal(await ends, true);
  const m = run.model(), r = m.run; assert.ok(r);
  assert.deepEqual([m.state, r.game, r.group, r.inHand, r.plan.done, r.words.map(w => w.ball), r.ending], ['done', 'nine', null, false, true, [7, 8, 9], '']);
  assert.deepEqual(r.notes, ['Least sure of the 7.']); assert.equal(r.words.filter(w => w.tough).length, 1);
  assert.match(run.facts() ?? '', /^Game: 9-ball\. On the table: 7, 8 and 9\. The cue ball is where it lies\. Table: 9 ft\.\n.*\nThe run.*:\n1\. 7 in the (near|far) (left|right)? ?(corner|side), /);
  assert.equal(await run.again({ rename: [[7, 3]] }), true); const to = run.model().run?.plan.shots[0].stroke.pocket ?? 0;
  assert.equal(await run.again({ gone: [8], wish: { pockets: { 3: to } } }), true); const now = run.model().run;
  assert.deepEqual([now?.words.map(w => w.ball), now?.plan.shots[0].stroke.pocket], [[3, 9], to], 'what was put right before stays');
});

test('table run: the size is asked while the picture is read, kept for the next one, and can be changed afterwards', async () => {
  const two = { size: /** @type {const} */ ('9ft'), balls: [ball(0, 0.5, 0.5), ball(9, 1.2, 0.3)] }, s = session(two, { guessed: true }), ends = s.run.read(new Blob());
  assert.deepEqual(s.run.model().asks.map(a => a.do), ['size:7ft', 'size:8ft', 'size:9ft']);
  void s.run.answer('size:7ft'); assert.deepEqual([s.run.model().asks, s.saved[SIZE_KEY], s.did], [[], '7ft', ['cancel']]);
  s.arrive(); assert.equal(await ends, true); assert.deepEqual([s.run.model().run?.layout.size, s.run.model().run?.notes], ['7ft', ['Taken for a 7 ft table.']]);
  const next = session(two, { guessed: true, saved: s.saved }), again = next.run.read(new Blob()); assert.deepEqual(next.run.model().asks, []); next.arrive(); assert.equal(await again, true);
  assert.equal(await next.run.answer('size:8ft'), true); assert.equal(next.run.model().run?.layout.size, '8ft');
});

test('table run: 8-ball asks whose balls are whose; no last ball, a failed reading and a stop give no plan and say why', async () => {
  const eight = session({ size: '9ft', balls: [ball(0, 0.7, 0.6), ball(3, 1.9, 0.3), ball(8, 2.1, 0.9), ball(12, 0.9, 1)] }), ends = eight.run.read(new Blob());
  eight.arrive(); await null; await null; assert.deepEqual([eight.run.model().state, eight.run.model().asks.map(a => a.do)], ['asking', ['group:solids', 'group:stripes', 'group:open']]);
  void eight.run.answer('group:solids'); assert.equal(await ends, true); assert.deepEqual(eight.run.model().run?.words.map(w => w.ball), [3, 8]);
  const none = session({ size: '9ft', balls: [ball(0, 0.7, 0.6), ball(3, 1.9, 0.3)] }), nothing = none.run.read(new Blob()); none.arrive(); assert.equal(await nothing, false); assert.match(none.run.model().text, /no rack to run/);
  const bad = session(NINE, { fail: 'no table' }), failed = bad.run.read(new Blob()); bad.arrive(); assert.equal(await failed, false); assert.equal(bad.run.model().text, 'no table');
  const given = session(NINE), up = given.run.read(new Blob()); given.run.stop(); assert.equal(await up, false); assert.equal(given.run.facts(), null);
});

test('table run: of two balls read as one number the less sure becomes the ball it may be', () => {
  const { layout, unsure } = settled({ size: '9ft', balls: [ball(0, 0.4, 0.4), ball(2, 1, 0.4, 0.95), ball(2, 1.5, 0.4, 0.85), ball(9, 2, 0.4)] });
  const ids = layout?.balls.map(b => b.id) ?? []; assert.equal(ids[1], 2); assert.equal(new Set(ids).size, 4); assert.deepEqual(unsure, [ids[2]]);
});

test('run words: pockets are named from where the player stands, whichever rail that is', () => {
  const eyes = /** @type {const} */ ({ y0: [1.27, -2], yW: [1.27, 3.3], x0: [-1.5, 0.6], xL: [4, 0.6] });
  for (const [near, [ex, ey]] of Object.entries(eyes)) assert.equal(nearRail(P, at => ({ d: 1/Math.hypot(at.x - ex, at.y - ey) })), near);
  const origin = table.pockets.reduce((a, p) => p.mx + p.my < a.mx + a.my ? p : a), side = table.pockets.filter(p => Math.abs(p.mx - P.L/2) < 0.1).reduce((a, p) => p.my < a.my ? p : a);
  assert.deepEqual(/** @type {const} */ (['y0', 'yW', 'x0', 'xL']).map(n => [pocketSeen(seenFrom(P, n), origin), pocketSeen(seenFrom(P, n), side)]),
    [['near left corner', 'near side'], ['far right corner', 'far side'], ['near right corner', 'right side'], ['far left corner', 'left side']]);
});

test('run words: an A player hears degrees, diamonds and english; a beginner does not', () => {
  const shot = (/** @type {object} */ s) => /** @type {RunShot} */ (/** @type {unknown} */ ({ kind: 'direct', cut: 0.5, side: 'left', rails: 1, bumps: [], rolls: P.L/4, made: { hits: 30, of: 40 }, stroke: { ball: 1, pocket: 0, a: 0.3, b: -0.5, V: 1.5 }, ...s }));
  const plan = { done: true, stops: null, shots: [shot({}), shot({ cut: 0, rails: 0, rolls: 0, made: { hits: 38, of: 40 }, stroke: { ball: 9, pocket: 0, a: 0, b: 0, V: 1.5 } })] };
  const [one, two] = runWords(plan, P, table.pockets, seenFrom(P, 'y0'), 'strong');
  assert.match(one.pot, /29° cut to the left/); assert.match(one.how, /low with outside english$/); assert.equal(one.cue, 'cue ball rolls 2 diamonds off one rail, straight in on the 9'); assert.ok(one.tough && !two.tough);
  assert.match(two.pot, /straight in$/); assert.match(two.how, /centre ball$/); assert.match(runWords({ ...plan, shots: [shot({ bumps: [6] })] }, P, table.pockets, seenFrom(P, 'y0'), 'strong')[0].cue, /off one rail and the 6$/); assert.equal(two.cue, 'cue ball stops where it hits');
  const words = JSON.stringify(runWords(plan, P, table.pockets, seenFrom(P, 'y0'), 'beginner')); assert.doesNotMatch(words, /°|english/);
});
