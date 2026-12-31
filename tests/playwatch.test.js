// Watching a plan stroke by stroke (src/app/playwatch.js): what is shown is the plan's own line, from the table each stroke is meant for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stateFor } from '../src/app/ai/situation.js';
import { playTrial, quickShot } from '../src/app/ai/playahead.js';
import { createPlayWatch } from '../src/app/playwatch.js';
import { LAYOUTS, asked } from './compare-layouts.js';

/** @typedef {import('../src/app/ai/evaluate.js').AiState} AiState */
const l = LAYOUTS.find(x => x.name === 'two solids and the 8'); assert.ok(l); const { layout, situation } = asked(l), s = stateFor(layout, situation);
/** The table before each stroke of an exact play-out, and the plan it makes. */
/** @type {AiState[]} */ const tables = [];
/** @type {AiState[]} */ const afters = [];
/** @type {import('../src/contracts').PlannedShot[]} */ const line = [];
playTrial(s, { stroke: quickShot(s, 'strong'), skills: ['strong', 'strong'], seed: 1, visits: 2, exact: true }, (before, stroke, after) => { tables.push(before); afters.push(after); line.push({ seat: before.match.turn, stroke, from: [0, 0], to: null }); });
const plan = /** @type {import('../src/contracts').PlayPlan} */ (/** @type {unknown} */ ({ strategy: 'run-out', line }));
/** @param {ReturnType<typeof createPlayWatch>} w */
const now = w => { const m = w.model(); assert.ok(m); return m; };
/** @param {ReturnType<typeof createPlayWatch>} w */
const finish = w => { let heard = 0; for (let i = 0; i < 6000 && now(w).phase !== 'done'; i++) heard += w.frame(1/60)?.events.length ?? 0; assert.equal(now(w).phase, 'done'); return heard; };
const spots = (/** @type {readonly import('../src/contracts').BallState[]} */ balls) => balls.map(b => b.on ? [b.id, b.x, b.y] : [b.id, 'off']);

test('watching: every stroke of the line starts and ends where the plan has it, and is heard', () => {
  assert.ok(line.length > 1); const w = createPlayWatch(); assert.equal(w.model(), null); assert.equal(w.frame(1), null);
  for (const [i, { stroke }] of line.entries()) {
    w.play(s, plan, i); const m = now(w); assert.deepEqual([m.step, m.of, m.reply, m.phase], [i, line.length, line[i].seat === 1, 'aim']); assert.equal(m.stroke, stroke);
    assert.deepEqual(spots(m.balls), spots(tables[i].balls), `stroke ${i + 1} starts`);
    assert.equal(m.shot.first != null, true); assert.ok(finish(w) > 2);
    // the rules may put a ball back after the stroke, so a ball off the bed is compared by its fall alone
    for (const b of now(w).balls) { const to = afters[i].balls.find(o => o.id === b.id); assert.ok(to); if (b.on && to.on) assert.ok(Math.hypot(b.x - to.x, b.y - to.y) < 1e-6, `stroke ${i + 1}, ball ${b.id}`); }
    if (stroke.pocket != null) assert.equal(now(w).balls.find(b => b.id === stroke.ball)?.on, false, `stroke ${i + 1} pots its ball`);
  }
});

test('watching: the aim is held first, a stroke can be watched again or left half way, and steps stay inside the plan', () => {
  const w = createPlayWatch(); w.play(s, plan, 0); assert.equal(w.frame(0.3), null); assert.equal(now(w).phase, 'aim');
  for (let i = 0; i < 60; i++) w.frame(1/60);
  assert.equal(now(w).phase, 'run'); assert.notDeepEqual(spots(now(w).balls), spots(s.balls));
  w.play(s, plan, 1); assert.deepEqual(spots(now(w).balls), spots(tables[1].balls), 'the next one starts where this one would have ended');
  w.play(s, plan, 0); assert.deepEqual(spots(now(w).balls), spots(s.balls)); assert.deepEqual(spots(s.balls), spots(stateFor(layout, situation).balls), 'the table it was given is as it was');
  w.play(s, plan, -1); assert.equal(now(w).step, 0); w.play(s, plan, 99); assert.equal(now(w).step, line.length - 1);
  w.stop(); assert.equal(w.model(), null);
});
