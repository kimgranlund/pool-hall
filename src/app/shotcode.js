// A shot as a short text code, for sharing a replay: the table at the strike (every ball's
// position, the cue ball's velocity and spin), the cloth, cue and pockets, and where each ball came
// to rest. Opening a code runs the shot again with the same physics, so a code is about 0.5 KB where
// the recorded samples are 1 to 5 MB. The rest positions say whether this browser reproduced it:
// the physics uses Math.sin, cos, exp and atan2, which engines need not round alike, so a long
// shot can drift in another browser.
//
// Format, version 10 (versions 1 to 9 are the same layout: 1 was recorded before the event solver became the
// player and before the 010 jump and 011 rail changes, 2 before the issue #15 rail changes; they still open, but
// their rest positions came from other physics, so `same` is rarely true. 3 was recorded before the drawn pocket holes
// moved back to the slate lip; that changed no ball's path, so a version 3 code still replays the same. 4 was recorded before balls in the air met others on a tilted line
// (issue #16), so a code whose shot has a ball land on or strike another from the air stops elsewhere. 5 was recorded
// before a closing speed under 1 um/s stopped counting as a rail hit (issue #44), so a ball pressed along a rail by its
// spin can leave it a little differently. 6 was recorded before the event solver looked again
// for a ball touching a jaw (issue #46), so a ball turned into a jaw or a rail's end by its spin can stop elsewhere. 7 was
// recorded before running english kept more of its speed off a rail (issue #48), so any shot where a ball meets a rail with
// running english, struck or picked up from an earlier rail (most shots off two rails or more), stops elsewhere. 8 was
// recorded before two touching balls closing under 1 um/s stopped counting as a contact, and a touching ball driven into
// another by its spin was stopped by it instead of sinking in (issue #58), so a shot where rounding left two balls pressed
// together (about 1 in 30 rack shots), or one ball pushed another, stops elsewhere. 9 was recorded before jumps came down
// (issue #11); a code holds the ball as it left the cue and the slate, so a version 9 code still replays the same), bytes in base32 (a-z, 2-7) after "shot-":
//   u8 version, u8 cloth, u8 cue, u8 pockets + 16 * table size (indexes into CLOTHS, CUES, POCKETS, TABLE_SIZES), u8 n;
//     9 ft is size 0, so a 9 ft shot's code is the same as before there were sizes; a page from before then refuses a
//     code from a smaller table ("unknown preset"), where a wrong table would have played another shot;
//   per ball: u8 id, u8 flags (1 on the table, 2 moving, 4 in the air), then f64 x, y if on,
//     then f64 vx, vy, wx, wy, wz if moving, then f64 z, vz if in the air (a jump or massé off the
//     slate; flag 4 is new, so older codes read unchanged); then per ball, in the same order: u8 on, f32 x, y.

import { CLOTHS, CUES, POCKETS, TABLE_SIZES, buildTable, cloneBall, createWorld, DEFAULT_PARAMS, makeBall, withCloth, withCue, withTableSize } from '../physics/index.js';
import { runShot } from '../physics/shot.js';

/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').ShotChunk} ShotChunk */
/** @typedef {import('../contracts').ShotEnd} ShotEnd */
/** @typedef {import('./replay.js').ShotTape} ShotTape */
/** @typedef {import('../contracts').PocketKey} PocketKey */
/** @typedef {{ version: number, cloth: import('../contracts').ClothKey, cue: import('../contracts').CueKey, pockets: PocketKey, size: import('../contracts').TableSize, balls: BallState[], rest: { id: number, on: boolean, x: number, y: number }[] }} DecodedShot */

export const PREFIX = 'shot-';
/** The physics a code was recorded with; bumped by every physics change (.claude/rules/physics.md). */
export const VERSION = 10;
const ABC = 'abcdefghijklmnopqrstuvwxyz234567';
/** How far a ball may stop from where the shot was recorded and still count as the same shot (m). */
export const SAME_WITHIN = 0.001;

/** @param {Uint8Array} bytes */
function base32(bytes) {
  let out = '', acc = 0, bits = 0;
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { out += ABC[(acc >>> (bits - 5)) & 31]; bits -= 5; } acc &= (1 << bits) - 1; }
  if (bits) out += ABC[(acc << (5 - bits)) & 31];
  return out;
}
/** @param {string} s */
function unbase32(s) {
  const out = [], acc = { v: 0, bits: 0 };
  for (const ch of s) {
    const i = ABC.indexOf(ch); if (i < 0) throw new Error(`bad character ${ch} in shot link`);
    acc.v = ((acc.v << 5) | i) & 0xffff; acc.bits += 5;
    if (acc.bits >= 8) { out.push((acc.v >>> (acc.bits - 8)) & 255); acc.bits -= 8; }
  }
  return new Uint8Array(out);
}

/** Growable little-endian writer. */
function writer() {
  let buf = new DataView(new ArrayBuffer(256)), n = 0;
  const room = (/** @type {number} */ k) => { if (n + k > buf.byteLength) { const b = new DataView(new ArrayBuffer(buf.byteLength*2 + k)); new Uint8Array(b.buffer).set(new Uint8Array(buf.buffer, 0, n)); buf = b; } };
  return {
    u8(/** @type {number} */ v) { room(1); buf.setUint8(n, v); n += 1; },
    f32(/** @type {number} */ v) { room(4); buf.setFloat32(n, v, true); n += 4; },
    f64(/** @type {number} */ v) { room(8); buf.setFloat64(n, v, true); n += 8; },
    bytes: () => new Uint8Array(buf.buffer, 0, n),
  };
}
/** @param {Uint8Array} bytes */
function reader(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); let n = 0;
  const need = (/** @type {number} */ k) => { if (n + k > v.byteLength) throw new Error('shot link is cut short'); };
  return {
    u8() { need(1); return v.getUint8(n++); },
    f32() { need(4); const x = v.getFloat32(n, true); n += 4; return x; },
    f64() { need(8); const x = v.getFloat64(n, true); n += 8; return x; },
  };
}
/** Index of `key` in a preset table, or an error. @param {object} table @param {string} key */
const indexOf = (table, key) => { const i = Object.keys(table).indexOf(key); if (i < 0) throw new Error(`unknown preset ${key}`); return i; };
/** An index that shares its byte with another. @param {number} i */
const half = i => { if (i > 15) throw new Error(`preset index ${i} does not fit half a byte`); return i; };
/** @template T @param {Record<string, unknown>} table @param {number} i @returns {T} */
const keyAt = (table, i) => { const k = Object.keys(table)[i]; if (k == null) throw new Error(`unknown preset index ${i}`); return /** @type {T} */ (/** @type {unknown} */ (k)); };

/**
 * The code for a recorded shot.
 * @param {ShotTape} tape @param {PocketKey} pockets @returns {string}
 */
export function encodeShot(tape, pockets) {
  const w = writer(), P = tape.params;
  w.u8(VERSION); w.u8(indexOf(CLOTHS, P.cloth)); w.u8(indexOf(CUES, P.cue)); w.u8(half(indexOf(POCKETS, pockets)) + 16*half(indexOf(TABLE_SIZES, P.size))); w.u8(tape.balls.length);
  for (const b of tape.balls) {
    const moving = b.on && !!(b.vx || b.vy || b.wx || b.wy || b.wz), air = b.on && !!(b.z || b.vz);
    w.u8(b.id); w.u8((b.on ? 1 : 0) | (moving ? 2 : 0) | (air ? 4 : 0));
    if (b.on) { w.f64(b.x); w.f64(b.y); }
    if (moving) for (const v of [b.vx, b.vy, b.wx, b.wy, b.wz]) w.f64(v);
    if (air) { w.f64(b.z); w.f64(b.vz); }
  }
  for (const id of tape.balls.map(b => b.id)) {
    const r = /** @type {BallState} */ (tape.end.balls.find(b => b.id === id));
    w.u8(r.on ? 1 : 0); w.f32(r.x); w.f32(r.y);
  }
  return PREFIX + base32(w.bytes());
}

/** Read a code. Throws on anything that isn't one. @param {string} code @returns {DecodedShot} */
export function decodeShot(code) {
  const s = code.replace(/^#/, '');
  if (!s.startsWith(PREFIX)) throw new Error('not a shot link');
  const r = reader(unbase32(s.slice(PREFIX.length)));
  const version = r.u8(); if (version < 1 || version > VERSION) throw new Error(`shot link version ${version} is not supported`);
  const cloth = keyAt(CLOTHS, r.u8()), cue = keyAt(CUES, r.u8()), bed = r.u8(), pockets = keyAt(POCKETS, bed & 15), size = keyAt(TABLE_SIZES, bed >> 4), n = r.u8();
  /** @type {BallState[]} */ const balls = [];
  for (let i = 0; i < n; i++) {
    const id = r.u8(), flags = r.u8(), b = makeBall(id, 0, 0);
    if (flags & 1) { b.x = r.f64(); b.y = r.f64(); } else b.on = false;
    if (flags & 2) { b.vx = r.f64(); b.vy = r.f64(); b.wx = r.f64(); b.wy = r.f64(); b.wz = r.f64(); }
    if (flags & 4) { b.z = r.f64(); b.vz = r.f64(); }
    balls.push(b);
  }
  const rest = balls.map(b => { const on = r.u8() === 1, x = r.f32(), y = r.f32(); return { id: b.id, on, x, y }; });
  return /** @type {DecodedShot} */ ({ version, cloth, cue, pockets, size, balls, rest });
}

/**
 * Play a decoded shot again with this browser's physics, on this thread (about 0.1 to 0.4 s for a
 * break). `same` is false when a ball ends more than SAME_WITHIN from where it stopped when recorded.
 * `older` is true for a code from an earlier physics version, where a difference is expected.
 * @param {DecodedShot} d @returns {{ tape: ShotTape, same: boolean, worst: number, older: boolean }}
 */
export function replayShot(d) {
  const params = withCue(withCloth(withTableSize(DEFAULT_PARAMS, d.size), d.cloth), d.cue), table = buildTable(params, POCKETS[d.pockets]);
  const world = createWorld({ params, table, balls: d.balls.map(cloneBall) });
  /** @type {ShotChunk[]} */ const chunks = []; /** @type {ShotEnd | null} */ let end = null;
  runShot(world, c => { chunks.push(c); if (c.end) end = c.end; });
  const fin = /** @type {ShotEnd} */ (/** @type {unknown} */ (end));
  let worst = 0, same = true;
  for (const r of d.rest) {
    const b = fin.balls.find(b => b.id === r.id); if (!b) { same = false; continue; }
    if (b.on !== r.on) same = false;
    else if (b.on) { const e = Math.hypot(b.x - r.x, b.y - r.y); worst = Math.max(worst, e); if (e > SAME_WITHIN) same = false; }
  }
  return { tape: { params, table, balls: d.balls.map(cloneBall), chunks, end: fin }, same, worst, older: d.version < VERSION };
}
