// Shared test helpers. One seeded random source per file keeps every run identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';

export const P = PP.DEFAULT_PARAMS;

/**
 * A named check, as in the old standalone scripts: the condition must hold, and `info` is printed
 * with the result so the numbers stay visible in the test log. The condition is evaluated now,
 * where it is written, so later steps of a scripted match cannot change what it saw.
 * @param {string} name @param {() => [boolean, string?]} fn
 */
export function check(name, fn) {
  /** @type {[boolean, string?] | Error} */ let r;
  try { r = fn(); } catch (e) { r = /** @type {Error} */ (e); }
  test(name, t => { if (r instanceof Error) throw r; const [ok, info = ''] = r; if (info) t.diagnostic(info); assert.ok(ok, info); });
}

/** Run until everything stops, or maxT seconds. @param {import('../src/contracts').World} w */
export function run(w, maxT = 30) { let n = 0; while (PP.anyMoving(w) && n < maxT/PP.H) { PP.step(w); n++; } return n*PP.H; }
/** One cue ball on the table. @param {number} x @param {number} y */
export function solo(x, y) { return PP.createWorld({ balls: [PP.makeBall(0, x, y)] }); }
/** @param {import('../src/contracts').World} w @param {string} type */
export const hasEvent = (w, type) => w.events.some(e => e.type === type);

/**
 * The golden fixture's guard (.claude/rules/physics.md): a re-record whose output differs from the recorded one, in
 * any entry the fixture already had, moves where shared shots stop, so it needs a new shot-code VERSION. A new
 * scenario adds entries and changes none, so it is allowed. A fixture without the field counts as recorded under
 * the current VERSION. Returns why the re-record is refused, or null.
 * @param {Record<string, unknown>} before @param {Record<string, unknown>} after @param {number} version
 */
export function recordRefusal(before, after, version) {
  const changed = Object.keys(before).filter(k => k !== 'shotCodeVersion' && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  if (!changed.length || (before.shotCodeVersion ?? version) !== version) return null;
  return `the recorded output changed (${changed.slice(0, 3).join(', ')}${changed.length > 3 ? ', ...' : ''}) but shot-code VERSION is still ${version}: `
    + 'bump VERSION in src/app/shotcode.js and say why in its format comment. Re-recording again on a branch that already bumped it: '
    + 'restore the fixture first (git checkout origin/main -- tests/fixtures/physics-golden.json).';
}
