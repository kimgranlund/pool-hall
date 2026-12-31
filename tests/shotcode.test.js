// Share codes for shots: a recorded shot turns into a short text code and back, exactly, and the
// code plays the same shot again; a damaged code is caught.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { runShot } from '../src/physics/shot.js';
import { readFileSync } from 'node:fs';
import { decodeShot, encodeShot, replayShot, PREFIX, VERSION } from '../src/app/shotcode.js';
import { recordRefusal } from './helpers.js';
import { must } from './builders.js';
import { createReplay } from '../src/app/replay.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';

/** @import { ShotChunk, ShotEnd } from '../src/contracts' */
/** @import { ShotTape } from '../src/app/replay.js' */

const P = PP.withCue(PP.withCloth(PP.DEFAULT_PARAMS, 't760'), 'ld'), table = PP.buildTable(P, PP.POCKETS.tv);
/** A 9-ball break, struck and run to rest, as the worker SimPort records it. @returns {ShotTape} */
function breakTape() {
  const balls = newGame('nine', { params: P, rng: seeded(7) }, table).balls;
  const w = PP.createWorld({ params: P, table, balls: balls.map(PP.cloneBall) });
  const cue = /** @type {any} */ (w.balls.find(b => b.id === 0));
  PP.strike(P, cue, { phi: 0.004, theta: 0, a: 0.1, b: -0.2, V: 9 });
  const struck = w.balls.map(PP.cloneBall), /** @type {ShotChunk[]} */ chunks = [], /** @type {ShotEnd[]} */ ends = [];
  runShot(w, c => { chunks.push(c); if (c.end) ends.push(c.end); });
  return { params: P, table, balls: struck, chunks, end: must(ends.at(-1)), pockets: 'tv' };
}

test('shot link: a break round-trips exactly, in about half a kilobyte of plain letters and digits', () => {
  const t = breakTape(), code = encodeShot(t, 'tv'), d = decodeShot(code);
  assert.ok(code.startsWith(PREFIX) && /^shot-[a-z2-7]+$/.test(code), 'only a-z and 2-7 after the prefix');
  assert.ok(code.length < 800, `${code.length} characters`);
  assert.deepEqual([d.cloth, d.cue, d.pockets], ['t760', 'ld', 'tv']);
  for (const b of t.balls) {
    const e = /** @type {any} */ (d.balls.find(x => x.id === b.id));
    for (const k of /** @type {const} */ (['x', 'y', 'vx', 'vy', 'wx', 'wy', 'wz', 'on'])) assert.equal(e[k], b[k], `ball ${b.id} ${k}`);
  }
});

test('shot link: opening a code plays the same shot again, ball for ball', () => {
  const t = breakTape(), r = replayShot(decodeShot(encodeShot(t, 'tv')));
  assert.ok(r.same && r.worst < 1e-6, `worst ${r.worst}`);
  assert.equal(r.tape.end.steps, t.end.steps);
  assert.deepEqual(r.tape.end.balls.map(b => [b.id, b.on, b.x, b.y]), t.end.balls.map(b => [b.id, b.on, b.x, b.y]));
});

test('shot link: a code changed in transit is not taken for the recorded shot, and junk is refused', () => {
  const code = encodeShot(breakTape(), 'tv');
  // flip a letter in the cue ball's spin: the rerun differs from the recorded rest positions
  const d = decodeShot(code), cue = /** @type {any} */ (d.balls.find(b => b.id === 0));
  cue.wz += 1;
  assert.equal(replayShot(d).same, false);
  assert.throws(() => decodeShot('shot-abc1'), /bad character/);
  assert.throws(() => decodeShot(code.slice(0, 60)), /cut short/);
  assert.throws(() => decodeShot('hello'), /not a shot link/);
});

test('replay: code() gives the last shot\'s code and open() plays it as the newest shot', () => {
  const r = createReplay(), t = breakTape();
  r.record(t);
  const code = /** @type {string} */ (r.code());
  const res = r.open('#' + code, 0.5);
  assert.ok(res.same);
  assert.equal(r.count(), 2);
  const st = r.state();
  assert.ok(st.active && st.index === 1 && st.rate === 0.5, JSON.stringify(st));
});

/** The same code with its version byte set to v. @param {string} code @param {number} v */
const withVersion = (code, v) => withByte(code, 0, v);
/** The same code with one byte, counted from 0, set to v. @param {string} code @param {number} at @param {number} v */
function withByte(code, at, v) {
  const ABC = 'abcdefghijklmnopqrstuvwxyz234567', s = code.slice(PREFIX.length);
  let bits = '';
  for (const ch of s) bits += ABC.indexOf(ch).toString(2).padStart(5, '0');
  bits = bits.slice(0, 8*at) + v.toString(2).padStart(8, '0') + bits.slice(8*at + 8);
  let out = '';
  for (let i = 0; i < s.length; i++) out += ABC[parseInt(bits.slice(i*5, i*5 + 5), 2)];
  return PREFIX + out;
}

test('shot link: older version codes still open, marked as older physics; a newer version is refused', () => {
  const code = encodeShot(breakTape(), 'tv'), d = decodeShot(code);
  assert.equal(d.version, VERSION);
  assert.equal(replayShot(d).older, false, 'control: a current code is not older');
  const old = decodeShot(withVersion(code, 1));
  assert.equal(old.version, 1);
  assert.equal(replayShot(old).older, true);
  assert.equal(replayShot(decodeShot(withVersion(code, 2))).older, true);
  assert.throws(() => decodeShot(withVersion(code, VERSION + 1)), new RegExp(`version ${VERSION + 1} is not supported`));
  assert.throws(() => decodeShot(withVersion(code, 0)), /version 0 is not supported/);
});

test('shot link: the golden fixture was recorded under the current VERSION', () => {
  const golden = JSON.parse(readFileSync(new URL('./fixtures/physics-golden.json', import.meta.url), 'utf8'));
  assert.equal(golden.shotCodeVersion, VERSION, 'the golden fixture and VERSION in src/app/shotcode.js disagree: re-record the fixture after bumping VERSION (.claude/rules/physics.md)');
});
test('shot link: a golden re-record that changes the output is refused unless VERSION moved (planted faults)', () => {
  const g = { a: 1, b: [2], shotCodeVersion: 3 };
  assert.match(recordRefusal(g, { ...g, a: 2 }, 3) ?? '', /bump VERSION/, 'changed output, same VERSION');
  assert.match(recordRefusal({ a: 1 }, { a: 2 }, 3) ?? '', /bump VERSION/, 'changed output, fixture field deleted');
  assert.match(recordRefusal(g, { b: [2], shotCodeVersion: 3 }, 3) ?? '', /bump VERSION/, 'an entry dropped');
  assert.equal(recordRefusal(g, { ...g, a: 2 }, 4), null, 'changed output, new VERSION');
  assert.equal(recordRefusal(g, { ...g }, 3), null, 'nothing changed');
  assert.equal(recordRefusal(g, { ...g, c: 5 }, 3), null, 'a new scenario only adds an entry');
});

test('shot link: a shot played with a cue rack shaft (index past the first four) names it and replays the same', () => {
  const Pc = PP.withCueBuild(PP.withCloth(PP.DEFAULT_PARAMS, 't860'), { shaft: 'hickory', tip: 'phenolic', oz: 21, jumpKeep: 0.6 }), tb = PP.buildTable(Pc, PP.POCKETS.regulation);
  const balls = newGame('nine', { params: Pc, rng: seeded(9) }, tb).balls;
  const w = PP.createWorld({ params: Pc, table: tb, balls: balls.map(PP.cloneBall) });
  PP.strike(Pc, /** @type {any} */ (w.balls.find(b => b.id === 0)), { phi: 0.003, theta: 0, a: 0.3, b: 0, V: 9 });
  const struck = w.balls.map(PP.cloneBall), /** @type {ShotChunk[]} */ chunks = [], /** @type {ShotEnd[]} */ ends = [];
  runShot(w, c => { chunks.push(c); if (c.end) ends.push(c.end); });
  const d = decodeShot(encodeShot({ params: Pc, table: tb, balls: struck, chunks, end: must(ends.at(-1)) }, 'regulation'));
  assert.equal(d.cue, 'hickory');
  const r = replayShot(d); assert.ok(r.same && !r.older, `worst ${r.worst}`);
});

/** A 9-ball break on a table of this size, recorded. @param {import('../src/contracts').TableSize} size @returns {ShotTape} */
function sizedTape(size) {
  const Ps = PP.withTableSize(P, size), tb = PP.buildTable(Ps, PP.POCKETS.tv), w = PP.createWorld({ params: Ps, table: tb, balls: newGame('nine', { params: Ps, rng: seeded(7) }, tb).balls });
  PP.strike(Ps, must(w.balls.find(b => b.id === 0)), { phi: 0.004, theta: 0, a: 0.1, b: -0.2, V: 9 });
  const struck = w.balls.map(PP.cloneBall), /** @type {ShotChunk[]} */ chunks = [], /** @type {ShotEnd[]} */ ends = [];
  runShot(w, c => { chunks.push(c); if (c.end) ends.push(c.end); });
  return { params: Ps, table: tb, balls: struck, chunks, end: must(ends.at(-1)), pockets: 'tv' };
}
/** The code's fourth byte, the pockets and the table size. @param {string} code */
const bedByte = code => { const bits = [...code.slice(PREFIX.length, PREFIX.length + 7)].map(ch => 'abcdefghijklmnopqrstuvwxyz234567'.indexOf(ch).toString(2).padStart(5, '0')).join(''); return parseInt(bits.slice(24, 32), 2); };

test('shot link: a shot on a smaller table names its size and plays the same again; read as 9 ft it would not', () => {
  for (const size of /** @type {const} */ (['7ft', '8ft'])) {
    const d = decodeShot(encodeShot(sizedTape(size), 'tv')), r = replayShot(d);
    assert.deepEqual([d.size, d.pockets, r.tape.params.L], [size, 'tv', PP.TABLE_SIZES[size].L]);
    assert.ok(r.same && !r.older, `${size}: worst ${r.worst}`);
    assert.equal(replayShot({ ...d, size: '9ft' }).same, false, 'control');
  }
});
test('shot link: a 9 ft code is written as before there were sizes, and a smaller table\'s is one an earlier page refuses', () => {
  const pockets = Object.keys(PP.POCKETS).length;
  assert.equal(bedByte(encodeShot(breakTape(), 'tv')), Object.keys(PP.POCKETS).indexOf('tv'));
  assert.equal(decodeShot(encodeShot(breakTape(), 'tv')).size, '9ft');
  for (const size of /** @type {const} */ (['7ft', '8ft'])) assert.ok(bedByte(encodeShot(sizedTape(size), 'tv')) >= pockets, size);
});
test('shot link: a table size or pocket width this page does not know is refused, never taken for another', () => {
  const code = encodeShot(breakTape(), 'tv'), tv = Object.keys(PP.POCKETS).indexOf('tv');
  assert.equal(decodeShot(withByte(code, 3, tv + 16)).size, '8ft', 'control');
  for (const bad of [tv + 16*Object.keys(PP.TABLE_SIZES).length, tv + 240, Object.keys(PP.POCKETS).length]) assert.throws(() => decodeShot(withByte(code, 3, bad)), /unknown preset index/);
});
