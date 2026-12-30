// Playing a suggested shot on the photo's table (src/app/phototable.js): the stroke struck is the plan's own, it can be
// set up again, and the match behind keeps everything, half-played shots included.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createController } from '../src/app/controller.js';
import { createPhotoTable } from '../src/app/phototable.js';
import { stateFor } from '../src/app/ai/situation.js';
import { planOf } from '../src/app/ai/compare.js';
import { quickShot } from '../src/app/ai/playahead.js';
import { LAYOUTS, asked } from './compare-layouts.js';

/** @typedef {import('../src/app/controller.js').Controller} Controller */

/** The first shot a plan would play on a fixed layout. @param {string} name */
function planned(name) {
  const l = LAYOUTS.find(x => x.name === name); assert.ok(l, name);
  const { layout, situation: q } = asked(l), s = stateFor(layout, q), stroke = quickShot(s, q.skill);
  const L = { all: { b: { stroke, visits: /** @type {const} */ (3), shifted: false, trials: [] } }, rate: (/** @type {string} */ batch, /** @type {any} */ event) => ({ batch, event, hits: 0, of: 0 }) };
  return { s, plan: planOf(s, q, L, 'next-shots', 'b', 'b') };
}
const rest = (/** @type {Controller} */ c) => { for (let i = 0; i < 4000 && c.model().mode === 'run'; i++) c.tick(1/60); assert.equal(c.model().mode, 'aim'); };
/** Everything a player could miss from the match. @param {Controller} c */
const kept = c => { const m = c.model(); return JSON.stringify([c.snapshot(), m.mode, m.stroke, m.picks, m.balls, m.canUndo, m.canRedo, m.trays, m.loadouts, m.lastStrike, m.pushArmed]); };
/** A match with a shot played, one undone and the next one being lined up. */
function match() {
  const c = createController({ game: 'nine', seed: 7 });
  c.setPower(1); c.fire(); rest(c); c.setPower(0.4); c.fire(); rest(c); c.undo();
  c.setAim(1.234); c.setTip(0.2, -0.1); c.setPower(0.3);
  return c;
}

test('photo table: every suggested first shot plays out as the plan says, and can be set up again', () => {
  for (const l of LAYOUTS) {
    const { s, plan } = planned(l.name), t = createPhotoTable(match()), c = t.controller;
    t.play(s, plan); assert.deepEqual(t.state(), { strategy: 'next-shots', set: true }, l.name);
    const laid = kept(c);
    assert.ok(c.fire(), l.name); assert.equal(t.state()?.set, false); rest(c);
    const on = c.model().balls.filter(b => b.on), scratch = !plan.rest.some(b => b.id === 0);   // a cue ball potted is put back for the next player
    assert.deepEqual(on.map(b => b.id).filter(id => id || !scratch).sort(), plan.rest.map(b => b.id).sort(), l.name);
    for (const b of plan.rest) { const at = on.find(o => o.id === b.id); assert.ok(at && Math.hypot(at.x - b.x, at.y - b.y) < 1e-3, `${l.name}: the ${b.id} stops where the plan says`); }
    t.reset(); assert.equal(kept(c), laid, `${l.name}: set up again`);
    c.fire(); c.tick(0.2); t.reset(); assert.equal(kept(c), laid, `${l.name}: set up again with the balls rolling`);
  }
});

test('photo table: a changed aim is no longer the suggestion', () => {
  const { s, plan } = planned('last ball'), t = createPhotoTable(match());
  t.play(s, plan); t.controller.nudgeAim(0.001); assert.equal(t.state()?.set, false);
  t.reset(); assert.equal(t.state()?.set, true);
});

test('photo table: the match is as it was after shots, undo, equipment and leaving', () => {
  const { s, plan } = planned('last ball'), m = match(), before = kept(m), t = createPhotoTable(m), c = t.controller;
  t.play(s, plan); c.fire(); rest(c); c.undo(); c.redo(); c.restart(); c.nudgeAim(0.3); c.setPower(0.8); c.fire(); c.tick(0.1);
  assert.notEqual(kept(c), before, 'control: the table played on did change');
  assert.equal(kept(m), before); t.leave();
  assert.equal(kept(c), before, 'the match is back'); assert.equal(t.state(), null);
  assert.ok(c.redo() && c.undo() && c.undo(), 'its undo and redo steps too');
});

test('photo table: a match shot left rolling goes on to the same end', () => {
  const { s, plan } = planned('last ball'), a = match(), b = match();
  a.fire(); b.fire(); a.tick(0.3); b.tick(0.3);
  const t = createPhotoTable(a); t.play(s, plan); t.controller.fire(); rest(t.controller); t.leave();
  assert.equal(a.model().mode, 'run'); rest(t.controller); rest(b); assert.equal(kept(a), kept(b));
});

test('photo table: a new game and the equipment are the match’s', () => {
  const { s, plan } = planned('last ball'), m = match(), t = createPhotoTable(m), c = t.controller;
  t.play(s, plan); c.setCloth('worn'); assert.equal(m.model().params.cloth, 'worn'); assert.equal(c.model().params.cloth, 't860', 'the plan was worked out on this one');
  c.newGame('eight'); assert.equal(t.state(), null); assert.equal(m.model().match.game, 'eight');
});
