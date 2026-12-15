// Pocket presets: straight shots drop; a ball aimed at a jaw point rattles out; tighter pockets accept a narrower window.
import * as PP from '../src/physics/index.js';
import { P, check } from './helpers.js';

function corner(cfg, off, speed = 1.5) {     // shot along the corner diagonal, offset sideways by `off` metres
  const b = PP.makeBall(0, 0.5, 0.5), w = PP.createWorld({ pockets: cfg, balls: [b] });
  const d = Math.SQRT1_2; b.x += off*d; b.y -= off*d; b.vx = -speed*d; b.vy = -speed*d;
  for (let i = 0; i < 12000 && PP.isMoving(b); i++) PP.step(w); return !b.on;
}
function side(cfg, off, speed = 1.5) {
  const b = PP.makeBall(0, P.L/2 + off, 0.6), w = PP.createWorld({ pockets: cfg, balls: [b] }); b.vy = -speed;
  for (let i = 0; i < 12000 && PP.isMoving(b); i++) PP.step(w); return !b.on;
}
const win = (f, cfg) => { let lo = 0; for (let o = 0; o < 0.06; o += 0.0005) { if (f(cfg, o)) lo = o; else break; } return lo; };
let prev = Infinity;
for (const cfg of Object.values(PP.POCKETS)) {
  check(`${cfg.name}: straight into corner drops`, () => [corner(cfg, 0)]);
  check(`${cfg.name}: straight into side drops`, () => [side(cfg, 0)]);
  const wc = win(corner, cfg), ws = win(side, cfg), before = prev;
  check(`${cfg.name}: corner window narrower than previous size`, () => [wc < before, `±${(wc*1000).toFixed(1)} mm corner, ±${(ws*1000).toFixed(1)} mm side`]);
  prev = wc;
}
// a graze of a rounded jaw tip (0.5 mm overlap) only nudges the ball; knife-edge tips turned it ~21 deg
{ const tip = PP.buildTable(P).points[0], R = P.R;
  const b = PP.makeBall(0, 0.5, tip.y + R + tip.r - 0.0005), w = PP.createWorld({ balls: [b] }); b.vx = -1.5; b.wy = -1.5/R;
  let turn = null; for (let i = 0; i < 4000 && turn == null; i++) { const v0 = [b.vx, b.vy]; const n0 = w.events.length; PP.step(w); if (w.events.length > n0) turn = Math.abs(Math.atan2(b.vy, b.vx) - Math.atan2(v0[1], v0[0]))*180/Math.PI; }
  check('jaw graze (0.5 mm) deflects under 17 deg', () => [turn != null && turn < 17, turn?.toFixed(1) + ' deg']); }
// a ball rolling frozen along the rail into the corner drops
{ const b = PP.makeBall(0, P.L - 0.5, P.R), w = PP.createWorld({ balls: [b] }); b.vx = 1.0; b.wy = 1.0/P.R;
  for (let i = 0; i < 12000 && PP.isMoving(b); i++) PP.step(w); check('ball rolling along the rail drops in the corner', () => [!b.on]); }
// a slow ball can die on the shelf and hang on the lip: rolling straight at a side pocket, the fastest speed that stays
// up leaves the ball's centre within 1 mm of the slate lip, and a touch faster drops it
{ const lip = PP.buildTable(P).pockets.find(p => p.kind === 'side' && p.my === 0), y0 = 0.3;
  const roll = (/** @type {number} */ v) => { const b = PP.makeBall(0, P.L/2, y0), w = PP.createWorld({ balls: [b] }); b.vy = -v; b.wx = v/P.R;
    for (let i = 0; i < 40000 && PP.isMoving(b); i++) PP.step(w); return b; };
  let lo = 0.1, hi = 2; for (let k = 0; k < 40; k++) { const mid = (lo + hi)/2; if (roll(mid).on) lo = mid; else hi = mid; }
  const hung = roll(lo), short = -hung.y - (lip?.shelf ?? NaN);
  check('a slow ball hangs on the side lip: the fastest roll that stays up stops within 1 mm short of it', () => [hung.on && short <= 0 && short > -0.001, `${(short*1000).toFixed(2)} mm, ${lo.toFixed(4)} m/s`]);
  check('a touch faster and it drops', () => [!roll(lo*1.001).on]); }
