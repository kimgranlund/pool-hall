// Photo to places: the marks are made here by a camera written apart from the solver's own, so a shared slip shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookIn } from '../src/app/photosights.js';
import { handlePhoto } from '../src/app/photo-worker.js';
import { layoutOf, placeIn, solveCamera } from '../src/app/photosolve.js';
import { seeded } from '../src/rng.js';

/** @typedef {import('../src/contracts').PhotoMarks} PhotoMarks */
/** @typedef {number[]} V */

const R = 0.028575, w = 1920, h = 1080;
const BALLS = [[0, 0.3, 0.2], [1, 0.5, 0.5], [8, 0.75, 0.25], [9, 0.9, 0.85], [15, 0.12, 0.7]];
/** Marks as a camera at `eye` (m) looking at the table's middle would give them. @param {number} L @param {number[]} eye @param {number} [slip] px @param {number} [off] @param {number} [bend] of the lens @returns {PhotoMarks} */
function photo(L, eye, slip = 0, off = 0.09, bend = 0, f = 1500) {
  const W = L/2, rnd = seeded(5), at = [L/2, W/2, 0], sub = (/** @type {V} */ a, /** @type {V} */ b) => a.map((v, i) => v - b[i]);
  const dot = (/** @type {V} */ a, /** @type {V} */ b) => a.reduce((s, v, i) => s + v*b[i], 0);
  const cross = (/** @type {V} */ a, /** @type {V} */ b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]], unit = (/** @type {V} */ a) => a.map(v => v/Math.hypot(...a));
  const fwd = unit(sub(at, eye)), right = unit(cross(fwd, [0, 0, 1])), down = cross(fwd, right);
  const px = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => { const d = sub([x, y, z], eye), far = dot(d, fwd), u = dot(d, right)/far, v = dot(d, down)/far, k = f*(1 + bend*(u*u + v*v)); return { x: w/2 + k*u + (rnd() - 0.5)*2*slip, y: h/2 + k*v + (rnd() - 0.5)*2*slip, far }; };
  const sights = [], nose = [];
  for (const i of [1, 2, 3]) sights.push(px(-off, W*i/4, 0.0405), px(L + off, W*i/4, 0.0405));
  for (const i of [1, 2, 3, 5, 6, 7]) sights.push(px(L*i/8, -off, 0.0405), px(L*i/8, W + off, 0.0405));
  for (const u of [0.3, 0.7]) nose.push(px(L*u, 0, 0.0363), px(L*u, W, 0.0363), px(0, W*u, 0.0363), px(L, W*u, 0.0363));
  const pockets = /** @type {['corner' | 'side', number, number][]} */ ([['corner', -0.03, -0.03], ['corner', -0.03, W + 0.03], ['corner', L + 0.03, W + 0.03], ['corner', L + 0.03, -0.03], ['side', L/2, -0.055], ['side', L/2, W + 0.055]])
    .map(([kind, x, y]) => ({ kind, ...px(x, y, 0.0405) }));
  return { w, h, pockets, sights, nose, balls: BALLS.map(([id, u, v]) => { const p = px(u*L, v*W, R); return { id, x: p.x, y: p.y, d: 2*R*f/p.far, sure: 0.9 }; }) };
}
/** The worst ball's error in ball widths; a photo cannot say which end is the head, so either end may be x = 0.
 *  @param {import('../src/contracts').PhotoLayout} layout @param {number} L */
function worst(layout, L) {
  const off = (/** @type {boolean} */ flip) => Math.max(...layout.balls.map((b, i) => { const [, u, v] = BALLS[i]; return Math.hypot(b.x - (flip ? 1 - u : u)*L, b.y - (flip ? 1 - v : v)*L/2)/(2*R); }));
  return Math.min(off(false), off(true));
}
const VIEWS = { 'from an end': [-1.6, 0.6, 1.5], 'from a side': [1.2, -1.9, 1.6], 'from a corner': [-1.2, -1.2, 1.7], 'from above': [1.3, 0.55, 3.4] };

for (const [name, eye] of Object.entries(VIEWS)) test(`photosolve: exact marks ${name} give the balls' places and the table's size`, () => {
  for (const [size, L, off] of /** @type {const} */ ([['9ft', 2.54, 0.09], ['7ft', 1.93, 0.055]])) {
    const marks = photo(L, eye.map(v => v*L/2.54), 0, off), s = solveCamera(marks);
    assert.ok(typeof s === 'object', `${size}: ${s}`); assert.equal(s.size, size);
    const l = layoutOf(marks, s); assert.ok(worst(l, L) < 0.05, `${size}: ${worst(l, L)}`);
    assert.deepEqual(l.balls.map(b => b.id), BALLS.map(b => b[0]));
  }
});

test('photosolve: marks a few pixels out, two sights invented and a pocket missing still place every ball within half its width', () => {
  const marks = photo(2.54, VIEWS['from a corner'], 2); marks.pockets.splice(1, 1); marks.sights.push({ x: 700, y: 500 }, { x: 1200, y: 640 });
  const s = solveCamera(marks); assert.ok(typeof s === 'object', String(s)); assert.ok(worst(layoutOf(marks, s), 2.54) < 0.5);
});

test('photosolve: a bent lens is straightened, and four pockets are enough', () => {
  for (const bend of [-0.12, 0.12]) { const m = photo(2.54, VIEWS['from a side'], 0, 0.09, bend), s = solveCamera(m); assert.ok(typeof s === 'object', String(s)); assert.ok(worst(layoutOf(m, s), 2.54) < 0.1, `bend ${bend}`); }
  for (const gone of [[0, 1], [4, 5], [2, 4]]) { const m = photo(2.54, VIEWS['from a corner']); m.pockets = m.pockets.filter((_, i) => !gone.includes(i)); const s = solveCamera(m); assert.ok(typeof s === 'object', `without ${gone}: ${s}`); assert.ok(worst(layoutOf(m, s), 2.54) < 0.05, `without ${gone}`); }
});

test('photosolve: marks that are no numbers are left out, a ball without a place or no ball at all is refused, and an unmeasured size says so', () => {
  const m = photo(2.54, VIEWS['from an end']); m.nose.push({ x: NaN, y: 3 }); m.pockets.push({ kind: 'side', x: 4, y: NaN }); for (const b of m.balls) b.d = 0;
  const s = solveCamera(m); assert.ok(typeof s === 'object', String(s)); assert.ok(worst(layoutOf(m, s), 2.54) < 0.05); assert.equal(s.ratio, null);
  assert.equal(solveCamera({ ...m, balls: [] }), 'balls'); assert.equal(solveCamera({ ...m, balls: [{ ...m.balls[0], x: NaN }] }), 'balls');
});

test('photosolve: too few pockets, marks that fit no table, and sights of which only half agree are refused', () => {
  const half = photo(2.54, VIEWS['from an end']); half.sights = half.sights.map((p, i) => i % 2 ? { x: p.x + 45, y: p.y + 60 } : p); assert.equal(solveCamera(half), 'fit');
  const few = photo(2.54, VIEWS['from an end']); few.pockets.length = 3; assert.equal(solveCamera(few), 'pockets');
  const rnd = seeded(9), none = photo(2.54, VIEWS['from an end']); none.sights = none.sights.map(() => ({ x: rnd()*w, y: rnd()*h })); assert.equal(solveCamera(none), 'fit');
});

/** The picture itself, as plain as it can be: light discs for the sights and balls on a dark ground. @param {PhotoMarks} m */
function picture(m) {
  const data = new Uint8Array(w*h).fill(60);
  /** @param {{ x: number, y: number }} c @param {number} r @param {number} v */
  const disc = (c, r, v) => { for (let y = Math.ceil(c.y - r); y <= c.y + r; y++) for (let x = Math.ceil(c.x - r); x <= c.x + r; x++) if (x >= 0 && y >= 0 && x < w && y < h && Math.hypot(x - c.x, y - c.y) <= r) data[y*w + x] = v; };
  for (const s of m.sights) disc(s, 4, 190); for (const b of m.balls) disc(b, b.d/2, 220);
  return { data, w, h };
}

test('photosights: with no sight marked and the pockets some pixels out, the picture gives the sights, the places and the size', () => {
  for (const [size, L, off] of /** @type {const} */ ([['9ft', 2.54, 0.09], ['7ft', 1.93, 0.055]])) {
    const eye = VIEWS['from an end'].map(v => v*L/2.54), g = picture(photo(L, eye, 0, off)), marks = photo(L, eye, 8, off), exact = photo(L, eye, 0, off);
    const read = { ...marks, sights: [], balls: exact.balls.map(b => ({ ...b, d: 0 })) }, s = solveCamera(read, lookIn(g, [], seeded(1)));
    assert.ok(typeof s === 'object', `${size}: ${s}`); assert.equal(s.size, size); assert.ok(s.sights >= 16, `${s.sights} sights`);
    assert.ok(worst(layoutOf(read, s), L) < 0.15, `${size}: ${worst(layoutOf(read, s), L)}`);
  }
});

test('photosights: a picture with nothing where the sights should be is refused, not guessed', () => {
  const marks = photo(2.54, VIEWS['from an end'], 4), blank = { data: new Uint8Array(w*h).fill(60), w, h };
  assert.equal(solveCamera({ ...marks, sights: [] }, lookIn(blank, [], seeded(1))), 'fit');
});

test('photosights: a sight the picture does not show is taken from the reader, and a picture of another size is an error', () => {
  const marks = photo(2.54, VIEWS['from an end']), shown = { ...marks, sights: marks.sights.slice(0, 8) }, g = picture(shown), read = { ...marks, sights: marks.sights.slice(8) };
  assert.equal(solveCamera(read, lookIn(g, [], seeded(1))), 'fit');
  const s = solveCamera(read, lookIn(g, read.sights, seeded(1))); assert.ok(typeof s === 'object', String(s)); assert.ok(worst(layoutOf(read, s), 2.54) < 0.1);
  assert.throws(() => solveCamera({ ...marks, w: w/2 }, lookIn(g, [], seeded(1))), /same size/);
});

test('photosolve: the table lies as the photo shows it, and a place on it shows where the photo has the ball', () => {
  for (const [name, eye] of Object.entries(VIEWS)) for (const half of [false, true]) {
    // the same camera from the other side of the table
    const marks = photo(2.54, half ? [2.54 - eye[0], 1.27 - eye[1], eye[2]] : eye), s = solveCamera(marks); assert.ok(typeof s === 'object', `${name}: ${s}`);
    const l = layoutOf(marks, s); assert.ok(worst(l, 2.54) < 0.05, name);
    const left = placeIn(s.pose, marks, { x: 0, y: 0.6 }), right = placeIn(s.pose, marks, { x: 2.54, y: 0.6 }); assert.ok(right.x - left.x >= right.y - left.y, `${name}: x runs right or up`);
    l.balls.forEach((b, i) => { const p = placeIn(s.pose, marks, b), m = marks.balls[i]; assert.ok(Math.hypot(p.x - m.x, p.y - m.y) < 0.5 && Math.abs(p.d/m.d - 1) < 0.02, `${name}: ball ${b.id}`); });
  }
});

test('photo worker: a job gives the layout and the pose, a smaller table is told apart unless the player says 9 ft, and a broken job says so', () => {
  const marks = photo(1.93, VIEWS['from a side'].map(v => v*1.93/2.54), 0, 0.055), gray = picture(marks).data;
  const own = handlePhoto({ marks, gray, nine: false }); assert.ok('layout' in own); assert.equal(own.layout.size, '7ft');
  const nine = handlePhoto({ marks, gray, nine: true }); assert.ok('layout' in nine); assert.equal(nine.layout.size, '9ft'); assert.ok(worst(nine.layout, 2.54) < 0.2, `${worst(nine.layout, 2.54)}`);
  assert.deepEqual(handlePhoto({ marks: { ...marks, pockets: [] }, gray, nine: false }), { refused: 'pockets' });
  assert.ok('error' in handlePhoto({ marks, gray: gray.subarray(1), nine: false }));
});
