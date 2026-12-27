// The computer player plays safe when that is worth more than the pot: the table is valued zero-sum, the safeties
// reach the final choice, a long, thin pot at full power loses to a safety that hides the cue ball, and a pot it makes
// is never given up for a safety (choose).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { W8, scoreOutcome, turnValue } from '../src/app/ai/evaluate.js';
import { LONG, MARGIN, SURE, choose, finalists, plan } from '../src/app/ai/plan.js';
import { evalLocal } from '../src/app/ai/pool.js';

/** @import { AiState } from '../src/app/ai/evaluate.js' */

const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation);
/** A 9-ball table after the break with these balls, Player 2 to shoot. @param {[number, number, number][]} spec @returns {AiState} */
function nineState(spec) {
  const m = newGame('nine', { params: P, rng: seeded(1) }, table).state;
  return { params: P, table, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...m, brk: false, inHand: 'none', turn: 1 } };
}

test('ai safety: the table is worth to the shooter what it costs the other player, and no shot is worth less than none to face', () => {
  // the cue ball frozen behind a wall from the 1: whoever shoots next has no pot
  const wall = [2, 3, 4, 5, 6, 7].map((id, i) => /** @type {[number, number, number]} */ ([id, 1.0, 0.52 + (i - 2.5)*2.05*P.R]));
  const s = nineState([[0, 0.8, 0.52], ...wall, [1, 1.3, 0.52], [9, 2.2, 1.0]]);
  const mine = scoreOutcome(s, s.match, s.balls), theirs = scoreOutcome(s, { ...s.match, turn: 0 }, s.balls);
  assert.equal(mine, turnValue(0)); assert.equal(theirs, -turnValue(0));
  assert.ok(mine < 0 && theirs > 0, `facing a hidden ball ${mine}, leaving one ${theirs}`);
  assert.ok(turnValue(1) > 0 && W8.even > 0 && W8.even < 0.5);
});

test('ai safety: finalists hold at most two strokes of one pot line and a third safeties (control: the plain top seven hold none)', () => {
  const pot = (/** @type {number} */ V, /** @type {number} */ pocket) => ({ place: null, phi: 0, theta: 0, a: 0, b: 0, V, picks: { ball: 1, pocket }, refine: { id: 1, dir: /** @type {[number, number]} */ ([1, 0]) }, noise: [], tag: { shot: /** @type {const} */ ('direct') } });
  const safe = (/** @type {number} */ V) => ({ ...pot(V, 0), picks: { ball: 1, pocket: null }, refine: null, tag: { shot: /** @type {const} */ ('safety') } });
  // two pot lines of six strokes each, all better struck exactly than any safety
  const tasks = [...[1, 2, 3, 4, 5, 6].map(V => pot(V, 3)), ...[1, 2, 3, 4, 5, 6].map(V => pot(V, 4)), ...[1, 2, 3, 4].map(safe)];
  const first = tasks.map((t, i) => ({ phi: 0, values: [], mean: t.tag.shot === 'direct' ? 150 - i : 20 - i, kept: 0, after: null }));
  const plain = first.map((r, i) => i).sort((i, j) => first[j].mean - first[i].mean).slice(0, 7);
  assert.equal(plain.filter(i => tasks[i].tag.shot === 'safety').length, 0, 'control');
  const f = finalists(tasks, first, 7);
  assert.equal(new Set(f).size, 7);
  for (const pk of [3, 4]) assert.equal(f.filter(i => tasks[i].picks.pocket === pk).length, 2, `line to pocket ${pk}`);
  assert.deepEqual(f.filter(i => tasks[i].tag.shot === 'safety'), [12, 13, 14], 'the best safeties fill what the capped lines leave');
  assert.deepEqual(f.slice(0, 2), [0, 1], 'best first');
  // four lines whose capped strokes alone would fill all seven places: only the reservation lets a safety in
  const many = [3, 4, 5, 1].flatMap(pk => [1, 2, 3].map(V => pot(V, pk))), withSafes = [...many, ...[1, 2, 3].map(safe)];
  const r = withSafes.map((t, i) => ({ phi: 0, values: [], mean: t.tag.shot === 'direct' ? 150 - i : 20 - i, kept: 0, after: null }));
  const g = finalists(withSafes, r, 7);
  assert.deepEqual(g.filter(i => withSafes[i].tag.shot === 'safety'), [12, 13], 'two of seven kept for safeties');
  assert.equal(g.filter(i => withSafes[i].tag.shot === 'direct').length, 5);
});

test('ai safety: facing a 73° cut on the 6 at full power, the pro plays safe', async () => {
  // a table from a computer-against-computer rack, where the pro used to fire the cut and keep the table under a third of the time
  const s = nineState([[0, 2.481, 0.767], [6, 2.284, 1.236], [7, 2.348, 0.487], [8, 0.775, 0.607], [9, 1.163, 0.381]]);
  const p = await plan(s, 'pro', evalLocal, seeded(11));
  assert.equal(p.kind, 'safety', `${p.tag.shot} V=${p.V.toFixed(1)} value ${p.value.toFixed(0)}`);
});

test('ai safety: the leaders are judged on fresh strokes, not the few that put them in the lead', async () => {
  // a stub evaluator: one pot X scores best struck exactly and on its eight finalist strokes, then poorly when struck
  // again; the safeties score the other way round. Blending the finalist strokes back in (the old confirm) played X.
  const s = nineState([[0, 2.481, 0.767], [6, 2.284, 1.236], [7, 2.348, 0.487], [8, 0.775, 0.607], [9, 1.163, 0.381]]);
  const key = (/** @type {any} */ t) => `${t.tag.shot} ${t.picks.ball} ${t.picks.pocket} ${t.V} ${t.a} ${t.b}`;
  const stub = (/** @type {number} */ xLater, potsSecond = -80) => {
    let call = 0, x = '';
    return async (/** @type {any} */ _s, /** @type {any[]} */ tasks) => {
      call++; if (call === 1) x = key(tasks.find(t => t.refine));
      return tasks.map(t => {
        const isX = key(t) === x, pot = !!t.refine || t.tag.shot === 'direct';
        const [mean, kept] = call === 1 ? (isX ? [200, 1] : pot ? [0, 1] : [-20, 0])
          : call === 2 ? (isX ? [160, 0.6] : pot ? [potsSecond, 0.2] : [-40, 0])
          : (isX ? [xLater, 0.4] : pot ? [-60, 0.2] : [-10, 0]);
        const n = Math.max(1, t.noise.length);
        return { phi: t.phi, values: Array(n).fill(mean), mean, kept, after: null };
      });
    };
  };
  const p = await plan(s, 'pro', stub(-50), seeded(1));
  assert.equal(p.kind, 'safety', `${p.tag.shot} V=${p.V.toFixed(1)}`);
  assert.equal((await plan(s, 'pro', stub(160), seeded(1))).kind, 'pot', 'control: a pot that holds up struck again is played');
  // the three leaders all pots (the others at -30, above every safety): the best safety is struck again with them
  assert.equal((await plan(s, 'pro', stub(-50, -30), seeded(1))).kind, 'safety');
});

test('ai safety: a pot and a safety too close to call are struck again before the pot is played', async () => {
  // a stub: on the re-strike the pot X swings between keeping the table and giving it away, 20 above the best safety
  // on average, well inside its noise; struck DUEL times more, it comes out `xDuel`
  const s = nineState([[0, 2.481, 0.767], [6, 2.284, 1.236], [7, 2.348, 0.487], [8, 0.775, 0.607], [9, 1.163, 0.381]]);
  const key = (/** @type {any} */ t) => `${t.tag.shot} ${t.picks.ball} ${t.picks.pocket} ${t.V} ${t.a} ${t.b}`;
  const stub = (/** @type {number} */ xDuel) => {
    let call = 0, x = '';
    return async (/** @type {any} */ _s, /** @type {any[]} */ tasks) => {
      call++; if (call === 1) x = key(tasks.find(t => t.refine));
      return tasks.map(t => {
        const isX = key(t) === x, pot = !!t.refine || t.tag.shot === 'direct', n = Math.max(1, t.noise.length);
        const [mean, kept, swing] = call === 1 ? (isX ? [200, 1, 0] : pot ? [0, 1, 0] : [-20, 0, 0])
          : call === 2 ? (isX ? [100, 0.6, 0] : pot ? [-80, 0.2, 0] : [-40, 0, 0])
          : call === 3 ? (isX ? [10, 0.5, 90] : pot ? [-60, 0.2, 0] : [-10, 0, 5])
          : (isX ? [xDuel, 0.5, 90] : [-10, 0, 5]);
        const values = Array.from({ length: n }, (_, i) => mean + (i % 2 ? -swing : swing));
        return { phi: t.phi, values, mean, kept, after: null };
      });
    };
  };
  assert.equal((await plan(s, 'pro', stub(-40), seeded(1))).kind, 'safety');
  assert.equal((await plan(s, 'pro', stub(30), seeded(1))).kind, 'pot', 'control: a pot that holds up struck again is played');
});

test('ai safety: a pot it keeps the table with is played over a safety, a long pot needs a clear edge', () => {
  const plan0 = (/** @type {string} */ kind, /** @type {number} */ value, /** @type {number} */ kept) => ({ place: null, phi: 0, theta: 0, a: 0, b: 0, V: 1, picks: { ball: 1, pocket: null }, value, kept, kind, tag: { shot: /** @type {const} */ ('direct') } });
  // a safety valued level with or just above a sure pot (the pot leaves no easy next shot): the pot
  assert.equal(choose([plan0('safety', -18, 0), plan0('pot', -20, 1)]).kind, 'pot');
  assert.equal(choose([plan0('safety', 40, 0), plan0('pot', -20, 0.6)]).kind, 'safety', 'control: an ordinary pot still loses to a better safety');
  // a long pot a little better than the best safety: the safety; far better (a 9 for the rack): the pot
  assert.equal(choose([plan0('pot', 10, 0.25), plan0('safety', 0, 0)]).kind, 'safety');
  assert.equal(choose([plan0('pot', 300, 0.3), plan0('safety', 0, 0)]).kind, 'pot');
  assert.equal(choose([plan0('pot', 10, 0.5), plan0('safety', 0, 0)]).kind, 'pot', 'control: a fair chance wins on value');
  // edges: kept exactly SURE is sure, exactly LONG is not long, a long pot exactly MARGIN better still loses
  assert.equal(choose([plan0('safety', 30, 0), plan0('pot', -20, SURE)]).kind, 'pot');
  assert.equal(choose([plan0('pot', 1, LONG), plan0('safety', 0, 0)]).kind, 'pot');
  assert.equal(choose([plan0('pot', MARGIN, 0.2), plan0('safety', 0, 0)]).kind, 'safety');
  // a long pot on top, a safety, and a sure pot below both: the sure pot
  const sure = plan0('pot', -10, 0.9);
  assert.equal(choose([plan0('pot', 10, 0.2), plan0('safety', 0, 0), sure]), sure);
});

test('ai safety: a pot of the 6 that keeps the table but leaves no easy next shot is played, not a safety', async () => {
  // a table from a computer-against-computer rack where the search valued this pot level with a safety and played safe
  const s = nineState([[0, 0.791, 0.228], [6, 0.402, 0.662], [7, 1.882, 0.029], [8, 1.791, 0.029], [9, 1.989, 0.465]]);
  const p = await plan(s, 'pro', evalLocal, seeded(57));
  assert.equal(p.kind, 'pot', `${p.tag.shot} value ${p.value.toFixed(0)} kept ${p.kept.toFixed(2)}`);
});
