// Physics against textbook results and reference data. Each check names its source.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { CUE_BUILDS } from '../src/app/cues.js';
import { P, check, run, solo, hasEvent } from './helpers.js';

const rng = seeded(1);
/** worlds made here, so the energy-guard check can count clamps across the whole file */
const worlds = [];
let directClamps = 0;
const world = (/** @type {Parameters<typeof PP.createWorld>[0]} */ o) => { const w = PP.createWorld(o); worlds.push(w); return w; };
const cushion = (b, nx, ny) => { if (PP.resolveCushion(P, b, nx, ny)) directClamps++; };
const strike = (b, s) => PP.strike(P, b, s);
const motion = b => PP.motionState(P, b);
const soloW = (x, y) => { const w = solo(x, y); worlds.push(w); return w; };

// 1. stun center hit -> rolls at 5/7 of launch speed
{ const w = soloW(0.3, 0.635); const b = w.balls[0];
  strike(b, { phi: 0, theta: 0, a: 0, b: 0, V: 1.5 }); const v0 = b.vx;
  while (motion(b) === 'sliding') PP.step(w);
  check('stun->roll speed 5/7', () => [Math.abs(b.vx/v0 - 5/7) < 0.01, (b.vx/v0).toFixed(4)]);
  check('launch speed ratio ~1.33V (e=0.75, M=.54)', () => [Math.abs(v0/1.5 - 1.75/(1+P.m/P.cueM)) < 1e-6, (v0/1.5).toFixed(3)]);
  check('power readout uses the strike launch speed', () => [Math.abs(PP.centreBallSpeed(P, 1.5) - v0) < 1e-12, PP.centreBallSpeed(P, 1.5).toFixed(6)]); }
// 2. rolling stop distance v^2/(2 mu_r g)
{ const w = soloW(0.1, 0.635); const b = w.balls[0]; b.vx = 0.5; b.wy = 0.5/P.R; const x0 = b.x; run(w);
  const exp = 0.25/(2*P.muR*P.g); check('rolling distance', () => [Math.abs((b.x-x0) - exp) < 0.002, `${(b.x-x0).toFixed(4)} vs ${exp.toFixed(4)}`]); }
// 3. full stun hit: cue ball nearly stops (e=0.95 -> 2.5%)
{ const c = PP.makeBall(0, 0.5, 0.6), o = PP.makeBall(1, 1.0, 0.6); const w = world({ balls: [c, o] });
  c.vx = 1.0; // pure stun (no spin)
  while (!hasEvent(w, 'ball')) PP.step(w);
  check('stun full hit cue ball ~ stops', () => [Math.abs(c.vx) < 0.03, `cue vx=${c.vx.toFixed(4)} obj vx=${o.vx.toFixed(4)}`]); }
// 4/5. half-ball (30 deg cut) hit: stun vs rolling, measure throw
function cut(rolling, speed, cutDeg = 30) {
  const R = P.R, o = PP.makeBall(1, 1.2, 0.635);
  const off = 2*R*Math.sin(cutDeg*Math.PI/180);
  /* a stun ball starts 2 mm short of contact so it has no time to pick up roll */
  const c = PP.makeBall(0, rolling ? 0.7 : 1.2 - 2*R*Math.cos(cutDeg*Math.PI/180) - 0.002, 0.635 + off); c.vx = speed; if (rolling) c.wy = speed/R;
  const w = world({ balls: [c, o] });
  while (!hasEvent(w, 'ball')) PP.step(w);
  const lineAng = Math.atan2(o.y - c.y, o.x - c.x)*180/Math.PI;
  const objAng = Math.atan2(o.vy, o.vx)*180/Math.PI;
  run(w, 3);
  return { throwDeg: objAng - lineAng };
}
{ const s = cut(false, 0.5); check('stun 30deg cut throw at slow speed is a few degrees (TP A-14 peak window 4-6 deg, OpenBilliards throw.json)', () => [Math.abs(s.throwDeg) > 4 && Math.abs(s.throwDeg) < 6, s.throwDeg.toFixed(2)+' deg']);
  const f = cut(false, 4); check('throw smaller at high speed', () => [Math.abs(f.throwDeg) < Math.abs(s.throwDeg), f.throwDeg.toFixed(2)+' deg']); }
{ // rolling half-ball hit -> cue ball deflection ~30-34 deg (the 30-degree rule)
  const R = P.R, o = PP.makeBall(1, 1.2, 0.635), c = PP.makeBall(0, 0.6, 0.635 + R); c.vx = 1.2; c.wy = 1.2/R; const w = world({ balls: [c, o] });
  while (!hasEvent(w, 'ball')) PP.step(w);
  while (motion(c) === 'sliding') PP.step(w);
  for (let i = 0; i < 400; i++) PP.step(w);
  const ang = Math.abs(Math.atan2(c.vy, c.vx)*180/Math.PI);
  check('30-degree rule (rolling half-ball)', () => [ang > 27 && ang < 36, ang.toFixed(1)+' deg']); }
// 6. cushion rebound of rolling ball head-on
{ const w = soloW(2.0, 0.635); const b = w.balls[0]; b.vx = 1.0; b.wy = 1/P.R;
  let g = 0; while (!hasEvent(w, 'cushion') && g++ < 20000) PP.step(w);
  check('cushion rebound ratio in 0.6-0.9', () => [-b.vx > 0.6 && -b.vx < 0.9, (-b.vx).toFixed(3)]); }
// 7. draw shot: low hit, full ball, cue ball comes back
{ const c = PP.makeBall(0, 0.6, 0.635), o = PP.makeBall(1, 1.0, 0.635); const w = world({ balls: [c, o] });
  strike(c, { phi: 0, theta: 0, a: 0, b: -0.45, V: 3 }); run(w, 10);
  check('draw: cue ball returns', () => [c.x < 0.9, 'cue ends x=' + c.x.toFixed(3)]); }
// 8. follow
{ const c = PP.makeBall(0, 0.6, 0.635), o = PP.makeBall(1, 1.0, 0.635); const w = world({ balls: [c, o] });
  strike(c, { phi: 0, theta: 0, a: 0, b: 0.4, V: 2 }); run(w, 10);
  check('follow: cue ball continues forward', () => [c.x > 1.1 || !c.on, 'cue x=' + c.x.toFixed(3)]); }
// 9. masse curves
{ const w = soloW(0.5, 0.635); const b = w.balls[0];
  strike(b, { phi: 0, theta: 70*Math.PI/180, a: 0.35, b: 0, V: 2.5 });
  const vy0 = b.vy; let dy = 0;   // the curve before the first rail: where it ends after rails says nothing about the curve
  for (let n = 0; n < 10/PP.H && PP.anyMoving(w) && !hasEvent(w, 'cushion'); n++) { PP.step(w); dy = Math.max(dy, Math.abs(b.y - 0.635)); }
  check('masse: path curves sideways', () => [dy > 0.05, `dy=${dy.toFixed(3)} launch vy=${vy0.toFixed(4)}`]); }
// 11. break: no NaN, energy never grows, balls stay on table or pocketed
{ const board = { balls: [] }; RU.racks.eight(board, { params: P, rng }); const w = world({ balls: board.balls });
  const E = () => w.balls.reduce((s, b) => s + (b.on ? PP.keOf(P, b) : 0), 0);
  strike(w.balls[0], { phi: 0, theta: 0, a: 0, b: 0.05, V: 8 });
  let e0 = E(), grew = false, nan = false, n = 0, prev = e0;
  const t0 = Date.now();
  while (PP.anyMoving(w) && n < 40/PP.H) { PP.step(w); n++; const e = E(); if (e > prev*1.0001 + 1e-9) grew = true; prev = e; if (w.balls.some(b => isNaN(b.x))) { nan = true; break; } }
  const ms = Date.now() - t0;
  const outside = w.balls.filter(b => b.on && (b.x < -P.R || b.y < -P.R || b.x > P.L + P.R || b.y > P.W + P.R)).length;
  let overlaps = 0; for (let i = 0; i < w.balls.length; i++) for (let j = i+1; j < w.balls.length; j++) { const a = w.balls[i], b = w.balls[j]; if (a.on && b.on && Math.hypot(a.x-b.x, a.y-b.y) < 2*P.R - 1e-4) overlaps++; }
  check('break: no NaN', () => [!nan, '']); check('break: energy non-increasing', () => [!grew, 'E0=' + e0.toFixed(3)]);
  check('break: no escapes/overlaps', () => [outside === 0 && overlaps === 0, `outside=${outside} overlaps=${overlaps}`]);
  check('break: settles', () => [!PP.anyMoving(w), `${(n*PP.H).toFixed(1)}s simulated in ${ms}ms, pocketed=${w.balls.filter(b=>!b.on).map(b=>b.id)}`]); }
// 12. pocket: straight into corner
{ const w = soloW(0.5, 0.5); const b = w.balls[0]; const d = Math.hypot(0.5, 0.5); b.vx = -1.5*0.5/d; b.vy = -1.5*0.5/d; run(w, 5);
  check('corner pocket accepts a straight shot', () => [!b.on, `on=${b.on}`]); }
{ const w = soloW(P.L/2, 0.6); const b = w.balls[0]; b.vy = -1.5; run(w, 5); check('side pocket accepts a straight shot', () => [!b.on, `on=${b.on}`]); }
// 13. english changes rebound angle
{ const ang = a => { const w = soloW(0.8, 0.635); const b = w.balls[0]; strike(b, { phi: -Math.PI/2, theta: 0, a, b: 0, V: 1.5 });
    let g = 0; while (!hasEvent(w, 'cushion') && g++ < 20000) PP.step(w); for (let i = 0; i < 800; i++) PP.step(w); return Math.atan2(b.vy, b.vx)*180/Math.PI; };
  const l = ang(-0.4), c0 = ang(0), r = ang(0.4);
  check('side english changes cushion rebound direction', () => [Math.abs(l - r) > 10, `left=${l.toFixed(1)} centre=${c0.toFixed(1)} right=${r.toFixed(1)}`]); }
// 14. rolling: orientation turns exactly distance/R, top of ball moves forward (what the CSS matrix shows)
{ const w = soloW(0.5, 0.635); const b = w.balls[0]; b.vx = 0.4; b.wy = 0.4/P.R; const x0 = b.x;
  for (let i = 0; i < 300; i++) PP.step(w);   // 0.15 s, < half a turn
  const Q = b.Q, ang = Math.acos(Math.max(-1, Math.min(1, (Q[0] + Q[4] + Q[8] - 1)/2))), exp = (b.x - x0)/P.R;
  check('rolling: rotation angle = distance / R', () => [Math.abs(ang - exp) < 1e-3, `${ang.toFixed(4)} vs ${exp.toFixed(4)} rad`]);
  check('rolling: top of ball moves forward (+x)', () => [Q[2] > 0, 'top x=' + Q[2].toFixed(3)]); }
// 15. stun shot: the ball skids first, so it turns less than distance / R until it reaches natural roll
{ const w = soloW(0.5, 0.635); const b = w.balls[0]; strike(b, { phi: 0, theta: 0, a: 0, b: 0, V: 1 });
  let i = 0; while (motion(b) === 'sliding') { PP.step(w); i++; }
  const slide = i*PP.H, exp = 2*Math.hypot(...PP.slipVel(P, { ...b, vx: 1.331, wy: 0 }))/(7*P.muS*P.g);
  check('stun: slide time = 2u0 / 7 mu g', () => [Math.abs(slide - exp) < 2*PP.H, `${slide.toFixed(4)} vs ${exp.toFixed(4)} s`]); }
// 16. Mathavan cushion: rolling ball at 45 deg leaves wider, stun ball narrower; energy always lost; no clamps
{ const go = (roll) => { const b = PP.makeBall(0, 1, 0.3), a = Math.PI/4; b.vx = Math.sin(a); b.vy = -Math.cos(a); if (roll) { b.wx = -b.vy/P.R; b.wy = b.vx/P.R; }
    const w = world({ balls: [b] }); cushion(b, 0, 1); let n = 0; while (motion(b) === 'sliding' && n++ < 4000) PP.step(w);
    return Math.atan2(b.vx, b.vy)*180/Math.PI; };
  const r = go(true), s0 = go(false);
  check('cushion: rolling 45° rebounds wider than 45°', () => [r > 45, r.toFixed(1) + '°']);
  check('cushion: stun 45° rebounds narrower than 45°', () => [s0 < 45, s0.toFixed(1) + '°']); }
// rail restitution by approach speed, fitted to OpenBilliards' measured 9 ft rail (record-tier anchor, 2026-07-11): pure-roll
// arrivals at 0.48-0.85 m/s come off at 0.645 (sd 0.032); sliding arrivals at 2.5-3.2 m/s at 0.784 (sd 0.057). Speeds are at the rail.
{ const reb = (/** @type {any} */ Pm, v, roll) => { const w = PP.createWorld({ params: Pm, balls: [PP.makeBall(0, P.L - P.R - 0.005, P.W/2)] }), b = w.balls[0];
    b.vx = v; if (roll) b.wy = v/P.R; while (!hasEvent(w, 'cushion')) PP.step(w); for (let i = 0; i < 4; i++) PP.step(w); return -b.vx/v; };
  const roll = [0.48, 0.66, 0.85].map(v => reb(P, v, true)), slide = [2.5, 2.9, 3.2].map(v => reb(P, v, false));
  const flat = { ...P, eCushSlow: P.eCushM }, rollFlat = [0.48, 0.66, 0.85].map(v => reb(flat, v, true));
  check('rail: rolling arrivals at 0.48-0.85 m/s come off at the measured 0.645 +- 0.04', () => [roll.every(e => Math.abs(e - 0.645) <= 0.04), roll.map(e => e.toFixed(3)).join(' ')]);
  check('rail: sliding arrivals at 2.5-3.2 m/s come off at the measured 0.784 +- 0.06', () => [slide.every(e => Math.abs(e - 0.784) <= 0.06), slide.map(e => e.toFixed(3)).join(' ')]);
  check('rail (control): with one restitution for all speeds the slow rolling rebound misses the measurement', () => [rollFlat.every(e => e - 0.645 > 0.1), rollFlat.map(e => e.toFixed(3)).join(' ')]);
  // issue #15: the slow loss is a normal-restitution loss, so a slow rolling ball keeps its speed along the rail as a fast one
  // does (OpenBilliards' slow 30 deg cell: 0.64 of the tangential speed, read off the rolling path; 0.45 before)
  const tan = (/** @type {any} */ Pm) => { const b = PP.makeBall(0, 1, P.R), a = 30*Math.PI/180, v = 0.7; b.vx = v*Math.sin(a); b.vy = -v*Math.cos(a); b.wx = -b.vy/P.R; b.wy = b.vx/P.R;
    PP.resolveCushion(Pm, b, 0, 1); return b.vx/(v*Math.sin(a)); };
  check('rail: the slow-speed loss leaves the speed along the rail as a fast hit has it', () => [Math.abs(tan(P) - tan(flat)) < 1e-12 && tan(P) > 0.55, tan(P).toFixed(3)]); }
// jump shots: an elevated cue drives the ball into the slate, which throws it up at eSlate*jumpKeep times the downward
// speed on the stroke (eSlate alone on a later landing; Alciatore: ball-table restitution 0.5-0.7); in the air it passes over a ball it would otherwise hit
{ const shot = (/** @type {any} */ Pm, th) => { const c = PP.makeBall(0, 0.5, 0.635), o = PP.makeBall(1, 0.75, 0.635), w = PP.createWorld({ params: Pm, balls: [c, o] });
    PP.strike(Pm, c, { phi: 0, theta: th*Math.PI/180, a: 0, b: 0, V: 5.5 }); let zMax = 0;   // 5.5 of the 6 m/s a normal stroke can reach
    for (let n = 0; n < 6000 && PP.anyMoving(w) && !hasEvent(w, 'ball') && c.x < o.x + 0.1; n++) { PP.step(w); zMax = Math.max(zMax, c.z); }   // until it is past the blocker
    return { hit: hasEvent(w, 'ball'), zMax, c }; };
  const level = shot(P, 0), jump = shot(P, 45), dead = shot({ ...P, eSlate: 0 }, 45);
  check('jump: a level stroke hits the ball in the way', () => [level.hit && level.zMax === 0, `${level.hit}`]);
  check('jump: a firm 45° stroke clears it (bottom above 2R over the blocker)', () => [!jump.hit && jump.zMax > 2*P.R, `top of flight ${(jump.zMax*1000).toFixed(0)} mm`]);
  check('jump (control): with a dead slate the same stroke hits it', () => [dead.hit, `top of flight ${(dead.zMax*1000).toFixed(0)} mm`]);
  const b = PP.makeBall(0, 1, 0.6), w = PP.createWorld({ balls: [b] }); b.vz = 1; b.vx = 0.5; let bounces = 0, up = true;
  for (let n = 0; n < 20000 && PP.isAirborne(b); n++) { const was = b.vz; PP.step(w); if (was < 0 && b.vz > 0) bounces++; }
  check('jump: landings bounce at eSlate and settle onto the cloth', () => [!PP.isAirborne(b) && bounces >= 2 && b.z === 0, `${bounces} bounces`]);
  const E0 = PP.keOf(P, b), b2 = PP.makeBall(0, 1, 0.6); b2.vz = -2; b2.vx = 1; b2.wy = -30; const e0 = PP.keOf(P, b2); PP.slateBounce(P, b2, 2); b2.vz = b2.vz;
  { const b = PP.makeBall(0, 1, 0.6), w = PP.createWorld({ balls: [b] }); b.z = 1e-6; b.vz = -0.01; b.vx = 2; PP.step(w);   // lands at once, slip 2 m/s
    check('jump: a ball that lands sliding is still sliding after that step (it was snapped to rolling)', () => [PP.motionState(P, b) === 'sliding', PP.motionState(P, b)]); }
  check('jump: a slate bounce never adds energy', () => [PP.keOf(P, b2) <= e0 + 1e-12, `${PP.keOf(P, b2).toFixed(4)} <= ${e0.toFixed(4)} J`]); }
// a playing cue is still on the ball while the slate throws it back up (issue #11): the struck ball keeps jumpKeep of
// a free rebound, a landing later bounces at the full eSlate. These pin how jumpKeep is applied; the jump cue's value is checked below
{ const P1 = { ...P, jumpKeep: 1 }, at = (/** @type {any} */ Pm) => { const b = PP.makeBall(0, 0.5, 0.635); PP.strike(Pm, b, { phi: 0, theta: 45*Math.PI/180, a: 0, b: 0, V: 4 }); return b; };
  const kept = at(P), free = at(P1);
  check('jump: the struck ball leaves the slate at jumpKeep of a free rebound', () => [P.jumpKeep < 1 && Math.abs(kept.vz - P.jumpKeep*free.vz) < 1e-12, `${kept.vz.toFixed(3)} vs ${free.vz.toFixed(3)} m/s`]);
  check('jump: a level stroke and a miscue at 10° both stay continuous (no jump at level, a small one at 10°)', () => { const m = PP.makeBall(0, 0.5, 0.635); PP.strike(P, m, { phi: 0, theta: 10*Math.PI/180, a: 0.6, b: 0, V: 4 }); const l = PP.makeBall(0, 0.5, 0.635); PP.strike(P, l, { phi: 0, theta: 0, a: 0.6, b: 0, V: 4 }); return [l.vz === 0 && m.vz >= 0 && m.vz < 0.3 && Math.hypot(m.vx, m.vy) <= Math.hypot(l.vx, l.vy) + 1e-9, `${m.vz.toFixed(3)} m/s up`]; }); }
// a ball in the air meets another on a tilted line of centres (issue #16): the impulse along it has a vertical part, the
// lower ball is pushed into the slate and thrown up by it (eSlate, Alciatore 0.5-0.7), and an object ball can leave
// the table. Newton's restitution along the 3D line of centres; the lifted heights are not measured (inferred)
// PJ: these pin contacts at given heights, so the launch is held at the jumpKeep they were set up with, whatever a cue keeps
{ const PJ = { ...P, jumpKeep: 0.6 }, jumpAt = (/** @type {'st' | 'ev'} */ solver, /** @type {number} */ ox, /** @type {number} */ th, /** @type {number} */ V, /** @type {any} */ Pm = PJ) => {
    const c = PP.makeBall(0, 0.5, 0.635), o = PP.makeBall(1, ox, 0.635), w = PP.createWorld({ params: Pm, balls: [c, o] });
    PP.strike(Pm, c, { phi: 0, theta: th*Math.PI/180, a: 0, b: 0, V }); let zMax = 0;
    for (let n = 0; n < 20000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w); zMax = Math.max(zMax, o.z); }
    return { zMax, o, offs: w.events.filter(e => e.type === 'off' && e.ids[0] === 1).length, events: w.events };
  };
  const st = jumpAt('st', 0.8, 30, 6), ev = jumpAt('ev', 0.8, 30, 6);
  check('airborne contact: a jumped cue ball landing on an object ball lifts it, and both solvers agree within 1 mm', () => [st.zMax > 0.03 && Math.abs(st.zMax - ev.zMax) < 0.001, `peak ${(st.zMax*1000).toFixed(1)} / ${(ev.zMax*1000).toFixed(1)} mm`]);
  const JC = PP.withCueBuild(P, /** @type {any} */ (CUE_BUILDS['jmp-predator'])), sj = jumpAt('st', 0.8, 28, 5, JC), ej = jumpAt('ev', 0.8, 28, 5, JC);
  check('airborne contact: the same with the jump cue as the game ships it', () => [sj.zMax > 0.03 && Math.abs(sj.zMax - ej.zMax) < 0.001, `peak ${(sj.zMax*1000).toFixed(1)} / ${(ej.zMax*1000).toFixed(1)} mm`]);
  const so = jumpAt('st', 2.4, 45, 6), eo = jumpAt('ev', 2.4, 45, 6);
  check('airborne contact: an object ball near the foot rail struck from above leaves the table, in both solvers', () => [so.offs === 1 && eo.offs === 1 && !so.o.on && !eo.o.on, `${so.offs} ${eo.offs}`]);
  const rec = RU.shotRecord(eo.events, /** @type {any} */ ({ brk: false }), { ball: null, pocket: null, push: false, lowestBefore: 1, legalBefore: [1] });
  check('airborne contact: the played shot\'s record lists the object ball off the table, so the rules call it a foul', () => [JSON.stringify(rec.jumped) === '[1]', JSON.stringify(rec.jumped)]);
  // one tilted impact, frictionless: horizontal momentum is kept, the lower ball is thrown up at eSlate of its push
  // down, and no energy is added
  const P0 = { ...P, muBall: /** @type {[number, number, number]} */ ([0, 0, 0]), muS: 0 }, a = PP.makeBall(0, 0.5, 0.6), b = PP.makeBall(1, 0.5 + Math.sqrt(3)*P.R, 0.6);
  a.z = P.R; a.vx = 2; a.vz = -0.5;   // the line of centres tilts 30 deg down toward b
  const e0 = PP.keOf(P0, a) + PP.keOf(P0, b), px0 = a.vx + b.vx;
  PP.resolveBallBall(P0, a, b);
  const nx = Math.sqrt(3)/2, nz = -0.5, vn = 2*nx + 0.5*0.5, down = (1 + P0.eBall)/2*vn*(-nz);
  check('airborne contact: a tilted impact keeps horizontal momentum, throws the lower ball up at eSlate of its push down, adds no energy', () => [Math.abs(a.vx + b.vx - px0) < 1e-12 && Math.abs(b.vz - P0.eSlate*down) < 1e-12 && PP.keOf(P0, a) + PP.keOf(P0, b) <= e0 + 1e-12, `vz ${b.vz.toFixed(4)} vs ${(P0.eSlate*down).toFixed(4)}`]);
  // a ball cannot ride another (review of PR 43): one dropped dead centre on a resting ball falls off in a few hops in
  // both solvers, never sinking into it; and a ball in the air above two frozen balls is not pulled into their cluster
  const drop = (/** @type {'st' | 'ev'} */ solver, /** @type {number} */ off) => {
    const a = PP.makeBall(0, 1 + off, 0.6), b = PP.makeBall(1, 1, 0.6); a.z = 2*P.R + 0.05;
    const w = PP.createWorld({ params: P, balls: [a, b] }); let pen = 0;
    for (let n = 0; n < 20000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w); pen = Math.max(pen, 2*P.R - Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)); }
    return { moving: PP.anyMoving(w), hits: w.events.filter(e => e.type === 'ball').length, pen };
  };
  const drops = [drop('st', 0), drop('ev', 0), drop('st', 1e-4), drop('ev', 1e-4)];
  check('airborne contact: a ball dropped on another falls off it in a few hops, never sinking in, in both solvers', () => [drops.every(d => !d.moving && d.hits < 20 && d.pen < 1e-5), JSON.stringify(drops)]);
  const E = (/** @type {any} */ w) => w.balls.reduce((/** @type {number} */ t, /** @type {any} */ x) => t + (x.on ? PP.keOf(P, x) + P.m*P.g*x.z : 0), 0);
  const cl = ['st', 'ev'].map(solver => {
    const c = PP.makeBall(0, 0.3, 0.635), o = PP.makeBall(1, 0.36802, 0.65111), q = PP.makeBall(2, 0.36802 + 2*P.R + 1e-5, 0.65111), w = PP.createWorld({ params: P, balls: [c, o, q] });
    PP.strike(P, c, { phi: 0, theta: 78.57*Math.PI/180, a: 0, b: 0.038, V: 2.131 }); const e0 = E(w); let most = e0;
    for (let n = 0; n < 20000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w); most = Math.max(most, E(w)); }
    return most - e0;
  });
  check('airborne contact: a ball landing on two frozen balls adds no energy (it is not solved as part of their cluster)', () => [cl.every(g => g < 1e-3), cl.map(g => g.toExponential(2)).join(' ')]);
  // the riding floors are for a ball sitting on top, not for a ball flying over one or a hopping cue ball (second review
  // of PR 43): a 40 deg, 6 m/s jump that clips the top of a ball 21 cm away keeps going in both solvers (it was turned
  // back to -0.14 m/s), and a thin cut by a cue ball 3.8 mm up kicks nothing extra, so horizontal momentum is kept
  const graze = ['st', 'ev'].map(solver => {
    const c = PP.makeBall(0, 0.5, 0.635), o = PP.makeBall(1, 0.712, 0.635), w = PP.createWorld({ params: PJ, balls: [c, o] });
    PP.strike(PJ, c, { phi: 0, theta: 40*Math.PI/180, a: 0, b: 0, V: 6 }); let vx = NaN;
    for (let n = 0; n < 20000 && PP.anyMoving(w) && isNaN(vx); n++) { const k = w.events.length; if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w); if (w.events.slice(k).some(e => e.type === 'ball')) vx = c.vx; }
    return vx;
  });
  check('airborne contact: a jump shot clipping the top of a ball keeps going (it is not turned back as if riding)', () => [graze.every(v => v > 4), graze.map(v => v.toFixed(3)).join(' ')]);
  const hz = 0.0038, hh = Math.sqrt(4*P.R*P.R - hz*hz), ca = 87*Math.PI/180, h1 = PP.makeBall(0, 0.5, 0.6), h2 = PP.makeBall(1, 0.5 + hh*Math.cos(ca), 0.6 + hh*Math.sin(ca));
  h1.z = hz; h1.vx = 2; h1.vz = 0.02; const hp = [h1.vx + h2.vx, h1.vy + h2.vy];
  PP.resolveBallBall(P0, h1, h2);
  check('airborne contact: a thin cut by a hopping cue ball kicks nothing extra (horizontal momentum kept)', () => [Math.abs(h1.vx + h2.vx - hp[0]) < 1e-12 && Math.abs(h1.vy + h2.vy - hp[1]) < 1e-12, `${(h1.vx + h2.vx).toFixed(6)} ${(h1.vy + h2.vy).toFixed(6)}`]);
  const l1 = PP.makeBall(0, 0.5, 0.6), l2 = PP.makeBall(1, 0.5 + 2*P.R, 0.6); l1.vx = 2; PP.resolveBallBall(P, l1, l2);
  check('airborne contact (control): a level contact on the cloth still moves nothing up or down', () => [l1.vz === 0 && l2.vz === 0 && l1.z === 0 && l2.z === 0, `${l1.vz} ${l2.vz}`]); }
// a ball at rest against a rail with a speed into it left over from rounding (issue #44: vy = -1.9e-28 m/s) stops: it
// is not a hit, logs no cushion event, and the solvers do not spin on it (they froze the whole table before)
{ const rest = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 0.9999934729685686, 0.02857447127323373), w = PP.createWorld({ params: P, balls: [b] });
    Object.assign(b, { vx: -1.5495174761962534e-12, vy: -1.897611617446627e-28, wx: 1.498053831161978e-32, wy: -1.2232537840338793e-16, wz: -2.056060647094037e-11 });
    let n = 0; for (; n < 2000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w); }
    return { n, rail: w.events.filter(e => e.type === 'cushion').length, moving: PP.anyMoving(w) };
  });
  check('rail: a ball resting against a rail with a rounding-sized speed into it stops, with no cushion event, in both solvers', () => [rest.every(r => !r.moving && r.n < 50 && r.rail === 0), JSON.stringify(rest)]);
  // the same on an angled jaw facing (review of PR 45): a ball running along it at 1 m/s has a rounding residue of
  // 5.6e-17 m/s into it that zeroing cannot remove, so only the searches' closing-speed floor stops the spin; it rolls on
  const facing = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 0.008201729218815419, 1.2250934539169105), w = PP.createWorld({ params: P, balls: [b] });
    Object.assign(b, { vx: 0.6253599396570486, vy: -0.8004242218728069, wx: 28.011346347254836, wy: 21.884862280211674 });
    const x0 = b.x, y0 = b.y; for (let n = 0; n < 400; n++) { if (solver === 'ev') PP.advance(w, 0.0005); else PP.step(w); }
    return Math.hypot(b.x - x0, b.y - y0);
  });
  check('rail: a ball running along a jaw facing with a rounding residue into it keeps rolling (no freeze), in both solvers', () => [facing.every(d => d > 0.1), facing.map(d => d.toFixed(3)).join(' ')]);
  // a ball at rest touching a rail with spin into it (wx = 30): the event solver let it roll 15 mm into the rail before
  // its first contact, because it only looked for a contact that was already closing; both now keep it out
  const spun = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 1, P.R), w = PP.createWorld({ params: P, balls: [b] }); b.wx = 30; let deep = 0;
    for (let n = 0; n < 400 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.0005); else PP.step(w); deep = Math.max(deep, P.R - b.y); }
    return { deep, n: w.events.length, moving: PP.anyMoving(w) };
  });
  check('rail: a ball touching a rail with spin into it stays out of the rail in both solvers', () => [spun.every(r => r.deep < 1e-5 && r.n < 50 && !r.moving), JSON.stringify(spun)]);
  // second review of PR 45: a ball a hair into the rail (as the stepper leaves it) with spin into it, and a ball touching
  // a jaw point with spin into it, stay out in both solvers; the event solver sank them 33 mm and 32 mm
  const hair = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 1, P.R - 1e-7), w = PP.createWorld({ params: P, balls: [b] }); b.wx = 60; let deep = 0;
    for (let n = 0; n < 400 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.0005); else PP.step(w); deep = Math.max(deep, P.R - b.y); }
    return deep;
  });
  check('rail: a ball a hair into a rail with spin into it stays out in both solvers', () => [hair.every(d => d < 1e-5), hair.map(d => d.toExponential(1)).join(' ')]);
  const jp = PP.buildTable(P).points[0], rrj = P.R + jp.r, ja = 20*Math.PI/180, jn = [-Math.sin(ja), Math.cos(ja)];
  const jaw = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, jp.x + jn[0]*rrj, jp.y + jn[1]*rrj), w = PP.createWorld({ params: P, balls: [b] }); b.wx = jn[1]*60; b.wy = -jn[0]*60; let deep = 0;
    for (let n = 0; n < 4000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w); deep = Math.max(deep, rrj - Math.hypot(b.x - jp.x, b.y - jp.y)); }
    return deep;
  });
  check('rail: a ball touching a jaw point with spin into it stays out in both solvers', () => [jaw.every(d => d < 1e-5), jaw.map(d => d.toExponential(1)).join(' ')]);
  // a ball leaving the rail with spin that brings it back meets the rail when it comes back, not at the top of its
  // excursion (the event solver logged a rail contact 23 mm out, in one long call)
  const back = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 1, P.R), w = PP.createWorld({ params: P, balls: [b] }); b.vy = 0.3; b.wx = 100;
    if (solver === 'ev') PP.advance(w, 0.5); else for (let n = 0; n < 1000; n++) PP.step(w);
    return w.events.length ? w.events[0].t : NaN;
  });
  check('rail: a ball that leaves a rail and is spun back meets it when it returns, in both solvers', () => [Math.abs(back[0] - back[1]) < 1e-3 && back[0] > 0.2, back.map(t => t.toFixed(4)).join(' ')]);
  // third review of PR 45: a ball touching a jaw point and turning in at first, but clear of it a moment later, logs no
  // contact in one long call (the AI and the preview make those); it logged one 2 cm clear
  {
    const one = PP.makeBall(1, 1.3242007302076222, 0.025118005741844154), w1 = PP.createWorld({ params: P, balls: [one] });
    Object.assign(one, { vx: -9.057797894687532e-10, vy: -4.2374989438339833e-10, wx: -40.71933984155198, wy: 89.167538681271 }); PP.advance(w1, 3);
    check('rail: a ball turning off a jaw point logs no contact once clear of it, in one long call', () => [w1.events.every(e => e.type !== 'jaw' || e.t < 0.01), w1.events.map(e => `${e.type}@${e.t.toFixed(4)}`).join(' ')]); }
  // the backstop: resolveCushion answers a speed into the rail under V_TOUCH with null and stops it moving in
  { const b = PP.makeBall(1, 1, P.R); b.vx = 0.5; b.vy = -5e-7; const r = PP.resolveCushion(P, b, 0, 1);
    check('rail: resolveCushion takes a speed into the rail under 1 um/s as a touch (null, that speed set to zero)', () => [r === null && b.vy === 0 && b.vx === 0.5, `${r} ${b.vy}`]); }
  // issue #46: a ball a micron into a rail at its end, on the jaw's nose, whose spin turns it in later and carries it
  // onto the rail; the event solver sank it 0.46 mm (no search came while it turned in), the stepper 1 um
  const nose = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 0.08803708084085154, 0.028574), w = PP.createWorld({ params: P, balls: [b] }), T = PP.buildTable(P);
    Object.assign(b, { vx: -0.05, vy: 1e-5, wx: 10, wy: 52.603954588994384, wz: -27.060204036533833 }); let deep = 0;
    for (let n = 0; n < 2000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w);
      deep = Math.max(deep, P.R - b.y, ...T.points.map(p => P.R + p.r - Math.hypot(b.x - p.x, b.y - p.y))); }
    return deep;
  });
  check('rail: a ball on a jaw nose turned in by its spin and carried onto the rail stays out in both solvers (issue #46)', () => [nose.every(d => d < 1e-5), nose.map(d => d.toExponential(1)).join(' ')]);
  // review of PR 47: a ball touching a jaw point and turning in only slowly at the search (contact predicted 124 ms on,
  // past the search's end) must still be looked at again; it sank 66 um, the stepper 14 um
  const slowIn = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 1.2002851276692779, 1.2414340001825799), w = PP.createWorld({ params: P, balls: [b] }), T = PP.buildTable(P);
    Object.assign(b, { vx: 0.04999999975, vy: -0.000004999999991663054, wx: -71.30142557434738, wy: -10.491497721523046, wz: -98.94938226789236 }); let deep = 0;
    for (let n = 0; n < 2000 && PP.anyMoving(w); n++) { if (solver === 'ev') PP.advance(w, 0.002); else PP.step(w);
      deep = Math.max(deep, b.y - (P.W - P.R), ...T.points.map(p => P.R + p.r - Math.hypot(b.x - p.x, b.y - p.y))); }
    return deep;
  });
  check('rail: a ball turning slowly into a jaw point is looked at again before it sinks no deeper than the stepper', () => [slowIn[1] < slowIn[0] + 5e-6 && slowIn[1] < 3e-5, slowIn.map(d => d.toExponential(1)).join(' ')]);
  // control: a slow real hit just above the floor is still a rail contact, in both solvers
  const slow = ['st', 'ev'].map(solver => {
    const b = PP.makeBall(1, 1, P.R), w = PP.createWorld({ params: P, balls: [b] }); b.vy = -1e-5;
    if (solver === 'ev') PP.advance(w, 0.0005); else PP.step(w);
    return w.events.some(e => e.type === 'cushion');
  });
  check('rail (control): a ball touching the rail and closing at 10 um/s still logs a rail contact, in both solvers', () => [slow.every(Boolean), String(slow)]); }
// squirt direction: right english (a > 0) deflects the ball LEFT of the aim line (Alciatore TP A-31); size matches OpenBilliards' TP A-31 eq 13 kernel (2.150 deg at a = 0.375, ratio 20)
{ const w = soloW(0.5, 0.635), b = w.balls[0]; const r = strike(b, { phi: 0, theta: 0, a: 0.375, b: 0, V: 2 });
  check('squirt: right english deflects the ball left (+y for a +x shot)', () => [b.vy > 0 && r.squirtDeg > 0, `vy=${b.vy.toFixed(4)} squirt=${r.squirtDeg.toFixed(3)} deg`]);
  const sq = Math.atan((2.5*0.375*Math.sqrt(1-0.375**2)) / (1 + 20 + 2.5*(1-0.375**2)))*180/Math.PI;
  check('squirt formula = OpenBilliards kernel at ratio 20', () => [Math.abs(sq - 2.150) < 0.002, sq.toFixed(4) + ' deg']); }
// lengthwise kick with sidespin: 1/3 and 2/3 english shift the return 1 and 2 diamonds (Dr Dave; OpenBilliards kick.json, +-0.3)
for (const [a, want] of [[0.5/3, 1], [1/3, 2]]) {
  const b = PP.makeBall(0, P.L/2 - 1.2, P.W/2 + 0.45), w = world({ balls: [b] });
  strike(b, { phi: 0, theta: 0, a, b: 0, V: 2*2/(1 + P.m/0.567)/((1+P.eTip)/(1 + P.m/P.cueM)) });
  let hits = 0; while (PP.anyMoving(w) && hits < 2) { const n0 = w.events.length; PP.step(w); hits += w.events.slice(n0).filter(e => e.type === 'cushion').length; }
  const d = (P.W/2 + 0.45 - b.y)/(P.L/8);
  check(`kick with ${want}/3 english shifts ~${want} diamond(s)`, () => [Math.abs(d - want) <= 0.3, d.toFixed(2) + ' diamonds']); }
// WPA lag: firm centre-ball lag travels 4-4.5 table lengths (OpenBilliards lag.json: cue 4.5 m/s, 0.567 kg cue, tip COR 1)
{ const w = soloW(P.L/4, P.W/2), b = w.balls[0]; strike(b, { phi: 0, theta: 0, a: 0, b: 0, V: 4.5*2/(1 + P.m/0.567)/((1+P.eTip)/(1 + P.m/P.cueM)) });
  let path = 0, px = b.x, py = b.y; while (PP.anyMoving(w)) { PP.step(w); path += Math.hypot(b.x-px, b.y-py); px = b.x; py = b.y; }
  check('WPA lag 4-4.5 table lengths', () => [path/P.L >= 4 && path/P.L <= 4.5, (path/P.L).toFixed(2)]); }
// reverse english bites at the rail: a rolling ball at 45 deg with reverse side spin comes off narrower and
// slower than with none (rail grip rises with slip along the nose, muCushSlip); plain and running english
// keep Mathavan's fit. Negative control: with the grip off, reverse english barely changes the angle.
{ const hit = (/** @type {typeof P} */ Q, /** @type {number} */ side) => { const v = 1.5, a = Math.PI/4, b = PP.makeBall(0, 1, P.R);
    b.vx = v*Math.sin(a); b.vy = -v*Math.cos(a); b.wx = -b.vy/P.R; b.wy = b.vx/P.R; b.wz = side*1.25*v/P.R;  // wz > 0: reverse; 1.25 v/R = full english (a = 0.5) at the strike
    PP.resolveCushion(Q, b, 0, 1); return { deg: Math.atan2(b.vx, b.vy)*180/Math.PI, v: Math.hypot(b.vx, b.vy) }; };
  const off = { ...P, muCushSlip: 0 };
  const none = hit(P, 0), rev = hit(P, 1), run_ = hit(P, -1), noneOff = hit(off, 0), revOff = hit(off, 1), runOff = hit(off, -1);
  check('rail grip: reverse english at 45° comes off >= 5° narrower than no spin', () => [none.deg - rev.deg >= 5, `${rev.deg.toFixed(1)}° vs ${none.deg.toFixed(1)}°`]);
  check('rail grip: reverse english at 45° leaves slower than no spin', () => [rev.v < none.v, `${rev.v.toFixed(3)} vs ${none.v.toFixed(3)} m/s`]);
  check('rail grip: no spin and running english unchanged by the grip', () => [Math.abs(none.deg - noneOff.deg) < 0.5 && Math.abs(run_.deg - runOff.deg) < 0.5, `${none.deg.toFixed(2)}/${noneOff.deg.toFixed(2)}°, ${run_.deg.toFixed(2)}/${runOff.deg.toFixed(2)}°`]);
  check('rail grip negative control: without it reverse english changes the angle < 3°', () => [Math.abs(none.deg - revOff.deg) < 3, `${revOff.deg.toFixed(1)}° vs ${noneOff.deg.toFixed(1)}°`]); }
// frozen clusters (compliant contact phase)
{ // side break, square-ish hit from below the long string: the 1 rebounds off the 2nd row toward the side pocket on the far side
  // (Dr Dave, BD March 2018 break feature: a square hit from the side sends the 1 toward the side pocket)
  const board = { balls: [] }; RU.racks.nine(board, { params: P, rng }); const w = world({ balls: board.balls });
  const c = w.balls.find(b => b.id === 0), one = w.balls.find(b => b.id === 1);
  c.x = P.L/4; c.y = P.W/2 - 0.073; c.on = true;
  strike(c, { phi: Math.atan2(one.y - 0.024 - c.y, one.x - 0.049 - c.x), theta: 0, a: 0, b: 0, V: 4 });
  let n = 0, hit = null, dir = null; while (PP.anyMoving(w) && n < 20/PP.H) { PP.step(w); n++; if (hit == null && hasEvent(w, 'ball')) hit = n; if (hit != null && n === hit + 40) dir = Math.atan2(one.vy, one.vx)*180/Math.PI; }
  check('side break: the 1 leaves the rack toward the far side pocket (120-150 deg)', () => [dir > 120 && dir < 150, dir.toFixed(1) + ' deg']); }
{ // Newton's cradle: a ball into two frozen balls in a line -> the far ball leaves, the others nearly stop
  const a = PP.makeBall(0, 1.2 - 2*P.R - 0.001, 0.635), b = PP.makeBall(1, 1.2, 0.635), c = PP.makeBall(2, 1.2 + 2*P.R + 2e-5, 0.635); const w = world({ balls: [a, b, c] });
  a.vx = 1.5; const E0 = 0.5*P.m*1.5*1.5; while (!hasEvent(w, 'ball')) PP.step(w);
  const E1 = w.balls.reduce((s, q) => s + PP.keOf(P, q), 0);
  check("frozen line: far ball takes the speed (Newton's cradle)", () => [c.vx > 1.3 && Math.abs(a.vx) < 0.2 && Math.abs(b.vx) < 0.2, `v = ${a.vx.toFixed(3)}, ${b.vx.toFixed(3)}, ${c.vx.toFixed(3)}`]);
  check('frozen cluster never gains energy', () => [E1 <= E0*(1 + 1e-6), (E1/E0).toFixed(4)]); }
// spin scales with stroke speed: the spin/speed ratio depends only on tip offset (TP A-30), max 1.25 at the 0.5 R limit,
// and a miscue (tip past the limit) never gives more spin per speed than a legal stroke
{ const ratio = (V, a) => { const b = PP.makeBall(0, 0.5, 0.635); strike(b, { phi: 0, theta: 0, a, b: 0, V }); return Math.abs(b.wz)*P.R/Math.hypot(b.vx, b.vy); };
  check('spin/speed ratio independent of stroke speed', () => [Math.abs(ratio(0.5, 0.5) - ratio(10, 0.5)) < 1e-9, ratio(0.5, 0.5).toFixed(3) + ' at 0.5 and 10 m/s']);
  check('max legal spin ratio 1.25', () => [Math.abs(ratio(2, 0.5) - 1.25) < 1e-6, ratio(2, 0.5).toFixed(3)]);
  check('miscue gives less spin per speed than the legal max', () => [ratio(2, 0.62) <= 1.25, ratio(2, 0.62).toFixed(3)]); }
// banks (OpenBilliards banking_systems.json): cushion friction shortens the rebound; a fast stun bank comes off short
// (TP B.27 rail-groove system, path tan ratio ~0.83); a slow rolling bank comes off long (2-to-1 system, ~1.26 at ~12 deg)
{ const bank = (thDeg, v, roll) => { const th = thDeg*Math.PI/180, b = PP.makeBall(0, 0.8, P.W - P.R - 0.05); const w = world({ balls: [b] });
    b.vx = v*Math.sin(th); b.vy = v*Math.cos(th); if (roll) { b.wx = -b.vy/P.R; b.wy = b.vx/P.R; }
    while (!hasEvent(w, 'cushion')) PP.step(w);
    const out0 = Math.atan2(b.vx, -b.vy), x0 = b.x, y0 = b.y; while (PP.anyMoving(w) && b.y > P.W - 0.6) PP.step(w);
    return [Math.tan(out0)/Math.tan(th), (b.x - x0)/(y0 - b.y)/Math.tan(th)]; };
  const fast = bank(35, 3, false), slow = bank(12.4, 1, true);
  check('fast stun bank comes off short (TP B.27 path tan ratio 0.83 +- 0.06)', () => [Math.abs(fast[1] - 0.83) <= 0.06, fast[1].toFixed(2)]);
  check('slow rolling bank comes off long (2-to-1 system, 1.26 +- 0.1)', () => [Math.abs(slow[1] - 1.26) <= 0.1, slow[1].toFixed(2)]);
  // the slow rolling one only just: its slow loss is in the normal rebound (issue #15), which lengthens it (TP 6.3)
  check('a fast bank leaves the rail short of a mirror bounce, a slow rolling one near it', () => [fast[0] < 0.9 && slow[0] < 1, `${fast[0].toFixed(2)}, ${slow[0].toFixed(2)}`]); }
// last: the cushion energy guard was never needed anywhere above
{ const clamps = directClamps + worlds.reduce((s, w) => s + w.stats.cushionClamps, 0);
  check('cushion: energy guard never needed', () => [clamps === 0, `clamps=${clamps} over ${worlds.length} worlds`]); }
// cue shafts: squirt at R/2 matches Alciatore's measurements (standard 2.5, Predator Z 1.8 deg); 'none' turns it off
{ const sqAt = (/** @type {import('../src/contracts').CueKey} */ k) => PP.strike(PP.withCue(P, k), PP.makeBall(0, 0.5, 0.635), { phi: 0, theta: 0, a: 0.5, b: 0, V: 2 }).squirtDeg;
  const xld = sqAt('xld'), ld = sqAt('ld'), std = sqAt('standard'), none = sqAt('none');
  check('cue shafts: lowest 0.8, low-deflection 1.8, standard 2.5 +- 0.1 deg, none 0 at R/2', () => [Math.abs(xld - 0.8) < 0.01 && Math.abs(ld - 1.8) < 0.01 && Math.abs(std - 2.5) <= 0.1 && none === 0 && P.cue === 'standard', `${ld.toFixed(3)} ${std.toFixed(3)} ${none}`]); }
// the cue rack's shafts and tips (src/physics/params.js CUES, TIPS)
{ const sqAt = (/** @type {import('../src/contracts').CueKey} */ k) => PP.strike(PP.withCue(P, k), PP.makeBall(0, 0.5, 0.635), { phi: 0, theta: 0, a: 0.4, b: 0, V: 2 }).squirtDeg;
  check('cue shafts: shot links store a shaft by index, so the order is pinned (append only)', () => [Object.keys(PP.CUES).join() === 'xld,ld,standard,none,kielwood,ash,birch,hickory,locust,purpleheart,carbon', Object.keys(PP.CUES).join()]);
  const byDensity = ['kielwood', 'ash', 'birch', 'standard', 'locust', 'hickory', 'purpleheart'].map(k => sqAt(/** @type {any} */ (k)));
  check('cue shafts: squirt rises with the wood\'s density (kielwood < ash < birch < maple < locust < hickory < purpleheart)', () => [byDensity.every((v, i) => i === 0 || v > byDensity[i - 1]), byDensity.map(v => v.toFixed(2)).join(' ')]);
  check('cue shafts: every shaft says whether its endmass is known or inferred', () => [Object.values(PP.CUES).every(c => /^(known|inferred|a practice aid)/.test(c.basis)), '']);
  check('cue shafts: carbon is set level with low-deflection maple (inferred from a second-hand report)', () => [Math.abs(sqAt('carbon') - sqAt('ld')) < 1e-12, sqAt('carbon').toFixed(3)]);
  const T = PP.TIPS, leather = [T.supersoft, T.soft, T.medium, T.hard];
  check('cue tips: leather restitution inside Alciatore and Jewett\'s 0.71-0.75, rising with hardness; phenolic inside 0.81-0.87', () => [leather.every((t, i) => t.eTip >= 0.71 && t.eTip <= 0.75 && (i === 0 || t.eTip > leather[i - 1].eTip)) && T.phenolic.eTip >= 0.81 && T.phenolic.eTip <= 0.87, leather.map(t => t.eTip).join(' ')]);
  check('cue tips: leather grips to R/2; phenolic miscues sooner', () => [leather.every(t => t.miscue === 0.5) && T.phenolic.miscue < 0.5, String(T.phenolic.miscue)]);
  check('cue tips: the hard tip is the engine default (golden runs unchanged)', () => [P.tip === 'hard' && P.eTip === T.hard.eTip && P.miscue === T.hard.miscue, `${P.eTip} ${P.miscue}`]);
  const at = (/** @type {import('../src/contracts').TipKey} */ tip) => { const Pm = PP.withCueBuild(P, { shaft: 'standard', tip, oz: 19, jumpKeep: 0.6 }), b = PP.makeBall(0, 0.5, 0.635); PP.strike(Pm, b, { phi: 0, theta: 0, a: 0, b: 0, V: 5 }); return b.vx; };
  check('cue tips: a phenolic break tip sends the ball off about 6% faster than a hard leather one', () => { const r = at('phenolic')/at('hard') - 1; return [r > 0.04 && r < 0.08, `${(100*r).toFixed(1)}%`]; });
  const bad = (/** @type {any} */ c) => { try { PP.withCueBuild(P, c); return false; } catch { return true; } };
  check('cue builds: an unknown shaft or tip, a weight outside 7-22 oz or a jumpKeep outside (0, 1] throws', () => [bad({ shaft: 'oak', tip: 'hard', oz: 19, jumpKeep: 0.6 }) && bad({ shaft: 'standard', tip: 'felt', oz: 19, jumpKeep: 0.6 }) && bad({ shaft: 'standard', tip: 'hard', oz: 30, jumpKeep: 0.6 }) && bad({ shaft: 'standard', tip: 'hard', oz: 19, jumpKeep: 0 }), '']);
  const jump = (/** @type {number} */ oz, /** @type {number} */ jk) => { const Pm = PP.withCueBuild(P, { shaft: 'carbon', tip: 'phenolic', oz, jumpKeep: jk }), b = PP.makeBall(0, 0.5, 0.635); PP.strike(Pm, b, { phi: 0, theta: Math.PI/4, a: 0, b: 0, V: 4 }); return 1000*b.vz*b.vz/(2*Pm.g); };
  const play = jump(19, P.jumpKeep), jk = CUE_BUILDS['jmp-predator'].jumpKeep, jc = jump(9, jk);
  // a jump-cue testing machine (Lewandowski and Faustino, UNF 2006, read from excerpts): where the ball landed, and the
  // closest ball it cleared, centre to centre, inches. The arc through both gives the launch angle at any stroke speed.
  // Assumes the machine's 45 degree setting (issue #11): inferred, not known
  const launchOf = (/** @type {number} */ land, /** @type {number} */ clear) => { let lo = 0, hi = 60; for (let k = 0; k < 50; k++) { const H = (lo + hi)/2; let gap = Infinity;
    for (let i = 0; i <= 2000; i++) { const x = land*i/4000; gap = Math.min(gap, Math.hypot(x - clear, 4*H*x/land*(1 - x/land))); } if (gap < 2.25) lo = H; else hi = H; } return Math.atan(4*hi/land)*180/Math.PI; };
  const measured = [launchOf(36.4, 5.875), launchOf(62, 5.05)];
  const launch45 = (/** @type {import('../src/contracts').CueBuild} */ c, /** @type {number} */ keep) => { const Pm = PP.withCueBuild(P, { ...c, jumpKeep: keep }), b = PP.makeBall(0, 0.5, 0.635); PP.strike(Pm, b, { phi: 0, theta: Math.PI/4, a: 0, b: 0, V: 4 }); return Math.atan2(b.vz, Math.hypot(b.vx, b.vy))*180/Math.PI; };
  const inside = (/** @type {number} */ v) => v >= measured[0] && v <= measured[1], jumpCues = Object.values(CUE_BUILDS).filter(c => c.slots.includes('jump'));
  check('jump cue: at 45 degrees every jump cue launches the ball between the two measured cues', () => [jumpCues.length > 0 && jumpCues.every(c => inside(launch45(c, c.jumpKeep))), `${jumpCues.map(c => launch45(c, c.jumpKeep).toFixed(1)).join(' ')} in ${measured.map(v => v.toFixed(1)).join('-')} deg`]);
  check('jump cue (control): the earlier 0.9 launches too steeply', () => [jumpCues.every(c => launch45(c, 0.9) > measured[1] + 3), jumpCues.map(c => launch45(c, 0.9).toFixed(1)).join(' ')]);
  check('jump cue: a 9 oz jump cue keeps more of the rebound and jumps a 45 degree 4 m/s stroke higher than a playing cue', () => [jc > 1.4*play, `${play.toFixed(0)} vs ${jc.toFixed(0)} mm`]); }
// purity: params are frozen and a cloth change builds a new value
check('params are immutable; withCloth returns a new value', () => {
  const worn = PP.withCloth(P, 'worn');
  let threw = false; try { /** @type {any} */ (P).muS = 1; } catch { threw = true; }
  return [threw && P.muS === 0.2 && worn.muS === 0.25 && worn !== P, `default muS ${P.muS}, worn ${worn.muS}`];
});

// predicted first contact (the aim guide's throw): the same physics as the shot, with real throw
{ const P2 = PP.withCue(P, 'none'), tbl = PP.buildTable(P2), R = P2.R, th = 30*Math.PI/180;
  const cue = PP.makeBall(0, 0.6, 0.635), obj = PP.makeBall(1, 1.1 + 2*R*Math.cos(th), 0.635 - 2*R*Math.sin(th));
  /** object-ball angle from the line of centres, degrees; + is thinner (pushed along the cue ball's travel, +x) */
  const throwOf = V => { const p = PP.predictContact(P2, tbl, cue, obj, { phi: 0, theta: 0, a: 0, b: 0, V });
    const lc = [obj.x - p.at.x, obj.y - p.at.y], n = Math.hypot(...lc);
    return Math.asin((lc[0]/n)*p.objDir[1] - (lc[1]/n)*p.objDir[0]) * 180/Math.PI; };
  const soft = throwOf(0.6), hard = throwOf(5);
  // Alciatore TP A-14: cut-induced throw grows as speed falls (friction rises at low slip speed), a few degrees at most
  check('guide throw: a soft 30° cut throws more than a hard one, both thin and under 5°', () => [soft > 0 && hard > 0 && soft > hard + 1 && soft < 5, `soft ${soft.toFixed(2)}°, hard ${hard.toFixed(2)}°`]);
  // the contact point is where the balls touched, not where the cue ball was at the end of that substep: before
  // this, a 0.3% change of cue mass moved the hard throw from 0.76° to 2.21° (the contact fell late in a substep)
  { const P3 = Object.freeze({ ...P2, cueM: 0.54 }), alt = (() => { const p = PP.predictContact(P3, tbl, cue, obj, { phi: 0, theta: 0, a: 0, b: 0, V: 5 });
      const lc = [obj.x - p.at.x, obj.y - p.at.y], n = Math.hypot(...lc); return Math.asin((lc[0]/n)*p.objDir[1] - (lc[1]/n)*p.objDir[0]) * 180/Math.PI; })();
    check('guide throw: a tiny change of cue mass changes the predicted throw only a little', () => [Math.abs(alt - hard) < 0.1, `${alt.toFixed(2)}° vs ${hard.toFixed(2)}°`]); }
  // the prediction is the shot: the same strike run in a full world leaves the object ball the same way
  const c2 = PP.cloneBall(cue), o2 = PP.cloneBall(obj), w = PP.createWorld({ params: P2, table: tbl, balls: [c2, o2] });
  PP.strike(P2, c2, { phi: 0, theta: 0, a: 0, b: 0, V: 0.6 }); while (!hasEvent(w, 'ball')) PP.step(w);
  const p = PP.predictContact(P2, tbl, cue, obj, { phi: 0, theta: 0, a: 0, b: 0, V: 0.6 }), s = Math.hypot(o2.vx, o2.vy);
  check('guide throw: the prediction matches the shot exactly', () => [Math.abs(p.objDir[0] - o2.vx/s) < 1e-12 && Math.abs(p.objDir[1] - o2.vy/s) < 1e-12, `${p.objDir} vs ${[o2.vx/s, o2.vy/s]}`]);
  check('guide throw: no contact when the cue ball misses', () => [PP.predictContact(P2, tbl, cue, obj, { phi: Math.PI/2, theta: 0, a: 0, b: 0, V: 1 }) === null]);
  check('guide throw: refuses a zero cue speed', () => { try { PP.predictContact(P2, tbl, cue, obj, { phi: 0, theta: 0, a: 0, b: 0, V: 0 }); return [false]; } catch { return [true]; } }); }
// in the air over the rails (issue #10): a ball whose bottom is above the cushion nose passes over it and leaves the
// table ('off'); one below the nose rebounds as on the cloth; both solvers agree
{ const fly = (/** @type {any} */ Pm, th, V, ev) => { const c = PP.makeBall(0, 2.3, 0.6), w = PP.createWorld({ params: Pm, balls: [c] });
    PP.strike(Pm, c, { phi: 0, theta: th*Math.PI/180, a: 0, b: 0, V });
    for (let n = 0; n < 10000 && PP.anyMoving(w); n++) { if (ev) PP.advance(w, 0.002); else PP.step(w); }
    return { c, types: w.events.map(e => e.type) }; };
  const hi = fly(P, 45, 6, false), hiE = fly(P, 45, 6, true), low = fly(P, 15, 3, false), ctl = fly(P, 0, 5, false);
  const finite = (/** @type {any} */ b) => [b.x, b.y, b.vx, b.vy, b.wx, b.wy, b.wz, b.z].every(Number.isFinite);
  check('air: a jump above the cushion nose goes over the rail and off the table', () => [!hi.c.on && hi.c.pocket === null && hi.types.includes('off') && !hi.types.includes('cushion'), hi.types.join(',')]);
  check('air: the event solver sends the same jump off the table', () => [!hiE.c.on && hiE.types.includes('off') && !hiE.types.includes('cushion'), hiE.types.join(',')]);
  check('air: a ball below the nose rebounds off the cushion, with a finite state', () => [low.c.on && finite(low.c) && low.types.includes('cushion') && !low.types.includes('off'), low.types.join(',')]);
  check('air (control): the same stroke with a level cue stays on the table', () => [ctl.c.on && finite(ctl.c) && ctl.types.includes('cushion') && !ctl.types.includes('off'), ctl.types.join(',')]);
  // a ball flying over a pocket mouth and beyond it has left the table; it is not pocketed 0.8 m outside the rail
  { const mk = () => { const b = PP.makeBall(0, P.L - 0.2, P.W - 0.2); Object.assign(b, { vx: 3, vy: 3, z: 0.08, vz: 1.5 }); return b; };
    for (const [name, run] of /** @type {[string, (w: any) => void][]} */ ([['stepper', w => { for (let n = 0; n < 20000 && PP.anyMoving(w); n++) PP.step(w); }], ['event solver', w => PP.toRest(w, 30)]])) {
      const w = PP.createWorld({ params: P, balls: [mk()] }); run(w); const b = w.balls[0];
      check(`air: a ball flying out over a corner pocket goes off, not into it (${name})`, () => [!b.on && b.pocket === null && w.events.some((/** @type {any} */ e) => e.type === 'off'), w.events.map((/** @type {any} */ e) => e.type).join(',')]); } }
  // one rule for both solvers: random jump shots end on the table, in a pocket or off it the same way in the stepper,
  // in the event solver in 2 ms calls, and in one toRest call (before the shared fateOf, toRest disagreed on 107 of 600)
  { let seed = 12345; const rnd = () => (seed = (seed*1664525 + 1013904223) >>> 0)/2**32;
    const cls = (/** @type {any} */ w) => { const b = w.balls[0]; return b.on ? 'on' : b.pocket == null ? 'off' : 'pot'; };
    const bad = [], tally = { on: 0, off: 0, pot: 0 };
    for (let i = 0; i < 200; i++) {
      const x = 0.3 + rnd()*1.9, y = 0.2 + rnd()*0.87, phi = rnd()*2*Math.PI, th = (10 + rnd()*40)*Math.PI/180, V = 1.5 + rnd()*5;
      const mk = () => { const c = PP.makeBall(0, x, y); PP.strike(P, c, { phi, theta: th, a: 0, b: 0, V }); return c; };
      const ws = PP.createWorld({ params: P, balls: [mk()] }); for (let k = 0; k < 60000 && PP.anyMoving(ws); k++) PP.step(ws);
      const wa = PP.createWorld({ params: P, balls: [mk()] }); for (let k = 0; k < 15000 && PP.anyMoving(wa); k++) PP.advance(wa, 0.002);
      const wr = PP.createWorld({ params: P, balls: [mk()] }); PP.toRest(wr, 30);
      const k = [cls(ws), cls(wa), cls(wr)]; tally[k[0]]++;
      const os = ws.events.find((/** @type {any} */ e) => e.type === 'off'), or = wr.events.find((/** @type {any} */ e) => e.type === 'off');
      if (k[0] !== k[1] || k[0] !== k[2] || (os && or && Math.abs(or.t - os.t) > 0.001)) bad.push(`${i}: ${k.join('/')}`);
    }
    check('air: stepper, event solver in steps and event solver in one call agree on every jump shot (on, pot or off, and when)', () => [bad.length === 0 && tally.off > 5 && tally.pot > 0 && tally.on > 5, `${JSON.stringify(tally)} ${bad.join(', ')}`]); }
}
// compliant rail (issue #12): oblique hits come off with the normal ratio OpenBilliards measured at 30° and 50°
{ const { obliqueEn, OBLIQUE } = await import('../tools/figures.js');
  for (const [th, v, me, sd, band] of OBLIQUE) {
    const roll = obliqueEn(th, v, true), slide = obliqueEn(th, v, false);
    check(`rail ${Math.round(th)}° ${band}: normal ratio inside the measured ${me} ± ${sd}`, () => [band === 'slow' ? Math.abs(roll - me) <= sd : Math.min(roll, slide) <= me + sd && Math.max(roll, slide) >= me - sd, `${roll.toFixed(3)} rolling, ${slide.toFixed(3)} sliding`]);
  }
  const rigid = { ...P, eCushOblique: 1 }, b = (/** @type {any} */ Pm) => { const x = PP.makeBall(0, 1, 0.5); x.vx = 0.8*Math.sin(0.55); x.vy = -0.8*Math.cos(0.55); PP.resolveCushion(Pm, x, 0, 1); return x; };
  check('rail (control): with a rigid rail the 30° slow ratio is outside the measured band', () => [obliqueEn.length === 3 && Math.abs(-b(rigid).vy/(0.8*Math.cos(0.55)) - 0.53) > 0.04, (b(rigid).vy/(0.8*Math.cos(0.55))).toFixed(3)]);
  // a graze keeps its speed along the rail (Fable review of #12: scaling everything cost a 2 m/s graze 37-40% in one touch)
  const kept = (/** @type {number} */ deg, /** @type {number} */ v) => { const x = PP.makeBall(0, 1, 0.5), t = deg*Math.PI/180;
    x.vx = v*Math.cos(t); x.vy = -v*Math.sin(t); x.wx = x.vy/P.R; x.wy = -x.vx/P.R; PP.resolveCushion(P, x, 0, 1); return Math.hypot(x.vx, x.vy)/v; };
  const rigidKept = (/** @type {number} */ deg) => { const x = PP.makeBall(0, 1, 0.5), t = deg*Math.PI/180, Pr = { ...P, eCushOblique: 1, eCushSlow: P.eCushM };
    x.vx = 2*Math.cos(t); x.vy = -2*Math.sin(t); x.wx = x.vy/P.R; x.wy = -x.vx/P.R; PP.resolveCushion(Pr, x, 0, 1); return Math.hypot(x.vx, x.vy)/2; };
  check('rail: a rolling ball grazing the rail at 1° and 2 m/s keeps at least 0.95 of its speed, and at 5° within 0.03 of the rigid rail', () => [kept(1, 2) >= 0.95 && kept(5, 2) >= rigidKept(5) - 0.03, `${kept(1, 2).toFixed(3)} at 1°, ${kept(5, 2).toFixed(3)} at 5° (rigid ${rigidKept(5).toFixed(3)})`]);
  check('rail (control): a 45° hit at the same speed still loses the compliant-rail share', () => [kept(45, 2) < 0.85, kept(45, 2).toFixed(3)]);
  check('rail: a head-on hit is untouched by the oblique factor', () => [PP.resolveCushion && (() => { const h = (/** @type {any} */ Pm) => { const x = PP.makeBall(0, 1, 0.5); x.vy = -1; PP.resolveCushion(Pm, x, 0, 1); return x.vy; }; return h(P) === h(rigid); })(), '']); }
// issue #15: OpenBilliards' angled-rail matrix, read as its footage was read (a quadratic fit to 0.05-0.7 s of the track
// after the rail, tools/rail-matrix.js). Its slow cells are the rolling path after the rail, not the instant at the rubber.
{ const { matrix } = await import('../tools/rail-matrix.js');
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
  const runCells = (/** @type {any} */ Pm) => matrix(Pm).filter(r => r.eng === 'run').map(r => (r.r.fit.ratio - r.m[4])/r.m[5]);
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
  check('rail (control): without the slow roll pickup it keeps under 0.45', () => [back({ ...P, cushRoll: 0 }) < 0.45, back({ ...P, cushRoll: 0 }).toFixed(3)]); }
