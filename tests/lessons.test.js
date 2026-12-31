// The first-run lessons' hints (src/input/lessons.js): every lesson has rows on every device, every key they name is
// bound in bindings.js to what the row says it does, a touch screen is never shown a key, and the strip lights each
// cap in exactly the lessons whose rows name it. The setup stepper's lengths (src/input/onboarding.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSON_ROWS, capOf, capOfEvent, capsOf, lessonHints } from '../src/input/lessons.js';
import { SHOT_KEYS } from '../src/input/bindings.js';
import { pickGame, stepLength } from '../src/input/onboarding.js';
import { LESSONS } from '../src/rules/index.js';

const PC = { stroke: 'Ctrl' }, MAC = { stroke: 'Cmd' };

test('lessons: the hints cover every lesson on every device, in the rules\' lesson order', () => {
  assert.deepEqual(Object.keys(LESSON_ROWS), [...LESSONS]);
  assert.deepEqual(LESSON_ROWS['lesson-shoot'].touch.map(row => row.gesture), ['Tap the 1.', 'Pull back on the cue.']);
  for (const device of /** @type {const} */ (['desk', 'keys'])) {
    assert.deepEqual(LESSON_ROWS['lesson-draw'][device].slice(-3).map(row => row.keys),
      [['tipDown'], ['powerUp', 'powerDown'], ['shoot']], 'Spin teaches power before shooting');
  }
  for (const d of /** @type {const} */ (['desk', 'keys', 'touch'])) {
    const h = lessonHints(d, PC);
    for (const k of LESSONS) assert.ok(h.rows[k].length > 0, `${k} on ${d} lists a way to do it`);
  }
});

test('lessons: every key a row names is bound to the action it teaches', () => {
  for (const [key, byDevice] of Object.entries(LESSON_ROWS)) for (const rows of Object.values(byDevice)) for (const r of rows) for (const ref of r.keys ?? []) {
    if (ref === 'stroke' || ref === 'shift' || ref.startsWith('hold:')) continue;
    const bound = [...SHOT_KEYS].filter(([, a]) => a === ref).map(([k]) => capOf(k));
    assert.deepEqual(capsOf(ref, PC), bound, `${key}: ${ref}`);
  }
  assert.deepEqual(capsOf('aimLeft', PC), ['←']);
  assert.deepEqual(capsOf('powerUp', PC), ['R', '↑']);
  assert.deepEqual(capsOf('shoot', PC), ['Space', 'Enter']);
  assert.deepEqual(capsOf('hold:angle', PC), ['V']);
  assert.deepEqual(capsOf('hold:call', PC), ['C']);
  assert.deepEqual(capsOf('stroke', MAC), ['Cmd'], 'the stroke key is the platform\'s');
});

test('lessons: a touch screen is never shown a key or a modifier (story 4)', () => {
  const h = lessonHints('touch', PC);
  for (const k of LESSONS) for (const r of h.rows[k]) assert.ok(!r.keys?.length && r.gesture, `${k}: ${JSON.stringify(r)}`);
  assert.ok(h.strip.length > 0 && h.strip.every(s => s.gesture), 'the strip shows gestures');
});

test('lessons: the keyboard alone has a key for every lesson, and no pointer gesture but a held arrow', () => {
  const h = lessonHints('keys', PC);
  for (const k of LESSONS) assert.ok(h.rows[k].some(r => r.keys?.length), k);
  for (const k of LESSONS) for (const r of h.rows[k]) assert.ok(!r.gesture || r.gesture === 'arrows', `${k}: ${r.gesture}`);
});

test('lessons: the strip lights a cap in exactly the lessons that name it, once each', () => {
  for (const d of /** @type {const} */ (['desk', 'keys', 'touch'])) {
    const h = lessonHints(d, PC), caps = h.strip.map(s => s.cap);
    assert.equal(new Set(caps).size, caps.length, `${d}: no cap twice`);
    for (const s of h.strip) for (const k of LESSONS) {
      const named = h.rows[k].some(r => r.keys?.includes(s.cap)) || LESSON_ROWS[k][d].some(r => r.chip === s.cap);
      assert.equal(s.lessons.includes(k), named, `${d}: ${s.cap} in ${k}`);
    }
  }
  assert.deepEqual(lessonHints('desk', PC).strip.filter(s => s.lessons.includes('lesson-aim')).map(s => s.cap), ['←', '→', 'Shift']);
});

test('lessons: a key event presses the cap it prints, the stroke key by the platform', () => {
  assert.equal(capOfEvent('ArrowLeft', 'arrowleft', PC, false), '←');
  assert.equal(capOfEvent('Shift', 'shift', PC, false), 'Shift');
  assert.equal(capOfEvent('Control', 'control', PC, false), 'Ctrl');
  assert.equal(capOfEvent('Meta', 'meta', MAC, true), 'Cmd');
  assert.equal(capOfEvent('Control', 'control', MAC, true), null, 'Ctrl is no stroke key on a Mac');
  assert.equal(capOfEvent(' ', ' ', PC, false), 'Space');
  assert.equal(capOfEvent('z', 'w', PC, false), 'W', 'a letter by its position, as the game reads it');
});

test('setup: the length steps through races, or points for 14.1, and follows a change of game', () => {
  const p = { game: /** @type {const} */ ('nine'), opponent: /** @type {const} */ ('club'), length: 3, size: /** @type {const} */ ('9ft') };
  assert.equal(stepLength(p, 1), 5);
  assert.equal(stepLength({ ...p, length: 0 }, -1), 0, 'open play is the shortest');
  assert.equal(stepLength({ ...p, length: 11 }, 1), 11);
  assert.equal(pickGame(p, 'straight').length, 50);
  assert.equal(stepLength(pickGame(p, 'straight'), 1), 100);
  assert.equal(pickGame({ ...p, game: 'straight', length: 100 }, 'eight').length, 3);
  assert.equal(pickGame({ ...p, length: 7 }, 'ten').length, 7, 'rack game to rack game keeps the race');
});
