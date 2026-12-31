// Ask a pro: the answer is the pro level's own plan for the table, it never touches the player's stroke, and it goes
// away when the table changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { createController } from '../src/app/controller.js';
import { createAdvisor } from '../src/app/ai/advisor.js';
import { evalLocal } from '../src/app/ai/pool.js';
import { playOut } from '../src/app/ai/evaluate.js';
import { adviceText } from '../src/view/hud.js';
import { SURER, pick } from '../src/app/ai/choices.js';

const P = PP.DEFAULT_PARAMS, table = PP.buildTable(P, PP.POCKETS.regulation);
const corner = table.pockets.find(p => p.kind === 'corner' && p.x > P.L/2 && p.y > P.W/2);

/** A 9-ball table mid-rack, Player 1 to shoot. */
function setUp(over = {}, spec = [[0, corner.mx - 1.0, corner.my - 0.5], [1, corner.mx - 0.45, corner.my - 0.25], [5, 0.6, 1.0], [9, 1.2, 0.3]]) {
  const c = createController({ game: 'nine', seed: 1 }), s = c.snapshot();
  c.restore({ ...s, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...s.match, brk: false, inHand: 'none', turn: 0, ...over } });
  return c;
}
const settled = async a => { while (a.state().phase === 'thinking') await new Promise(r => setTimeout(r, 5)); return a.state(); };

test('ask a pro: an easy 1 is a pot, its path ends in the called pocket, and the stroke as set is untouched', async () => {
  const c = setUp(); c.setAim(1); c.setTip(0.1, 0.2); c.setPull(0.1);
  const before = structuredClone(c.model().stroke), a = createAdvisor(c, { evalBatch: evalLocal });
  assert.equal(a.ask(), true); assert.equal(a.state().phase, 'thinking');
  const { advice } = await settled(a);
  assert.ok(advice.kind === 'pot' && advice.ball === 1 && advice.place === null, JSON.stringify({ ...advice, paths: 0 }));
  assert.deepEqual(c.model().stroke, before);
  assert.equal(advice.paths.objId, 1);
  const m = c.model(), { st, balls } = playOut({ params: m.params, table: m.table, balls: m.balls, match: m.match }, m.balls.map(PP.cloneBall), { ...advice, theta: 0 }, { ball: 1, pocket: advice.pocket });
  assert.ok(st.turn === 0 && balls.find(b => b.id === 1).pocket === advice.pocket, st.msg);
  assert.ok(advice.power > 0 && advice.power <= 1 && advice.launch > 0);
});

test('ask a pro: it plans the next three balls, in order, from where the pro\'s stroke really leaves the cue ball', async () => {
  const spec = [[0, corner.mx - 1.0, corner.my - 0.5], [1, corner.mx - 0.45, corner.my - 0.25], [3, 1.5, 0.35], [5, 0.6, 1.0], [7, 0.7, 0.4], [9, 1.2, 0.3]];
  const c = setUp({}, spec), a = createAdvisor(c, { evalBatch: evalLocal });
  a.ask(); const { advice } = await settled(a);
  assert.equal(advice.kind, 'pot'); assert.deepEqual(advice.next.map(n => n.ball), [3, 5, 7]);
  const m = c.model(), { balls } = playOut({ params: m.params, table: m.table, balls: m.balls, match: m.match }, m.balls.map(PP.cloneBall), { ...advice, theta: 0 }, { ball: 1, pocket: advice.pocket });
  const cue = balls.find(b => b.id === 0);
  assert.deepEqual(advice.next[0].from, [cue.x, cue.y]);
  for (const n of advice.next) { const o = balls.find(b => b.id === n.ball), pk = table.pockets[n.pocket], end = n.way.at(-1);
    assert.deepEqual(n.way[0], [o.x, o.y]); assert.ok(Math.hypot(end[0] - pk.mx, end[1] - pk.my) < P.R); }
  // control: a table with one ball has nothing to plan after it
  const d = setUp({}, [spec[0], [9, ...spec[1].slice(1)]]), b = createAdvisor(d, { evalBatch: evalLocal });
  b.ask(); const last = (await settled(b)).advice;
  assert.ok(last.kind === 'pot' && last.next === null);
});

test('ask a pro: asking again hides the answer, and a third time shows the same one without a new search', async () => {
  const c = setUp(); let batches = 0;
  const a = createAdvisor(c, { evalBatch: (s, t) => { batches++; return evalLocal(s, t); } });
  a.ask(); const first = (await settled(a)).advice, n = batches;
  a.ask(); assert.equal(a.state().phase, 'idle'); a.tick();
  a.ask(); assert.equal(a.state().advice, first); assert.equal(batches, n);
});

test('ask a pro: aiming keeps the answer; a stroke, or another table, drops it, even while thinking', async () => {
  const c = setUp(), a = createAdvisor(c, { evalBatch: evalLocal });
  a.ask(); await settled(a);
  c.setAim(2); c.setElevation(40); a.tick(); assert.equal(a.state().phase, 'ready');   // 40 degrees picks up the jump cue
  c.setElevation(0); c.setPull(0.1); c.fire(); a.tick(); assert.equal(a.state().phase, 'idle');
  assert.equal(a.ask(), false, 'balls moving');

  const d = setUp(), b = createAdvisor(d, { evalBatch: evalLocal });
  b.ask(); d.setPockets('tight' in PP.POCKETS ? 'tight' : Object.keys(PP.POCKETS).find(k => k !== 'regulation')); b.tick();
  assert.equal(b.state().phase, 'idle');
  await new Promise(r => setTimeout(r, 3000)); assert.equal(b.state().phase, 'idle', 'a late answer for the old table stays away');
});

test('ask a pro: with ball in hand it says where the cue ball goes, and moving the ball there keeps the answer', async () => {
  const c = setUp({ inHand: 'anywhere' }), a = createAdvisor(c, { evalBatch: evalLocal });
  a.ask(); const { advice } = await settled(a);
  assert.ok(advice.place && advice.paths.cue[0][0] === advice.place[0]);
  const [x, y] = c.cuePos(); assert.ok(c.beginPlace(x, y)); c.dragCue(...advice.place); c.endPlace();
  assert.deepEqual(c.cuePos(), advice.place);
  a.tick(); assert.equal(a.state().phase, 'ready');
});

test('ask a pro: no answer on the computer\'s turn or in a drill, and a failed search says so', async () => {
  const c = setUp({ turn: 1 });
  assert.equal(createAdvisor(c, { evalBatch: evalLocal, person: s => s === 0 }).ask(), false);
  c.newGame('drill', undefined, { drill: 'stop' });
  assert.equal(createAdvisor(c, { evalBatch: evalLocal }).ask(), false);
  const a = createAdvisor(setUp(), { evalBatch: () => Promise.reject(new Error('planted')) });
  const warn = console.warn; console.warn = () => {};
  try { a.ask(); assert.equal((await settled(a)).phase, 'failed'); } finally { console.warn = warn; }
});

test('ask a pro: the words say pot, bank, combination, kick, move or break, the power and the spin', () => {
  const base = { kind: 'pot', shot: 'direct', ball: 3, pocket: 3, power: 0.434, a: 0, b: -0.45, place: null, paths: { objId: 3 }, role: 'best', why: { rate: 0.82, wins: false, hides: null, left: null, instead: null } };
  const say = (over, others = []) => { const advice = { ...base, ...over }; return adviceText({ phase: 'ready', advice, plays: [advice, ...others] }, table); };
  assert.equal(say({}), 'Best play: pot the 3 in the top-right corner pocket. 43% power, draw. It works about 8 times in 10.');
  assert.match(say({ shot: 'bank', a: 0.3, b: 0.15 }), /: bank the 3 in .* follow and right spin\. It works/);
  assert.match(say({ shot: 'combo', paths: { objId: 2 } }), /: pot the 3 off the 2 in /);
  assert.match(say({ kind: 'safety', shot: 'safety', pocket: null, b: 0 }), /: safety off the 3\. .*centre hit\.$/);
  assert.match(say({ kind: 'safety', shot: 'sweep', pocket: null }), /: safety, kick at the 3\./);
  assert.match(say({ kind: 'safety', shot: 'move' }), /: safety, send the 3 toward the top-right corner\./);
  assert.match(say({ kind: 'break', shot: 'break', ball: null, pocket: null, place: [0.6, 0.6] }), /: break\. .* Place the cue ball in the ring\.$/);
  assert.match(say({ next: [{ ball: 4, pocket: 3 }, { ball: 9, pocket: 1 }] }), new RegExp(`Then the 4 ${table.pockets[3].name}, the 9 ${table.pockets[1].name}\\.$`));
  assert.match(say({ next: [] }), /No clear pot after it\.$/);
  // why: from the counted strokes, and only what was measured
  const why = o => ({ why: { ...base.why, ...o } }), safety = { kind: 'safety', shot: 'safety', pocket: null };
  assert.match(say(why({ wins: true, rate: 0.41 })), /It wins the rack about 4 times in 10\.$/);
  assert.match(say(why({ rate: 0.99 })), /almost every time/); assert.match(say(why({ rate: 0.1 })), /about 1 time in 10/); assert.match(say(why({ rate: 0.02 })), /almost never/);
  assert.match(say({}, [{ role: 'easy' }]), /Harder than the easier pot, but it leaves a better table\.$/);
  assert.match(say({ ...safety, ...why({ hides: true, left: 0, instead: 0.2 }) }), /^Best play: safety off the 3\. .*no straight way to hit their ball\. The best pot works only about 2 times in 10\.$/);
  assert.match(say({ ...safety, role: 'safe', ...why({ hides: false, left: 0.4 }) }), /^Safety off the 3\. .*leaves them only a hard pot\.$/);
  assert.match(say({ role: 'pot' }), /^Go for it: pot the 3 .* If it misses, the table is theirs\.$/);
  assert.match(say({ role: 'easy' }), /^Easier pot: pot the 3 /);
  assert.equal(adviceText({ phase: 'idle', advice: null }, table), '');
});

test('ask a pro: it offers its own play first, then a safety and a clearly surer pot, or a pot to go for when it plays safe', () => {
  const plan = (kind, value, kept) => ({ kind, value, kept }), roles = (play, struck) => pick(play, struck).map(c => c.role);
  const pot = plan('pot', 100, 0.6), safe = plan('safety', 20, 0), worse = plan('safety', 5, 0);
  assert.deepEqual(roles(pot, [pot, safe, worse]), ['best', 'safe']); assert.equal(pick(pot, [pot, safe, worse])[1].plan, safe, 'the better safety');
  assert.deepEqual(roles(pot, [pot, safe, plan('pot', 60, 0.6 + SURER + 0.01)]), ['best', 'safe', 'easy']);
  assert.deepEqual(roles(pot, [pot, safe, plan('pot', 60, 0.6 + SURER - 0.01)]), ['best', 'safe'], 'control: not surer enough');
  assert.deepEqual(roles(safe, [safe, plan('pot', 0, 0.2), worse]), ['best', 'pot']);
  assert.deepEqual(roles(plan('break', 0, 0), [safe, pot]), ['best']);
});

test('ask a pro: another play can be shown, is a play of its own with a counted reason, and stays shown when hidden and asked again', async () => {
  const c = setUp(), a = createAdvisor(c, { evalBatch: evalLocal });
  a.show('safe'); assert.equal(a.state().phase, 'idle', 'nothing to show before an answer');
  a.ask(); const { advice, plays } = await settled(a);
  assert.deepEqual([advice.role, plays[0], plays[1].role], ['best', advice, 'safe']);
  assert.ok(advice.why.rate > 0.7 && plays[1].kind === 'safety' && plays[1].why.left != null && plays[1].paths.cue.length > 1);
  a.show('safe'); assert.equal(a.state().advice, plays[1]); assert.equal(a.state().plays, plays);
  a.show('pot'); assert.equal(a.state().advice, plays[1], 'a play not offered changes nothing');
  a.ask(); assert.equal(a.state().phase, 'idle'); a.ask(); assert.equal(a.state().advice, plays[1]);
  // the coach's chat: the same answer, shown again when hidden, and refused once the table has changed
  a.ask(); assert.equal(await a.plays(new AbortController().signal).then(r => r.plays), plays); a.ask(); assert.ok(a.show('best')); assert.equal(a.state().phase, 'ready');
  c.newGame('nine'); assert.equal(a.show('best'), false);
});
