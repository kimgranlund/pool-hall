// Photo to places, on the made-up photos of photoscene.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookIn } from '../src/app/photosights.js';
import { handlePhoto } from '../src/app/photo-worker.js';
import { layoutOf, placeIn, solveCamera } from '../src/app/photosolve.js';
import { TABLE_SIZES } from '../src/physics/index.js';
import { seeded } from '../src/rng.js';
import { BALLS, h, photo, picture, shown, VIEWS, w } from './photoscene.js';

/** @typedef {import('../src/contracts').PhotoMarks} PhotoMarks */

const R = 0.028575;
/** Whether the marks gave no pose that the sights bear out. @param {ReturnType<typeof solveCamera>} s */
const weak = s => s === 'fit' || (typeof s === 'object' && s.rough);
/** The worst ball's error in ball widths; a photo cannot say which end is the head, so either end may be x = 0.
 *  @param {import('../src/contracts').PhotoLayout} layout @param {number} L */
function worst(layout, L) {
  const off = (/** @type {boolean} */ flip) => Math.max(...layout.balls.map((b, i) => { const [, u, v] = BALLS[i]; return Math.hypot(b.x - (flip ? 1 - u : u)*L, b.y - (flip ? 1 - v : v)*L/2)/(2*R); }));
  return Math.min(off(false), off(true));
}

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

test('photosolve: too few pockets, marks that fit no table, and sights of which only half agree are refused or called rough', () => {
  const half = photo(2.54, VIEWS['from an end']); half.sights = half.sights.map((p, i) => i % 2 ? { x: p.x + 45, y: p.y + 60 } : p); assert.ok(weak(solveCamera(half)));
  const few = photo(2.54, VIEWS['from an end']); few.pockets.length = 3; assert.equal(solveCamera(few), 'pockets');
  const rnd = seeded(9), none = photo(2.54, VIEWS['from an end']); none.sights = none.sights.map(() => ({ x: rnd()*w, y: rnd()*h })); assert.ok(weak(solveCamera(none)));
});

test('photosights: with no sight marked and the pockets some pixels out, the picture gives the sights, the places and the size', () => {
  for (const [size, L, off] of /** @type {const} */ ([['9ft', 2.54, 0.09], ['7ft', 1.93, 0.055]])) {
    const eye = VIEWS['from an end'].map(v => v*L/2.54), g = picture(photo(L, eye, 0, off)), marks = photo(L, eye, 8, off), exact = photo(L, eye, 0, off);
    const read = { ...marks, sights: [], balls: exact.balls.map(b => ({ ...b, d: 0 })) }, s = solveCamera(read, lookIn(g, [], seeded(1)));
    assert.ok(typeof s === 'object', `${size}: ${s}`); assert.equal(s.size, size); assert.ok(s.sights >= 16, `${s.sights} sights`);
    assert.ok(worst(layoutOf(read, s), L) < 0.15, `${size}: ${worst(layoutOf(read, s), L)}`);
  }
});

test('photosights: long, faint diamonds, whose points lie 44 mm apart across the rail, are found too', () => {
  const eye = VIEWS['from an end'].map(v => v*0.8), exact = photo(2.54, eye), tips = [0.068, 0.112].map(off => photo(2.54, eye, 0, off).sights), g = picture({ ...exact, sights: [] });
  // each a lozenge from tip to tip, half as wide as long
  tips[0].forEach((a, i) => {
    const b = tips[1][i], len = Math.hypot(b.x - a.x, b.y - a.y), cx = (a.x + b.x)/2, cy = (a.y + b.y)/2, ux = (b.x - a.x)/len, uy = (b.y - a.y)/len;
    for (let y = Math.floor(cy - len); y <= cy + len; y++) for (let x = Math.floor(cx - len); x <= cx + len; x++) {
      const along = Math.abs((x - cx)*ux + (y - cy)*uy)/(len/2), side = Math.abs((y - cy)*ux - (x - cx)*uy)/(len/4);
      if (along + side <= 1 && x >= 0 && y >= 0 && x < w && y < h) g.data[y*w + x] = 80;
    }
  });
  const read = { ...photo(2.54, eye, 8), sights: [], balls: exact.balls }, s = solveCamera(read, lookIn(g, [], seeded(1)));
  assert.ok(typeof s === 'object' && !s.rough, JSON.stringify(s)); assert.ok(s.sights >= 16, `${s.sights} sights`); assert.ok(worst(layoutOf(read, s), 2.54) < 0.15);
});

test('photosolve: noses all marked on the cushion\'s shadow do not stop a photo whose sights are plain', () => {
  for (const name of /** @type {const} */ (['from a side', 'from a corner'])) {
    const exact = photo(2.54, VIEWS[name]), inward = exact.nose.map(p => ({ x: w/2 + (p.x - w/2)*0.94, y: h/2 + (p.y - h/2)*0.94 }));
    const read = { ...exact, sights: [], nose: inward }, s = solveCamera(read, lookIn(picture(exact), [], seeded(1)));
    assert.ok(typeof s === 'object' && !s.rough, `${name}: ${JSON.stringify(s)}`); assert.ok(worst(layoutOf(read, s), 2.54) < 0.15, `${name}: ${worst(layoutOf(read, s), 2.54)}`);
  }
});

test('photosights: a picture with nothing where the sights should be is called rough, not trusted', () => {
  const marks = photo(2.54, VIEWS['from an end'], 4), blank = { data: new Uint8Array(w*h).fill(60), w, h };
  assert.ok(weak(solveCamera({ ...marks, sights: [] }, lookIn(blank, [], seeded(1)))));
  const r = handlePhoto({ marks: { ...marks, sights: [] }, gray: blank.data, size: null }); assert.ok('fit' in r && r.fit.rough); assert.equal(r.layout.balls.length, 5);
});

test('photosights: a sight the picture does not show is taken from the reader, and a picture of another size is an error', () => {
  const marks = photo(2.54, VIEWS['from an end']), some = { ...marks, sights: marks.sights.slice(0, 8) }, g = picture(some), read = { ...marks, sights: marks.sights.slice(8) };
  assert.ok(weak(solveCamera(read, lookIn(g, [], seeded(1)))));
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

test('photo worker: a job gives the layout and the pose, a smaller table is told apart unless the player says the size, and a broken job says so', () => {
  const marks = photo(1.93, VIEWS['from a side'].map(v => v*1.93/2.54), 0, 0.055), gray = picture(marks).data;
  const own = handlePhoto({ marks, gray, size: null }); assert.ok('layout' in own); assert.equal(own.layout.size, '7ft');
  const nine = handlePhoto({ marks, gray, size: '9ft' }); assert.ok('layout' in nine); assert.equal(nine.layout.size, '9ft'); assert.ok(worst(nine.layout, 2.54) < 0.2, `${worst(nine.layout, 2.54)}`);
  assert.deepEqual([own.fit.sized, nine.fit.sized], ['guessed', 'said']);
  assert.deepEqual(handlePhoto({ marks: { ...marks, pockets: [] }, gray, size: null }), { refused: 'pockets' });
  assert.ok('error' in handlePhoto({ marks, gray: gray.subarray(1), size: null }));
});

test('photosolve: how much of the table the photo leaves out, and how well the pose fits', () => {
  const [ex, ey, ez] = VIEWS['from above'], near = shown(photo(2.54, [ex*0.8, ey*0.8, ez*0.8])), all = photo(2.54, VIEWS['from a side']);
  const cut = handlePhoto({ marks: near, gray: picture(near).data, size: null }), whole = handlePhoto({ marks: all, gray: picture(all).data, size: null });
  assert.ok('fit' in cut && 'fit' in whole); assert.ok(Math.abs(cut.fit.hidden - 0.1) < 0.02, `${cut.fit.hidden}`); assert.equal(whole.fit.hidden, 0);
  assert.ok(!whole.fit.rough && whole.fit.sights === 18 && whole.fit.inside === 18 && whole.fit.error < 0.1*whole.fit.ball, JSON.stringify(whole.fit));
});

test('photo worker: an 8 ft table is not taken for a 9 ft one, and with the size said its balls lie where they do on it', () => {
  const L = TABLE_SIZES['8ft'].L;
  for (const eye of Object.values(VIEWS)) {
    const marks = photo(L, eye.map(v => v*L/2.54), 0, 0.07), gray = picture(marks).data;
    const own = handlePhoto({ marks, gray, size: null }), said = handlePhoto({ marks, gray, size: '8ft' }); assert.ok('layout' in own && 'layout' in said);
    assert.equal(own.fit.sized, 'guessed', `${own.fit.ratio}`); assert.equal(said.layout.size, '8ft'); assert.ok(!said.fit.rough); assert.ok(worst(said.layout, L) < 0.1, `${worst(said.layout, L)}`);
  }
  const nine = photo(2.54, VIEWS['from a corner']), r = handlePhoto({ marks: nine, gray: picture(nine).data, size: null }); assert.ok('fit' in r); assert.equal(r.fit.sized, 'measured', `${r.fit.ratio}`);
});

test('photosolve: balls moved with the bed to another size lie where the photo solved at that size puts them', () => {
  const sizes = /** @type {const} */ ([['7ft', 0.055], ['8ft', 0.07], ['9ft', 0.09]]);
  for (const [name, eye] of Object.entries(VIEWS)) for (const [real, off] of sizes) {
    const L = TABLE_SIZES[real].L, marks = photo(L, eye.map(v => v*L/2.54), 0, off), right = solveCamera(marks, undefined, real); assert.ok(typeof right === 'object');
    for (const [read] of sizes) {
      const s = solveCamera(marks, undefined, read), k = L/TABLE_SIZES[read].L; assert.ok(typeof s === 'object', `${name}: ${real} as ${read}`);
      const a = layoutOf(marks, s).balls, b = layoutOf(marks, right).balls, far = Math.max(...a.map((p, i) => Math.hypot(p.x*k - b[i].x, p.y*k - b[i].y)/(2*R)));
      assert.ok(far < 0.2, `${name}: ${real} read as ${read} is ${far} of a ball's width off`);
    }
  }
});
