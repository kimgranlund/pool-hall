// Play-outs (src/app/ai/playahead.js): repeatable from a seed, the same on a worker, honest about skill, and re-aimed when the balls move.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { stateFor } from '../src/app/ai/situation.js';
import { ERRORS, playTrial, quickShot, reaim } from '../src/app/ai/playahead.js';
import { count } from '../src/app/ai/rates.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @import { SkillKey } from '../src/contracts.d.ts' */
/** @import { TrialJob } from '../src/app/ai/playahead.js' */

const pool = nodePool(2);
after(() => pool.close());
const table = (/** @type {[number, number, number][]} */ balls, inHand = false) => stateFor({ checked: true, size: '9ft', balls: balls.map(([id, x, y]) => ({ id, x, y })) }, { game: 'nine', group: null, inHand, fouls: [0, 0], skill: 'strong', opponent: null });
const LONG = table([[0, 0.9, 0.5], [9, 1.9, 0.9]]);
const jobs = (/** @type {SkillKey} */ k, /** @type {number} */ n, /** @type {Partial<TrialJob>} */ more = {}) => { const stroke = quickShot(LONG, k); return Array.from({ length: n }, (_, i) => /** @type {TrialJob} */ ({ stroke, skills: [k, k], seed: i + 1, visits: 1, ...more })); };

test('play-outs: a seed gives the same row again, here and on a worker, and another seed another', async () => {
  const js = jobs('club', 6, { visits: 3 }), here = js.map(j => playTrial(LONG, j));
  assert.deepEqual(js.map(j => playTrial(LONG, j)), here);
  assert.deepEqual(await pool.trialBatch(LONG, js), here);
  assert.ok(new Set(here.map(t => JSON.stringify(t.shots))).size > 1, 'every seed played the same');
});

test('play-outs: a better player makes a long pot more often', () => {
  const made = /** @type {SkillKey[]} */ (['beginner', 'club', 'strong', 'pro']).map(k => count(jobs(k, 60).map(j => playTrial(LONG, j)), 'kept').hits);
  assert.deepEqual(made, [...made].sort((a, b) => a - b), made.join());
  assert.ok(made[3] - made[0] > 15, made.join());
  assert.ok(ERRORS.pro[0] < ERRORS.beginner[0]);
});

test('play-outs: a visit ends when the turn passes, and only then', () => {
  for (const t of jobs('club', 12, { visits: 3 }).map(j => playTrial(LONG, j))) {
    t.shots.forEach((s, i) => { const next = t.shots[i + 1]; if (next) assert.equal(next.seat === s.seat, s.kept); });
    assert.ok(t.shots.filter((s, i) => i && s.seat !== t.shots[i - 1].seat).length <= 2);
  }
});

test('play-outs: with the 9 alone and ball in hand, a pot is always found, by a rail too', () => {
  for (const [x, y] of [[1.57, 0.10], [0.68, 0.27], [2.0, 0.9]]) {   // the first two lie where the likeliest line does not go in
    const s = table([[9, x, y]], true), t = quickShot(s, 'pro');
    assert.notEqual(t.pocket, null, `${x}, ${y}`);
    assert.equal(playTrial(s, { stroke: t, skills: ['pro', 'pro'], seed: 1, visits: 1, exact: true }).winner, 0);
  }
});

test('play-outs: a pot is aimed again when its ball has moved, and is gone when a ball blocks it', () => {
  const t = quickShot(LONG, 'pro'), moved = table([[0, 0.9, 0.5], [9, 1.9, 0.91]]), exact = { stroke: t, skills: /** @type {[SkillKey, SkillKey]} */ (['pro', 'pro']), seed: 1, visits: /** @type {const} */ (1), exact: true };
  const again = reaim(LONG, t, moved); assert.ok(again);
  assert.equal(playTrial(moved, exact).winner, null, 'control: the old aim misses');
  assert.equal(playTrial(moved, { ...exact, stroke: again }).winner, 0);
  assert.equal(reaim(LONG, t, table([[0, 0.9, 0.5], [9, 1.9, 0.9], [3, 1.4, 0.7]])), null);
});
