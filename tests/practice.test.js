// Guided practice of a suggested shot (src/app/practice.js, phototable.js): what is set and what is the player's at each step,
// when a shot is good, and what it says was off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createController } from '../src/app/controller.js';
import { createPhotoTable } from '../src/app/phototable.js';
import { NEAR } from '../src/app/practice.js';
import { coachText } from '../src/view/practice.js';
import { stateFor } from '../src/app/ai/situation.js';
import { planOf } from '../src/app/ai/compare.js';
import { quickShot } from '../src/app/ai/playahead.js';
import { LAYOUTS, asked } from './compare-layouts.js';

/** A plan on a fixed layout, its first stroke changed as asked. @param {string} name @param {Partial<import('../src/contracts').PlayStroke>} [change] */
function planned(name, change = {}) {
  const l = LAYOUTS.find(x => x.name === name); assert.ok(l, name);
  const { layout, situation: q } = asked(l), s = stateFor(layout, q), stroke = { ...quickShot(s, q.skill), ...change };
  const L = { all: { b: { stroke, visits: /** @type {const} */ (3), shifted: false, trials: [] } }, rate: (/** @type {string} */ batch, /** @type {any} */ event) => ({ batch, event, hits: 0, of: 0 }) };
  return { s, plan: planOf(s, q, L, 'next-shots', 'b', 'b') };
}
/** @param {string} name @param {Partial<import('../src/contracts').PlayStroke>} [change] */
function practise(name, change) {
  const { s, plan } = planned(name, change), t = createPhotoTable(createController({ game: 'nine', seed: 7 })), c = t.controller; t.play(s, plan, true);
  const now = () => { const p = c.model().practice; assert.ok(p); return p; };
  /** Shoot at this share of the plan's power and wait for the balls. */
  const shoot = (share = 1) => { c.setPower(now().want.fraction*share); assert.ok(c.fire()); for (let i = 0; i < 4000 && c.model().mode === 'run'; i++) c.tick(1/60); const r = now().result; assert.ok(r); return r; };
  return { s, plan, t, c, now, shoot };
}

test('practice: struck as the plan has it, every fixed layout’s shot is good at every step', () => {
  for (const l of LAYOUTS) {
    const { plan: { stroke: k }, t, c, now, shoot } = practise(l.name), seen = [];
    for (;;) {
      const p = now(); seen.push(p.step); assert.equal(c.pull(), 0, 'no power is loaded');
      if (p.free.tip) c.setTip(k.a, k.b); if (p.free.aim) c.setAim(k.phi);
      const r = shoot(); assert.ok(r.passed, `${l.name}, ${p.step}: ${JSON.stringify(r)}`); assert.deepEqual(r.off, []);
      if (!p.next) break; t.next(); assert.equal(now().step, p.next); assert.equal(now().result, null);
    }
    assert.deepEqual(seen, Math.hypot(k.a, k.b) < 0.12 ? ['speed', 'aim'] : ['speed', 'english', 'aim'], l.name);
  }
});

test('practice: what is not the player’s yet cannot be changed, and is theirs a step later', () => {
  const { plan: { stroke: k }, t, c, shoot } = practise('three open balls', { a: 0, b: 0.2 }), at = () => { const { phi, a, b } = c.model().stroke; return [phi, a, b]; };
  const pull = () => { c.nudgeAim(0.1); c.setAim(1); c.aimAt(1, 1); c.setTip(0.3, 0); c.nudgeTip(0.1, 0); c.setTipAxis(0.1, 0, true); c.setElevation(20); c.callPocket(1); };
  pull(); assert.deepEqual(at(), [k.phi, k.a, k.b]); assert.equal(c.elevation(), k.theta*180/Math.PI); assert.equal(c.beginAdjust(), false); assert.equal(c.undo(), false); assert.equal(c.nudgeCue(0.1, 0), 'busy');
  t.next(); assert.equal(c.model().practice?.step, 'speed', 'not before a good shot');
  shoot(); assert.equal(c.fire(), false, 'a judged shot is set up again first'); assert.equal(c.beginPull(), false);
  t.next(); assert.deepEqual(at(), [k.phi, 0, 0], 'the tip starts in the centre'); pull(); assert.equal(at()[0], k.phi); assert.notEqual(at()[1], 0);
  c.setTip(k.a, k.b); shoot(); t.next(); assert.notEqual(at()[0], k.phi, 'the aim is no longer the plan’s'); const was = at()[0]; c.nudgeAim(0.1); assert.equal(at()[0], was + 0.1);
});

test('practice: a miss says what was off, and the player’s own aim and english stay for the next try', () => {
  const { plan: { stroke: k }, t, c, now, shoot } = practise('three open balls', { a: 0, b: 0.2 });
  const soft = shoot(0.35); assert.ok(!soft.passed && soft.launch < 0); assert.deepEqual(soft.off, ['speed']); t.reset(); assert.equal(now().result, null);
  shoot(); t.next(); c.setTip(-0.3, -0.3); const spun = shoot(); assert.ok(spun.off.includes('english') && spun.tip > 0.5, JSON.stringify(spun));
  t.reset(); assert.deepEqual([c.model().stroke.a, c.model().stroke.b].map(n => Math.round(n*100)/100), [-0.3, -0.3]);
  c.setTip(k.a, k.b); shoot(); t.next(); c.setTip(k.a, k.b); c.setAim(k.phi + 0.05); const wide = shoot();
  assert.ok(!wide.passed && !wide.potted && Math.abs(wide.aim - 0.05) < 1e-9); assert.deepEqual(wide.off, ['aim']); t.reset(); assert.equal(c.model().stroke.phi, k.phi + 0.05);
});

test('practice: the last ball asks for no place for the cue ball, a safety for two', () => {
  const last = practise('last ball'); assert.equal(last.now().end, null); assert.equal(last.shoot().far, null);
  const safe = practise('8 on the short rail'), { plan, now } = safe; assert.equal(plan.stroke.pocket, null); const { end, left, ball } = now(); assert.ok(end && left);
  for (const [id, at] of /** @type {const} */ ([[0, end], [ball, left]])) { const b = plan.rest.find(b => b.id === id); assert.ok(b && Math.hypot(b.x - at.x, b.y - at.y) < 1e-3, `the ${id}`); }
  const hard = safe.shoot(1.8); assert.ok(!hard.passed && hard.far != null && hard.far > NEAR, JSON.stringify(hard));
});

test('practice: looking at the plan and coming back keeps the step, and a turned phone hands the shot over', () => {
  const { s, plan, t, c, now, shoot } = practise('three open balls', { a: 0, b: 0.2 }); shoot(); t.next(); t.leave(); assert.equal(c.model().practice, undefined);
  t.play(s, plan, true); assert.equal(now().step, 'english');
  t.guide(false); assert.equal(c.model().practice, undefined); assert.equal(t.state()?.set, true); c.nudgeAim(0.1); assert.equal(t.state()?.set, false);
  c.setPower(0.3); c.fire(); t.guide(true); assert.equal(c.model().practice, undefined, 'not with the balls rolling');
  while (c.model().mode === 'run') c.tick(1/60); t.guide(true); assert.equal(now().step, 'english');
});

test('practice: the coach says what went right, what was off and what is set', () => {
  const { t, c, now, shoot } = practise('three open balls', { a: 0, b: 0.2 }), says = (/** @type {'tip' | 'aim' | null} */ held = null) => { const { title, note } = coachText(now(), c.model().stroke, held); return `${title}. ${note}`; };
  assert.equal(says(), 'Find the speed. Aim and english are set'); assert.match(says('aim'), /^Aim is set for now/);
  shoot(0.35); assert.match(says(), /^The \d (is down, cue ball \d+ in away|stayed up(, and that was a foul)?)\. \d\.\d mph too soft$/); t.reset(); shoot(); t.next();
  c.setTip(-0.3, 0); assert.match(says(), /^You have a little left spin\. Move the tip/); c.setTip(0, 0.2); assert.match(says(), /^That’s the english/); c.setTip(0, 0); shoot(); assert.match(says(), /the plan has a little follow/i);
  t.reset(); c.setTip(0, 0.2); shoot(); t.next(); c.setTip(0, 0.2); c.nudgeAim(1); shoot(); assert.match(says(), /aim \d+\.\d\d° too far left/i);
  const p = now(), r = p.result; assert.ok(r); const said = (/** @type {Partial<import('../src/app/practice.js').Result>} */ how, pot = true) => coachText({ ...p, pot, result: { ...r, potted: false, far: null, off: ['speed'], ...how } }, { a: 0, b: 0 }, null).title;
  assert.match(said({ potted: true, pocket: true, scratch: true, foul: false }), /is down, and so is the cue ball/); assert.match(said({ potted: true, pocket: false }), /another pocket/); assert.match(said({ scratch: true, foul: false }), /stayed up, and the cue ball went in/);
  assert.match(said({ foul: true }), /stayed up, and that was a foul$/); assert.equal(said({ foul: true }, false), 'That was a foul'); assert.match(said({ potted: true, foul: false }, false), /not the plan/); assert.match(said({ far: 0.5, farBall: 0, foul: false }, false), /^The cue ball is 20 in away/);
});
