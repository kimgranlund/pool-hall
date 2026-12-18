// Every number the write-up quotes about this engine, computed from the engine. doc.html marks
// each one with <span data-fig="key">; tools/doc-figures.js fills them in and fails when the page
// and the code disagree. Timings depend on the machine, so they are written but never checked.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { advance } from '../src/physics/events.js';
import { SAMPLE_EVERY } from '../src/physics/shot.js';
import { matrix } from './rail-matrix.js';
import { CUE_BUILDS, JUMP_ELEVATION, UNLOCK_ORDER, cueMetrics } from '../src/app/cues.js';
import { ENGLISH_MIN, GAP_CAP_S, XP } from '../src/app/progress.js';

const P = PP.DEFAULT_PARAMS, { R, L, W } = P;
const run = (w, maxT = 40) => { let n = 0; while (PP.anyMoving(w) && n < maxT/PP.H) { PP.step(w); n++; } return n; };
const solo = (x, y, params = P) => PP.createWorld({ params, balls: [PP.makeBall(0, x, y)] });
const deg = r => r*180/Math.PI;
const f2 = v => v.toFixed(2), f1 = v => v.toFixed(1), f3 = v => v.toFixed(3), f0 = v => v.toFixed(0);
// OpenBilliards' cue: M = 0.567 kg, tip COR 1, so ball speed for a centre hit = 2/(1 + m/M)·v0
const obBall = v0 => 2/(1 + P.m/0.567)*v0;
const ourV = v0 => obBall(v0) / ((1 + P.eTip)/(1 + P.m/P.cueM));   // our cue speed giving the same ball speed

/** Cushion: 45° in, rolling and stunned, outgoing path angle after it settles. */
/** Rolling ball at 1.5 m/s into a rail at 45 deg with side spin (1 = full reverse english, as in tests/physics.test.js): rebound angle. @param {number} side */
function english45(side) {
  const v = 1.5, a = Math.PI/4, b = PP.makeBall(0, 1, R);
  b.vx = v*Math.sin(a); b.vy = -v*Math.cos(a); b.wx = -b.vy/R; b.wy = b.vx/R; b.wz = side*1.25*v/R;
  PP.resolveCushion(P, b, 0, 1); return deg(Math.atan2(b.vx, b.vy));
}
function cushion45(roll) {
  const b = PP.makeBall(0, 1, 0.3), a = Math.PI/4; b.vx = Math.sin(a); b.vy = -Math.cos(a); if (roll) { b.wx = -b.vy/R; b.wy = b.vx/R; }
  const w = PP.createWorld({ balls: [b] }); PP.resolveCushion(P, b, 0, 1); let n = 0; while (PP.motionState(P, b) === 'sliding' && n++ < 4000) PP.step(w);
  return deg(Math.atan2(b.vx, b.vy));
}
/** Head-on rail coefficient of restitution, rolling or stunned arrival at 1 m/s. */
function headOn(roll, params = P) {
  const w = solo(2.0, 0.635, params), b = w.balls[0]; b.vx = 1.0; if (roll) b.wy = 1/R;
  while (!w.events.some(e => e.type === 'cushion')) PP.step(w);
  for (let i = 0; i < 4; i++) PP.step(w); return -b.vx;
}
/** Bank: immediate rebound tangent ratio, and path tangent ratio over a table width. */
function bank(thDeg, v, roll) {
  const th = thDeg*Math.PI/180, b = PP.makeBall(0, 0.8, W - R - 0.05), w = PP.createWorld({ balls: [b] });
  b.vx = v*Math.sin(th); b.vy = v*Math.cos(th); if (roll) { b.wx = -b.vy/R; b.wy = b.vx/R; }
  while (!w.events.some(e => e.type === 'cushion')) PP.step(w);
  const out0 = Math.atan2(b.vx, -b.vy), x0 = b.x, y0 = b.y; while (PP.anyMoving(w) && b.y > W - 0.6) PP.step(w);
  return [Math.tan(out0)/Math.tan(th), (b.x - x0)/(y0 - b.y)/Math.tan(th)];
}
function sideBreak() {
  const board = { balls: [] }; RU.racks.nine(board, { params: P, rng: seeded(1) }); const w = PP.createWorld({ balls: board.balls });
  const c = w.balls.find(b => b.id === 0), one = w.balls.find(b => b.id === 1); c.y = W/2 - 0.073;
  PP.strike(P, c, { phi: Math.atan2(one.y - 0.024 - c.y, one.x - 0.049 - c.x), theta: 0, a: 0, b: 0, V: 4 });
  let n = 0, hit = null; while (PP.anyMoving(w) && n < 20/PP.H) { PP.step(w); n++; if (hit == null && w.events.some(e => e.type === 'ball')) hit = n; if (hit != null && n === hit + 40) return deg(Math.atan2(one.vy, one.vx)); }
  return NaN;
}
function cradle() {
  const a = PP.makeBall(0, 1.2 - 2*R - 0.001, 0.635), b = PP.makeBall(1, 1.2, 0.635), c = PP.makeBall(2, 1.2 + 2*R + 2e-5, 0.635); const w = PP.createWorld({ balls: [a, b, c] });
  a.vx = 1.5; while (!w.events.some(e => e.type === 'ball')) PP.step(w); return c.vx/1.5;
}
function cutThrow(speed) {
  const o = PP.makeBall(1, 1.2, 0.635), c = PP.makeBall(0, 1.2 - 2*R*Math.cos(Math.PI/6) - 0.002, 0.635 + R); c.vx = speed;
  const w = PP.createWorld({ balls: [c, o] }); while (!w.events.some(e => e.type === 'ball')) PP.step(w);
  return Math.abs(deg(Math.atan2(o.vy, o.vx) - Math.atan2(o.y - c.y, o.x - c.x)));
}
function thirtyDegree() {
  const o = PP.makeBall(1, 1.2, 0.635), c = PP.makeBall(0, 0.6, 0.635 + R); c.vx = 1.2; c.wy = 1.2/R; const w = PP.createWorld({ balls: [c, o] });
  while (!w.events.some(e => e.type === 'ball')) PP.step(w);
  while (PP.motionState(P, c) === 'sliding') PP.step(w);
  for (let i = 0; i < 400; i++) PP.step(w); return Math.abs(deg(Math.atan2(c.vy, c.vx)));
}
function stunRoll() { const w = solo(0.3, 0.635), b = w.balls[0]; PP.strike(P, b, { phi: 0, theta: 0, a: 0, b: 0, V: 1.5 }); const v0 = b.vx; while (PP.motionState(P, b) === 'sliding') PP.step(w); return b.vx/v0; }
function stunResidual() { const c = PP.makeBall(0, 0.5, 0.6), o = PP.makeBall(1, 1.0, 0.6), w = PP.createWorld({ balls: [c, o] }); c.vx = 1; while (!w.events.some(e => e.type === 'ball')) PP.step(w); return Math.abs(c.vx); }
/** Massé: the widest sideways swing before the first rail. */
function masse() { const w = solo(0.5, 0.635), b = w.balls[0]; PP.strike(P, b, { phi: 0, theta: 70*Math.PI/180, a: 0.35, b: 0, V: 2.5 }); let d = 0;
  for (let n = 0; n < 10/PP.H && PP.anyMoving(w) && !w.events.some(e => e.type === 'cushion'); n++) { PP.step(w); d = Math.max(d, Math.abs(b.y - 0.635)); } return d; }
function englishRebound() {
  const ang = a => { const w = solo(0.8, 0.635), b = w.balls[0]; PP.strike(P, b, { phi: -Math.PI/2, theta: 0, a, b: 0, V: 1.5 });
    let g = 0; while (!w.events.some(e => e.type === 'cushion') && g++ < 20000) PP.step(w); for (let i = 0; i < 800; i++) PP.step(w); return deg(Math.atan2(b.vy, b.vx)); };
  const l = ang(-0.4), c = ang(0), r = ang(0.4); return (Math.abs(l - c) + Math.abs(r - c))/2;
}
function lag() { const w = solo(L/4, W/2), b = w.balls[0]; PP.strike(P, b, { phi: 0, theta: 0, a: 0, b: 0, V: ourV(4.5) });
  let path = 0, px = b.x, py = b.y; while (PP.anyMoving(w)) { PP.step(w); path += Math.hypot(b.x-px, b.y-py); px = b.x; py = b.y; } return path/L; }
function kick(a) { const b = PP.makeBall(0, L/2 - 1.2, W/2 + 0.45), w = PP.createWorld({ balls: [b] });
  PP.strike(P, b, { phi: 0, theta: 0, a, b: 0, V: ourV(2) });
  let hits = 0; while (PP.anyMoving(w) && hits < 2) { const n0 = w.events.length; PP.step(w); hits += w.events.slice(n0).filter(e => e.type === 'cushion').length; }
  return (W/2 + 0.45 - b.y)/(L/8); }
/** Rail rebound for rolling or sliding arrivals at speed v at the rail (OpenBilliards' measured cushion anchors quote v_in at the rail). */
function rebound(v, rolling) { const w = solo(L - R - 0.005, W/2), b = w.balls[0]; b.vx = v; if (rolling) b.wy = v/R;
  while (!w.events.some(e => e.type === 'cushion')) PP.step(w); for (let i = 0; i < 4; i++) PP.step(w); return -b.vx/v; }
/** Normal restitution of an oblique rail hit: incidence th degrees from the normal, speed v at the rail. @param {number} th @param {number} v @param {boolean} rolling */
export function obliqueEn(th, v, rolling) { const t = th*Math.PI/180, w = solo(L - R - 0.005, W/2), b = w.balls[0]; b.vx = v*Math.cos(t); b.vy = v*Math.sin(t);
  if (rolling) { b.wy = b.vx/R; b.wx = -b.vy/R; }
  const vn = b.vx; while (!w.events.some(e => e.type === 'cushion')) PP.step(w); for (let i = 0; i < 4; i++) PP.step(w); return -b.vx/vn; }
/** A slow rolling ball straight into the rail: the share of its speed it keeps once it rolls away again. */
function rollBack() { const w = solo(1.2, 0.3), b = w.balls[0]; b.vy = -0.66; b.wx = 0.66/R; PP.resolveCushion(P, b, 0, 1);
  let n = 0; while (PP.motionState(P, b) === 'sliding' && n++ < 4000) PP.step(w); return b.vy/0.66; }
/** @type {ReturnType<typeof matrix> | null} */ let rmRows = null;
/** The rail matrix at the default parameters, run once (about 5 s) and shared by the figures and the charts. */
const railRows = () => (rmRows ??= matrix(P));
/** OpenBilliards' angled-rail matrix read as its footage was (tools/rail-matrix.js): per-cell figures and the rms z over all 12. */
function railMatrix() {
  const rows = railRows(), at2 = matrix({ ...P, muCushSlip0: 2 }), out = /** @type {Record<string, string>} */ ({});
  let za = 0, zs = 0;
  for (const { block, eng, m, r } of rows) { if (!r) throw new Error(`rail matrix ${block} ${eng}: no rail hit`);
    out[`rm-${block}-${eng}-th`] = f1(r.fit.th); out[`rm-${block}-${eng}-sp`] = f2(r.fit.ratio);
    za += ((r.fit.th - m[2])/m[3])**2; zs += ((r.fit.ratio - m[4])/m[5])**2; }
  const th = (/** @type {string} */ b, /** @type {string} */ e) => /** @type {any} */ (rows.find(x => x.block === b && x.eng === e)).r.fit.th;
  const th2 = (/** @type {string} */ b, /** @type {string} */ e) => /** @type {any} */ (at2.find(x => x.block === b && x.eng === e)).r.fit.th;
  for (const sp of ['slow', 'fast']) { out[`rm-rev30-${sp}`] = f1(th(`30-${sp}`, 'none') - th(`30-${sp}`, 'rev')); out[`rm-rev30-${sp}-2`] = f1(th2(`30-${sp}`, 'none') - th2(`30-${sp}`, 'rev')); }
  out['rm-z-angle'] = f1(Math.sqrt(za/rows.length)); out['rm-z-speed'] = f1(Math.sqrt(zs/rows.length));
  return out;
}
/** Peak height of a centre-ball jump, mm (bottom above the cloth). @param {number} th @param {number} V */
function jumpPeak(th, V, Pm = P) { const b = PP.makeBall(0, 0.5, 0.635); PP.strike(Pm, b, { phi: 0, theta: th*Math.PI/180, a: 0, b: 0, V }); return b.vz*b.vz/(2*Pm.g)*1000; }
/** OpenBilliards' measured oblique cells (9 ft Diamond, no english): incidence, speed at the rail, measured normal restitution, its sd. */
export const OBLIQUE = Object.freeze([[31.75, 0.795, 0.529, 0.02, 'slow'], [33.23, 3.70, 0.70, 0.05, 'fast'], [49.92, 0.834, 0.562, 0.038, 'slow'], [48.69, 3.41, 0.71, 0.034, 'fast']]);
const range = xs => `${f2(Math.min(...xs))}–${f2(Math.max(...xs))}`;
/** Pocket acceptance half-window, mm. */
function pocketWindow(cfg, kind) {
  const drop = off => { const b = kind === 'corner' ? PP.makeBall(0, 0.5 + off*Math.SQRT1_2, 0.5 - off*Math.SQRT1_2) : PP.makeBall(0, L/2 + off, 0.6); const w = PP.createWorld({ pockets: cfg, balls: [b] });
    if (kind === 'corner') { b.vx = -1.5*Math.SQRT1_2; b.vy = -1.5*Math.SQRT1_2; } else b.vy = -1.5;
    for (let i = 0; i < 12000 && PP.isMoving(b); i++) PP.step(w); return !b.on; };
  let lo = 0; for (let o = 0; o < 0.06; o += 0.0005) { if (drop(o)) lo = o; else break; } return lo*1000;
}
function jawGraze() { const tip = PP.buildTable(P).points[0], b = PP.makeBall(0, 0.5, tip.y + R + tip.r - 0.0005), w = PP.createWorld({ balls: [b] }); b.vx = -1.5; b.wy = -1.5/R;
  for (let i = 0; i < 4000; i++) { const v0 = [b.vx, b.vy], n0 = w.events.length; PP.step(w); if (w.events.length > n0) return Math.abs(deg(Math.atan2(b.vy, b.vx) - Math.atan2(v0[1], v0[0]))); } return NaN; }
/** A full 15-ball 8-ball break at 8 m/s cue: play length, compute time, worst frame. */
export function breakTiming() {
  const board = { balls: [] }; RU.racks.eight(board, { params: P, rng: seeded(2) }); const w = PP.createWorld({ balls: board.balls });
  PP.strike(P, w.balls[0], { phi: 0, theta: 0, a: 0, b: 0.05, V: 8 });
  const perFrame = Math.round(1/60/PP.H); let n = 0, worst = 0; const t0 = performance.now();
  // as live play runs it: the event solver, one advance per 2 ms sample, a frame's worth of samples at a time
  while (PP.anyMoving(w) && n < 40/PP.H) { const f0 = performance.now(); for (let i = 0; i < perFrame; i += SAMPLE_EVERY) { advance(w, SAMPLE_EVERY*PP.H); n += SAMPLE_EVERY; } worst = Math.max(worst, performance.now() - f0); }
  const ms = performance.now() - t0, play = n*PP.H;
  return { play, ms, worst, share: ms/(play*1000) };
}

/** The cue rack: squirt at R/2 per shaft, what a phenolic tip adds, how high the jump cue jumps. */
function cueFigures() {
  const sq = k => { const b = PP.makeBall(0, 0.5, 0.635); return PP.strike(PP.withCue(P, k), b, { phi: 0, theta: 0, a: 0.5, b: 0, V: 2 }).squirtDeg; };
  const launch = tip => PP.centreBallSpeed(PP.withCueBuild(P, { shaft: 'standard', tip, oz: 19, jumpKeep: P.jumpKeep }), 1);
  const jc = CUE_BUILDS['jmp-predator'], jp = PP.withCueBuild(P, jc);
  return {
    'cue-sq-kielwood': f1(sq('kielwood')), 'cue-sq-hickory': f1(sq('hickory')), 'cue-sq-purpleheart': f1(sq('purpleheart')), 'cue-sq-birch': f1(sq('birch')),
    'cue-phenolic-gain': f0(100*(launch('phenolic')/launch('hard') - 1)), 'cue-supersoft-loss': f1(100*(1 - launch('supersoft')/launch('hard'))),
    'cue-jump-45-4': f0(jumpPeak(45, 4, jp)), 'cue-jump-launch': f2(cueMetrics(jc).launch),
  };
}

/** Experience points (src/app/progress.js) and the unlock ladder (src/app/cues.js). */
function xpFigures() {
  const n = v => v.toLocaleString('en-US');
  return {
    'xp-minute': String(XP.minute), 'xp-gap': String(GAP_CAP_S), 'xp-rack': String(XP.rack), 'xp-match': String(XP.match), 'xp-bnr': String(XP.breakAndRun),
    'xp-english': String(XP.feat.english), 'xp-english-min': f1(ENGLISH_MIN), 'xp-kick': String(XP.feat.kick), 'xp-bank': String(XP.feat.bank), 'xp-combo': String(XP.feat.combo),
    'xp-jump': String(XP.feat.jump), 'xp-masse': String(XP.feat.masse), 'jump-zone-lo': String(JUMP_ELEVATION[0]), 'jump-zone-hi': String(JUMP_ELEVATION[1]),
    'unlock-first': n(UNLOCK_ORDER[0].unlockXp), 'unlock-last': n(/** @type {any} */ (UNLOCK_ORDER.at(-1)).unlockXp),
  };
}

/** @returns {Record<string, string>} */
export function figures() {
  const fast = bank(35, 3, false), slow = bank(12.4, 1, true);
  const immediate = [];
  for (const th of [12.4, 25, 35, 50]) for (const v of [1, 3]) for (const roll of [false, true]) immediate.push(bank(th, v, roll)[0]);
  const lively = PP.withCloth(P, 't860'), mathavanFit = Object.freeze({ ...lively, eCushM: 0.98, eCushSlow: 0.98 });
  const strike = s => { const b = PP.makeBall(0, 0.5, 0.635); PP.strike(P, b, s); return b; };
  const centre = strike({ phi: 0, theta: 0, a: 0, b: 0, V: 1 });
  const sq05 = (() => { const b = PP.makeBall(0, 0.5, 0.635); return PP.strike(P, b, { phi: 0, theta: 0, a: 0.5, b: 0, V: 2 }).squirtDeg; })();
  const sq375 = (() => { const b = PP.makeBall(0, 0.5, 0.635); return Math.atan((2.5*0.375*Math.sqrt(1-0.375**2)) / (1 + 20 + 2.5*(1-0.375**2)))*180/Math.PI; })();
  const pt = PP.POCKETS.protight;
  return {
    'side-break-deg': sideBreak().toFixed(0),
    'cradle-pct': (cradle()*100).toFixed(0),
    'cushion-roll-45': f1(cushion45(true)), 'cushion-stun-45': f1(cushion45(false)),
    'cor-roll': f2(headOn(true)), 'cor-stun': f2(headOn(false)), 'cor-mathavan-fit': f2(headOn(true, mathavanFit)),
    'bank-immediate-range': range(immediate), 'bank-fast-path': f2(fast[1]), 'bank-slow-path': f2(slow[1]),
    'centre-launch': f2(centre.vx), 'squirt-05': f1(sq05),
    'pocket-protight-corner': (pocketWindow(pt, 'corner')).toFixed(0), 'pocket-protight-side': (pocketWindow(pt, 'side')).toFixed(0),
    'jaw-graze': (jawGraze()).toFixed(0),
    'ob-lag': f2(lag()), 'ob-kick-1': f2(kick(0.5/3)), 'ob-kick-2': f2(kick(1/3)), 'ob-squirt': f3(sq375),
    'ob-throw': f2(cutThrow(obBall(0.325))),
    'ob-rail-roll': range([0.48, 0.66, 0.85].map(v => rebound(v, true))), 'ob-rail-roll-fast': f2(rebound(1.45, true)), 'ob-rail-slide': range([1.4, 2.0, 2.9].map(v => rebound(v, false))), 'ob-rail-slide-fast': range([3.1, 3.2].map(v => rebound(v, false))),
    'stun-roll': f3(stunRoll()), 'thirty-deg': f1(thirtyDegree()), 'throw-slow': f1(cutThrow(0.5)), 'throw-fast': f1(cutThrow(4)),
    ...Object.fromEntries(OBLIQUE.map(([th, v, , , band]) => [`ob-obl-${Math.round(th/10)*10}-${band}`, band === 'slow' ? f2(obliqueEn(th, v, true)) : range([obliqueEn(th, v, true), obliqueEn(th, v, false)])])),
    'jump-45-4': f0(jumpPeak(45, 4)), 'jump-30-5': f0(jumpPeak(30, 5)),
    'rail-roll-ratio': f2(headOn(true)), 'stun-residual': f3(stunResidual()),
    'masse-m': f2(masse()), 'english-rebound': (englishRebound()).toFixed(0),
    'roll-back': f2(rollBack()), ...railMatrix(),
    ...cueFigures(), ...xpFigures(),
    'rev-45': f1(english45(1)), 'none-45': f1(english45(0)), 'run-45': f1(english45(-1)),
  };
}

/** OpenBilliards' measured head-on rail rebound (speed off ÷ speed on), as the cross-check table in doc.html quotes it
 *  (tests/charts.test.js holds the two together): arrival speed range in m/s (one speed for rollFast) and rebound range. */
export const OB_RAIL = Object.freeze({
  roll: { v: [0.48, 0.85], e: [0.615, 0.675] }, rollFast: { v: [1.45, 1.45], e: [0.81, 0.89] },
  slide: { v: [1.4, 2.9], e: [0.84, 0.94] }, slideFast: { v: [3.1, 3.2], e: [0.70, 0.79] },
});

/** The angled-rail matrix as two dot charts, out angle and speed kept: each cell's measured mean ± one standard
 * deviation as a bar, the engine read the footage's way as a dot. Cells sit in four blocks of reverse, none, running. */
function railMatrixCharts() {
  const blocks = ['30-slow', '30-fast', '50-slow', '50-fast'], engs = ['rev', 'none', 'run'];
  const pos = (/** @type {string} */ b, /** @type {string} */ e) => blocks.indexOf(b)*4 + engs.indexOf(e);
  const rows = railRows().map(({ block, eng, m, r }) => { if (!r) throw new Error(`rail matrix ${block} ${eng}: no rail hit`); return { x: pos(block, eng), m, r }; });
  const ticks = blocks.flatMap((_, i) => engs.map((__, k) => i*4 + k)), names = blocks.flatMap(() => ['rev', 'none', 'run']);
  const x = { min: -0.6, max: 14.6, ticks, names, label: 'english: reverse, none, running, in each block' };
  /** @param {import('./charts.js').Axis} y @returns {import('./charts.js').Box[]} */
  const bands = y => blocks.map((b, i) => { const [deg, sp] = b.split('-');
    return { x0: i*4 - 0.5, x1: i*4 + 2.5, y0: y.min, y1: y.max, lx: i*4 + 1, ly: y.max - (y.max - y.min)*0.05, label: `${deg}°, ${sp}`, anchor: 'middle', band: true }; });
  /** @param {string} key @param {string} label @param {import('./charts.js').Axis} y @param {number} mean @param {(r: any) => number} eng */
  const chart = (key, label, y, mean, eng) => ({
    key, label, w: 900, x, y,
    series: [{ name: 'this engine', accent: true, dots: true, pts: /** @type {[number, number][]} */ (rows.map(c => [c.x, eng(c.r)])), lx: 14.6, ly: y.min + (y.max - y.min)*0.5 }],
    boxes: [...bands(y),
      ...rows.map(c => ({ x0: c.x - 0.25, x1: c.x + 0.25, y0: c.m[mean] - c.m[mean + 1], y1: c.m[mean] + c.m[mean + 1], lx: c.x, ly: 0, label: '' }))],
  });
  return {
    'rail-matrix-angle': chart('rail-matrix-angle', 'The twelve angled-rail cells: the out angle OpenBilliards measured, mean and one standard deviation, against the engine read the same way.',
      { min: 10, max: 80, ticks: [10, 20, 30, 40, 50, 60, 70], label: "out angle from the rail's normal, degrees" }, 2, r => r.fit.th),
    'rail-matrix-speed': chart('rail-matrix-speed', 'The twelve angled-rail cells: the speed kept that OpenBilliards measured, mean and one standard deviation, against the engine read the same way.',
      { min: 0.3, max: 1.1, ticks: [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], label: 'speed off ÷ speed on' }, 4, r => r.fit.ratio),
  };
}

/** The write-up's charts, each a spec for tools/charts.js, computed from the engine. @returns {Record<string, import('./charts.js').Chart>} */
export function charts() {
  const speeds = Array.from({ length: 29 }, (_, i) => +(0.5 + i*0.1).toFixed(1));   // from 0.5 m/s: rebound() divides by the struck speed, and a slow sliding ball slows over its 5 mm to the rail
  const o = OB_RAIL, elev = Array.from({ length: 61 }, (_, i) => i);
  return {
    ...railMatrixCharts(),
    'rail-rebound': {
      key: 'rail-rebound',
      label: 'Head-on rail rebound against arrival speed: the engine for a rolling and a sliding arrival, with the ranges OpenBilliards measured.',
      x: { min: 0.4, max: 3.3, ticks: [0.5, 1, 1.5, 2, 2.5, 3], label: 'speed into the rail, m/s' },
      y: { min: 0.5, max: 1, ticks: [0.5, 0.6, 0.7, 0.8, 0.9, 1], label: 'speed off ÷ speed on, head-on' },
      series: [
        { name: 'rolling', accent: true, pts: speeds.map(v => [v, rebound(v, true)]) },
        { name: 'sliding', pts: speeds.map(v => [v, rebound(v, false)]), ly: rebound(3.3, false) - 0.04 },
      ],
      boxes: [
        { x0: o.roll.v[0], x1: o.roll.v[1], y0: o.roll.e[0], y1: o.roll.e[1], lx: 0.42, ly: 0.69, label: 'measured, rolling' },
        { x0: o.rollFast.v[0], x1: o.rollFast.v[1], y0: o.rollFast.e[0], y1: o.rollFast.e[1], lx: 1.45, ly: 0.9, label: '' },
        { x0: o.slide.v[0], x1: o.slide.v[1], y0: o.slide.e[0], y1: o.slide.e[1], lx: 2.15, ly: 0.955, label: 'measured, sliding', anchor: 'middle' },
        { x0: o.slideFast.v[0], x1: o.slideFast.v[1], y0: o.slideFast.e[0], y1: o.slideFast.e[1], lx: 3.15, ly: 0.665, label: 'measured, sliding', anchor: 'middle' },
      ],
    },
    'jump-height': {
      key: 'jump-height',
      label: 'Jump height against cue elevation for a centre hit with a playing cue at 3, 4, 5 and 6 m/s, with the jump zone and one ball high marked.',
      x: { min: 0, max: 60, ticks: [0, 15, 30, 45, 60], label: 'cue elevation, degrees' },
      y: { min: 0, max: 240, ticks: [0, 50, 100, 150, 200], label: "peak height of the ball's bottom, mm" },
      series: [
        ...[3, 4, 5, 6].map(V => ({ name: `${V} m/s`, accent: V === 4, pts: /** @type {[number, number][]} */ (elev.map(th => [th, jumpPeak(th, V)])) })),
        { name: 'one ball high', ref: true, pts: [[0, 2*R*1000], [60, 2*R*1000]], lx: 0, ly: 2*R*1000 + 9 },
      ],
      boxes: [{ x0: JUMP_ELEVATION[0], x1: JUMP_ELEVATION[1], y0: 0, y1: 240, lx: (JUMP_ELEVATION[0] + JUMP_ELEVATION[1])/2, ly: 225, label: 'jump zone: the jump cue', anchor: 'middle', band: true }],
    },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(figures());
  console.log(breakTiming());
}
