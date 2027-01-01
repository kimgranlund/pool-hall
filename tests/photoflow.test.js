// The phone's photo page as a sequence: which scene the player is on, the balls one in doubt may be, the answers kept from
// last time, and an action asked for before the plays are worked out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWERS_KEY, createPhotoFlow, likelyBalls } from '../src/app/photoflow.js';
import { createLayoutCheck } from '../src/app/photolayout.js';
import { createPlays } from '../src/app/plays.js';

/** @param {number} id @param {number} x @param {number} [sure] */
const ball = (id, x, sure = 1) => ({ id, x, y: 0.6, sure });
/** @param {number[]} ids @param {number[]} [unsure] */
const read = (ids, unsure = []) => createLayoutCheck({ size: '9ft', balls: ids.map((id, i) => ball(id, 0.4 + 0.3*i, unsure.includes(i) ? 0.4 : 1)) });

/** A flow whose comparison ends when `answer` is called: with plays, or stopped. @param {Record<string, string>} [saved] */
function session(saved = {}) {
  /** @type {((ok: boolean) => void)[]} */ const waiting = [];
  /** @type {string[]} */ const did = [];
  /** Which part of `plays` the stand-in answers for. */ let phase = 'asking', watching = false;
  const real = createPlays({ runner: { evalBatch: async () => [], trialBatch: async () => [] }, size: () => 1 });
  const plays = /** @type {typeof real} */ ({
    ...real, model: () => { const m = real.model(); return m && /** @type {any} */ ({ ...m, phase, watch: watching ? { step: 0, of: 1 } : null }); },
    ask: () => { phase = 'asking'; watching = false; real.ask(); }, film: () => { watching = true; did.push('watch'); },
    compare: () => { phase = 'working'; did.push('compare'); return new Promise(ok => { waiting.push(ok); }); },
  });
  let state = 'choose';
  const reading = /** @type {import('../src/app/photoreading.js').PhotoReading} */ (/** @type {unknown} */ ({ model: () => ({ state, text: '', chosen: false, retry: false, since: 0, seen: [] }), begin: () => { state = 'choose'; }, end: () => { state = 'choose'; } }));
  const flow = createPhotoFlow({ reading, plays, storage: { getItem: k => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } }, changed: () => {}, tryIt: () => { did.push('try'); } });
  return { flow, did, saved, scene: () => flow.model().scene, late: async () => { waiting.shift()?.(false); await null; await null; }, reads: (/** @type {string} */ s) => { state = s; }, answer: async (/** @type {boolean} */ ok) => { phase = ok ? 'ready' : 'asking'; waiting.shift()?.(ok); await null; await null; } };
}

test('photo flow: choose, read, answer the reading, then the balls', () => {
  const s = session(); s.flow.begin(); assert.equal(s.scene(), 'pick');
  s.reads('busy'); assert.equal(s.scene(), 'read'); s.reads('more'); assert.equal(s.scene(), 'ask');
  s.flow.open(read([0, 3, 9], [2])); assert.equal(s.scene(), 'check'); assert.equal(s.flow.model().check?.selected, 2, 'the ball in doubt is picked at once');
  s.flow.name(9); assert.equal(s.scene(), 'game'); assert.deepEqual(s.flow.model().named, [9]);
});

test('photo flow: naming a ball moves on to the next one in doubt and moves none', () => {
  const s = session(); s.flow.open(read([0, 3, 9, 5], [2, 3]));
  const at = () => s.flow.model().check?.balls.map(b => [b.x, b.y]), before = at();
  s.flow.name(1); assert.equal(s.flow.model().check?.selected, 3); s.flow.name(5);
  assert.deepEqual(s.flow.model().check?.balls.map(b => b.id), [0, 3, 1, 5]); assert.deepEqual(at(), before); assert.equal(s.scene(), 'game');
  s.flow.fix('undo'); assert.equal(s.scene(), 'check', 'one step back');
});

test('photo flow: the balls to choose from start with the one read and leave out those surely on the table', () => {
  const of = (/** @type {number[]} */ ids, /** @type {number[]} */ unsure, i = 0) => likelyBalls(read(ids, unsure).model().balls, i);
  assert.deepEqual(of([9, 0], [0]), [9, 1, 13]); assert.deepEqual(of([9, 0, 1], [0]), [9, 13, 5]);
  assert.equal(of([9, 0, 1], [0, 2]).includes(1), true, 'a doubted 1 may be this ball');
  assert.deepEqual(of([0, 3], [0]), [0]); assert.equal(of([8, 0], [0]).includes(0), false);
  for (let id = 1; id < 16; id++) { const l = of([id, 0], [0]); assert.equal(l[0], id); assert.equal(new Set(l).size, l.length); assert.ok(l.every(n => n > 0 && n < 16)); }
  const twin = read([5, 5, 0]).model().balls; assert.equal(twin[0].doubt, 'same');
});

test('photo flow: the group is that of last time, the balls tell the game, a tap changes an answer, and bad ones saved are passed over', () => {
  const s = session({ [ANSWERS_KEY]: JSON.stringify({ game: 'eight', group: 'stripes', skill: 'club' }) });
  s.flow.open(read([0, 3, 8, 9])); let a = s.flow.model().plays?.answers;
  assert.deepEqual([a?.game, a?.group, a?.skill, a?.inHand], ['nine', 'stripes', 'strong', false], 'no ball over the 9, so 9-ball; and the level is the app’s');
  assert.deepEqual(s.flow.model().fields, ['size', 'game', 'skill', 'hand', 'mine', 'theirs']);
  s.flow.change('game'); assert.deepEqual(s.flow.model().fields, ['size', 'game', 'group', 'skill', 'hand']);
  s.flow.change('size'); assert.equal(s.flow.model().check?.size, '8ft'); assert.equal(s.flow.model().plays?.layout.size, '8ft', 'the plays take the new size'); assert.equal(s.flow.model().plays?.answers.game, 'eight', 'the same balls are the same game');
  s.flow.change('group'); s.flow.change('skill'); s.flow.change('hand'); a = s.flow.model().plays?.answers;
  assert.deepEqual([a?.game, a?.group, a?.skill, a?.inHand], ['eight', 'open', 'pro', true]);
  const next = session(s.saved); next.flow.open(read([0, 3, 8, 9])); a = next.flow.model().plays?.answers;
  assert.deepEqual([a?.game, a?.group, a?.inHand], ['nine', 'open', false], 'another table, and the cue ball where it lies');
  const broken = session({ [ANSWERS_KEY]: '{' }); broken.flow.open(read([0, 8, 12])); assert.equal(broken.flow.model().plays?.answers.group, 'open');
});

test('photo flow: an action asked for early opens by itself, and one called off does not', async () => {
  for (const [a, then] of /** @type {const} */ ([['watch', 'watch'], ['try', 'plan'], ['plans', 'plan']])) {
    const s = session(); s.flow.open(read([0, 9])); s.flow.act(a); assert.equal(s.scene(), 'work'); assert.equal(s.flow.model().next, a);
    await s.answer(true); assert.equal(s.scene(), then); assert.equal(s.flow.model().sheet, a === 'plans' ? 'plans' : null);
    assert.deepEqual(s.did, ['compare', ...(a === 'plans' ? [] : [a])]);
  }
  const s = session(); s.flow.open(read([0, 9])); s.flow.act('watch'); s.flow.ask(); assert.equal(s.scene(), 'game'); assert.deepEqual(s.did, ['compare']);
  // the stopped comparison ends after the next has begun, and does not take its action away
  // and a second wish replaces the first without comparing again
  s.flow.act('watch'); s.flow.act('try'); await s.late(); assert.equal(s.flow.model().next, 'try');
  await s.answer(true); assert.deepEqual(s.did, ['compare', 'compare', 'try']);
});
