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
