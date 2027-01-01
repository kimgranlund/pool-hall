// The player's own level (src/app/level.js): kept on the device, and the plays are struck with its error.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEVEL_KEY, createLevel } from '../src/app/level.js';
import { createPlays } from '../src/app/plays.js';

/** @param {Record<string, string>} saved */
const store = saved => ({ getItem: (/** @type {string} */ k) => saved[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { saved[k] = v; } });

test('level: an A player until they say otherwise, then kept; a bad one saved or storage that fails is passed over', () => {
  /** @type {Record<string, string>} */ const saved = {};
  /** @type {string[]} */ const told = [];
  const l = createLevel({ storage: store(saved), changed: x => { told.push(x); } });
  assert.equal(l.get(), 'strong'); l.set('pro'); l.set('pro'); l.set(/** @type {any} */ ('wizard'));
  assert.deepEqual([l.get(), saved[LEVEL_KEY], told], ['pro', 'pro', ['pro']]);
  assert.equal(createLevel({ storage: store(saved) }).get(), 'pro'); assert.equal(createLevel({ storage: store({ [LEVEL_KEY]: 'x' }) }).get(), 'strong');
  const shut = createLevel({ storage: { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } } }); shut.set('club'); assert.equal(shut.get(), 'club');
});

test('level: the plays screen changes the one level, and a change made elsewhere sends the plays back to their questions', () => {
  const level = createLevel({ changed: () => plays.answer({}) }), plays = createPlays({ level, runner: { evalBatch: async () => [], trialBatch: async () => [] }, size: () => 1 });
  plays.open({ checked: true, size: '9ft', balls: [{ id: 0, x: 0.5, y: 0.5 }, { id: 9, x: 1.5, y: 0.5 }] });
  plays.answer({ skill: 'club' }); assert.equal(level.get(), 'club');
  void plays.compare(); assert.equal(plays.model()?.phase, 'working');
  level.set('pro'); assert.deepEqual([plays.model()?.phase, plays.model()?.answers.skill], ['asking', 'pro']);
});
