// Play-outs (src/app/ai/playahead.js): repeatable from a seed, the same on a worker, honest about skill, and re-aimed when the balls move.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { stateFor } from '../src/app/ai/situation.js';
import { ERRORS, playTrial, quickShot, reaim } from '../src/app/ai/playahead.js';
import { apart, count } from '../src/app/ai/rates.js';
import { handleAi } from '../src/app/ai-worker.js';
import { nodePool } from '../tools/ai-node-pool.js';

/** @import { PlaySituation, PlayTrial, SkillKey, TrialEvent, TrialShot } from '../src/contracts.d.ts' */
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
  assert.equal(pool.size(), 2, 'the workers played them: a pool that lost its workers would have played them here');
  const bad = handleAi({ id: 1, state: LONG, trials: [{ ...js[0], skills: /** @type {any} */ (['nobody', 'nobody']) }] });
  assert.ok('error' in bad);
  assert.ok(new Set(here.map(t => JSON.stringify(t.shots))).size > 1, 'every seed played the same');
});

test('play-outs: a better player makes a long pot more often', () => {
  const made = /** @type {SkillKey[]} */ (['beginner', 'club', 'strong', 'pro']).map(k => count(jobs(k, 60).map(j => playTrial(LONG, j)), 'kept').hits);
  assert.deepEqual(made, [...made].sort((a, b) => a - b), made.join());
  assert.ok(made[3] - made[0] > 15, made.join());
  assert.ok(ERRORS.pro[0] < ERRORS.beginner[0]);
});

test('play-outs: a visit ends when the turn passes, and only then', () => {
  const s = table([[0, 1.7, 0.45], [7, 2.2, 0.25], [8, 2.1, 1.0], [9, 0.5, 1.0]]), stroke = quickShot(s, 'strong');
  const play = (/** @type {1 | 2 | 3} */ visits) => Array.from({ length: 12 }, (_, i) => playTrial(s, { stroke, skills: ['strong', 'strong'], seed: i + 1, visits }));
  const rows = play(3), stays = rows.flatMap(t => t.shots.slice(1).map((x, i) => [x.seat === t.shots[i].seat, t.shots[i].kept]));
  assert.ok(stays.some(([, kept]) => kept) && stays.some(([, kept]) => !kept), 'both kept and passed turns were played');
  for (const [same, kept] of stays) assert.equal(same, kept);
  for (const t of rows) assert.ok(t.shots.filter((x, i) => i && x.seat !== t.shots[i - 1].seat).length <= 2);
  play(2).forEach((t, i) => {   // the same row, cut after the opponent's first stroke
    const reply = rows[i].shots.findIndex(x => x.seat === 1);
    assert.deepEqual(t.shots, reply < 0 ? t.shots : rows[i].shots.slice(0, reply + 1));
    assert.ok(t.shots.filter(x => x.seat === 1).length <= 1);
  });
});

test('play-outs: in 8-ball each player shoots at their own group', () => {
  const s = stateFor({ checked: true, size: '9ft', balls: [[0, 0.8, 0.5], [2, 0.4, 0.3], [5, 1.27, 0.95], [8, 2.2, 0.35], [9, 0.9, 1.12], [12, 1.6, 0.2]].map(([id, x, y]) => ({ id, x, y })) }, { game: 'eight', group: 'solids', inHand: false, fouls: [0, 0], skill: 'club', opponent: null });
  const stroke = quickShot(s, 'club'), shots = Array.from({ length: 10 }, (_, i) => playTrial(s, { stroke, skills: ['club', 'club'], seed: i, visits: 3 })).flatMap(t => t.shots);
  assert.ok(shots.some(x => x.seat === 1));
  for (const x of shots) assert.ok(x.ball === 8 || (x.ball ?? 0) > 8 === (x.seat === 1), `seat ${x.seat} played the ${x.ball}`);
});

test('play-outs: with the balls moved by the photo error, an easy pot is aimed again and holds, and one past a close ball does not', () => {
  const stroke = quickShot(LONG, 'pro'), rows = jobs('beginner', 20, { stroke, shifted: true }).map(j => playTrial(LONG, j));
  assert.equal(count(rows, 'kept').hits, 20, 'and a beginner makes no stroke error of their own here');
  // the same pot on the 1, with the 9 half a millimetre clear of the cue ball's way: a small move closes it
  const tight = table([[0, 0.9, 0.5], [1, 1.9, 0.9], [9, 1.4 - 0.371*0.0577, 0.7 + 0.928*0.0577]]), pot = { ...stroke, ball: 1 };
  const as = { stroke: pot, skills: /** @type {[SkillKey, SkillKey]} */ (['pro', 'pro']), visits: /** @type {const} */ (1) };
  assert.equal(playTrial(tight, { ...as, seed: 1, exact: true }).shots[0].kept, true, 'where the photo put the balls it goes in');
  const gone = Array.from({ length: 20 }, (_, i) => playTrial(tight, { ...as, seed: i, shifted: true }));
  assert.ok(gone.some(r => !r.shots.length), 'a row with no stroke: the pot is gone');
  assert.ok(count(gone, 'kept').hits < 16, 'and it seldom holds');
});

test('rates: what each event counts, and which rows it asks', () => {
  /** @returns {TrialShot} */ const shot = (/** @type {Partial<TrialShot>} */ x) => ({ seat: 0, ball: 1, pocket: null, kept: false, foul: null, hidden: false, open: false, ...x });
  const row = (/** @type {PlayTrial['winner']} */ winner, /** @type {Partial<TrialShot>[]} */ ...shots) => /** @type {PlayTrial} */ ({ seed: 1, winner, shots: shots.map(shot) });
  const out = row(0, { kept: true }, { kept: true, ball: 9 }), stopped = row(1, { kept: true }, { ball: 9, open: true }, { seat: 1, kept: true, ball: 9 });
  const hook = row(0, { hidden: true }, { seat: 1, foul: 'no-hit', open: true }, { kept: true }), scratched = row(null, { foul: 'scratch', open: true }), lost = row(1, { ball: 8 }), none = row(null), cut = row(null, { kept: true });
  const all = [out, stopped, hook, scratched, lost, none, cut];
  /** @type {[TrialEvent, number, number][]} */ const want = [['win', 2, 7], ['loss', 2, 7], ['out', 1, 7], ['kept', 3, 7], ['two', 1, 7], ['three', 1, 7], ['scratch', 1, 7], ['hidden', 1, 7],
    ['closed', 4, 7], ['replyFoul', 1, 2], ['replyKept', 1, 2], ['ends:9', 1, 4], ['ends:8', 1, 4]];
  for (const [event, hits, of] of want) assert.deepEqual(count(all, event), { hits, of }, event);
  const r = (/** @type {number} */ hits) => ({ batch: 'b', event: /** @type {const} */ ('win'), hits, of: 40 });
  assert.ok(apart(r(10), r(30)) && !apart(r(18), r(22)));
});

test('situation: a layout that does not fit the answers given is refused', () => {
  /** @type {PlaySituation} */ const nine = { game: 'nine', group: null, inHand: false, fouls: [0, 0], skill: 'club', opponent: null };
  const on = (/** @type {number[]} */ ids) => ({ checked: /** @type {const} */ (true), size: /** @type {const} */ ('9ft'), balls: ids.map((id, i) => ({ id, x: 0.4 + 0.2*i, y: 0.5 })) });
  assert.throws(() => stateFor(on([1, 9]), nine), /cue ball/);
  assert.throws(() => stateFor(on([0, 1, 12, 9]), nine), /1 to 9/);
  assert.throws(() => stateFor(on([0, 1, 2]), nine), /rack is over/);
  assert.throws(() => stateFor(on([0, 1, 9]), { ...nine, group: 'solids' }), /no groups/);
  assert.throws(() => stateFor(on([0, 1, 9]), { ...nine, fouls: [0, 3] }), /0, 1 or 2/);
  const s = stateFor(on([1, 9]), { ...nine, inHand: true, fouls: [1, 2] });
  assert.equal(s.match.inHand, 'anywhere'); assert.deepEqual(s.match.players.map(p => p.fouls), [1, 2]);
  assert.deepEqual(stateFor(on([0, 1, 8]), { ...nine, game: 'eight', group: 'stripes' }).match.players.map(p => p.group), ['stripes', 'solids']);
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

test('play-outs: a layout from a smaller table is played on its own bed', () => {
  for (const [size, L] of /** @type {const} */ ([['7ft', 1.9304], ['8ft', 2.2352], ['9ft', 2.54]])) {
    const s = stateFor({ checked: true, size, balls: [{ id: 0, x: 0.5, y: 0.5 }, { id: 9, x: 1.5, y: 0.6 }] }, { game: 'nine', group: null, inHand: false, fouls: [0, 0], skill: 'club', opponent: null });
    assert.equal(s.params.L, L); assert.ok(Math.abs(Math.max(...s.table.pockets.map(p => p.mx)) - L) < 0.05);
  }
});
