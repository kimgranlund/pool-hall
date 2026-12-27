// The rail against OpenBilliards' measured angled-rail matrix, apart from tests/physics.test.js so the slowest physics
// (one matrix takes about 4 s) runs beside the rest. Each finding has a control that turns the modelled effect off.
import * as PP from '../src/physics/index.js';
import { matrix } from '../tools/rail-matrix.js';
import { must } from './builders.js';
import { P, check } from './helpers.js';

// issue #15: OpenBilliards' angled-rail matrix, read as its footage was read (a quadratic fit to 0.05-0.7 s of the track
// after the rail, tools/rail-matrix.js). Its slow cells are the rolling path after the rail, not the instant at the rubber.
const z = (/** @type {any} */ Pm) => { const rows = matrix(Pm), rms = (/** @type {(r: any) => number} */ f) => Math.sqrt(rows.reduce((s, r) => s + f(r)**2, 0)/rows.length);
  const at = (/** @type {string} */ b, /** @type {string} */ e) => /** @type {any} */ (rows.find(r => r.block === b && r.eng === e)).r.fit;
  return { angle: rms(r => (r.r.fit.th - r.m[2])/r.m[3]), ratio: rms(r => (r.r.fit.ratio - r.m[4])/r.m[5]),
    rev30: [at('30-slow', 'rev').th - at('30-slow', 'none').th, at('30-fast', 'rev').th - at('30-fast', 'none').th] }; };
const now = z(P), stiff = z({ ...P, cushRoll: 0 }), late = z({ ...P, muCushSlip0: 2 });
check('rail matrix: all 12 cells, rebound angle within 1.5 sd and speed ratio within 2.5 sd (rms)', () => [now.angle <= 1.5 && now.ratio <= 2.5, `angle ${now.angle.toFixed(2)}, speed ${now.ratio.toFixed(2)}`]);
check('rail matrix (control): without the slow roll pickup the speed after the rail misses by more', () => [stiff.ratio > now.ratio + 0.5, `speed ${stiff.ratio.toFixed(2)}`]);
check('rail matrix: reverse english at 30° comes off at least 6° narrower than none, slow and fast (measured 8-10°)', () => [now.rev30.every(d => d <= -6), now.rev30.map(d => d.toFixed(1)).join(', ')]);
check('rail matrix (control): with the grip starting at slip ratio 2 it does not', () => [late.rev30.every(d => d > -6), late.rev30.map(d => d.toFixed(1)).join(', ')]);
// issue #48: running english keeps its speed off the rail within 2 sd of every running cell, while a ball with no
// sidespin (stun, draw, follow, rolling) or with reverse english does not depend on cushRunLoss (the golden runs hold the
// rest of the rail model)
const runCells = (/** @type {any} */ Pm) => matrix(Pm).filter(r => r.eng === 'run').map(r => (must(r.r).fit.ratio - r.m[4])/r.m[5]);
const runNow = runCells(P), runFull = runCells({ ...P, cushRunLoss: 1 });
check('rail matrix: running english keeps its speed within 2 sd in all four running cells', () => [runNow.every(z => Math.abs(z) <= 2), runNow.map(z => z.toFixed(1)).join(', ')]);
check('rail matrix (control): with the full oblique loss on running english a cell misses by over 2 sd', () => [runFull.some(z => Math.abs(z) > 2), runFull.map(z => z.toFixed(1)).join(', ')]);
// spin about the ball's own velocity: k = +1 rolling, 0 stun, -1 draw; wz is the sidespin (negative runs along this rail)
const plain = (/** @type {any} */ Pm, /** @type {number} */ deg, /** @type {number} */ v, /** @type {number} */ k, /** @type {number} */ wz) => {
  const x = PP.makeBall(0, 1, 0.5), t = deg*Math.PI/180; x.vx = v*Math.sin(t); x.vy = -v*Math.cos(t); x.wx = -k*x.vy/P.R; x.wy = k*x.vx/P.R; x.wz = wz;
  PP.resolveCushion(Pm, x, 0, 1); return [x.vx, x.vy, x.wx, x.wy, x.wz].join(); };
const same = (/** @type {number} */ deg, /** @type {number} */ v, /** @type {number} */ k, /** @type {number} */ wz) => plain(P, deg, v, k, wz) === plain({ ...P, cushRunLoss: 1 }, deg, v, k, wz);
const plainCases = [10, 30, 50, 70].flatMap(deg => [0.6, 1.5, 3].flatMap(v => [1, 0, -1, -0.5].flatMap(k => [0, 30, 80].map(wz => [deg, v, k, wz]))));
check('rail: no sidespin (stun, draw, follow, rolling) and reverse english are untouched by cushRunLoss', () => { const bad = plainCases.filter(c => !same(c[0], c[1], c[2], c[3])); return [bad.length === 0, JSON.stringify(bad.slice(0, 3))]; });
check('rail (control): running english is not, rolling or drawn', () => [[1, -1].every(k => !same(30, 1.5, k, -40)), '']);
// a slow rolling ball straight into the rail comes back near rolling (OpenBilliards: "the cushion returns the ball
// essentially rolling", 0.645-0.67 of its speed); the rigid model left it skidding and it settled at 0.42
const back = (/** @type {any} */ Pm) => { const w = PP.createWorld({ params: Pm, balls: [PP.makeBall(0, 1.2, 0.3)] }), b = w.balls[0]; b.vy = -0.66; b.wx = 0.66/P.R;
  PP.resolveCushion(Pm, b, 0, 1); let n = 0; while (PP.motionState(Pm, b) === 'sliding' && n++ < 4000) PP.step(w); return b.vy/0.66; };
check('rail: a slow rolling ball keeps at least 0.5 of its speed once it rolls away from the rail', () => [back(P) >= 0.5, back(P).toFixed(3)]);
check('rail (control): without the slow roll pickup it keeps under 0.45', () => [back({ ...P, cushRoll: 0 }) < 0.45, back({ ...P, cushRoll: 0 }).toFixed(3)]);
