// Pocket presets: straight shots drop; a ball aimed at a jaw point rattles out; tighter pockets accept a narrower window.
import * as PP from '../src/physics/index.js';
import { fateOf } from '../src/physics/world.js';
import { P, check } from './helpers.js';

/** @typedef {(typeof PP.POCKETS)[keyof typeof PP.POCKETS]} Preset */
/** @param {Preset} cfg @param {number} off */
function corner(cfg, off, speed = 1.5) {     // shot along the corner diagonal, offset sideways by `off` metres
  const b = PP.makeBall(0, 0.5, 0.5), w = PP.createWorld({ pockets: cfg, balls: [b] });
  const d = Math.SQRT1_2; b.x += off*d; b.y -= off*d; b.vx = -speed*d; b.vy = -speed*d;
  for (let i = 0; i < 12000 && PP.isMoving(b); i++) PP.step(w); return !b.on;
}
/** @param {Preset} cfg @param {number} off */
function side(cfg, off, speed = 1.5) {
  const b = PP.makeBall(0, P.L/2 + off, 0.6), w = PP.createWorld({ pockets: cfg, balls: [b] }); b.vy = -speed;
  for (let i = 0; i < 12000 && PP.isMoving(b); i++) PP.step(w); return !b.on;
}
const win = (/** @type {typeof corner} */ f, /** @type {Preset} */ cfg) => { let lo = 0; for (let o = 0; o < 0.06; o += 0.0005) { if (f(cfg, o)) lo = o; else break; } return lo; };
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
// the drawn hole is where a ball drops (Kim, 2026-12-16: a ball hanging over the side hole's drawn edge stayed up,
// because the side hole was drawn reaching 24 mm in front of the nose line, 29 mm in front of the slate lip). For every preset and pocket, the hole's nearest edge is
// the lip, a resting ball whose centre is over the hole inside the mouth (out to 2R past the lip, as deep as a ball can reach before it drops) is pocketed, and one just short of it is not.
for (const cfg of Object.values(PP.POCKETS)) {
  const t = PP.buildTable(P, cfg), bad = /** @type {string[]} */ ([]);
  let over = 0;
  for (const p of t.pockets) {
    const s = (p.x - p.mx)*p.ax + (p.y - p.my)*p.ay, lat = (p.x - p.mx)*p.ay - (p.y - p.my)*p.ax;
    if (Math.abs(s - p.r - p.shelf) > 1e-12 || Math.abs(lat) > 1e-12) bad.push(`${p.name}: hole centre ${(s*1000).toFixed(1)} mm behind the chord, r ${(p.r*1000).toFixed(1)} mm, lip ${(p.shelf*1000).toFixed(1)} mm`);
    /** @param {number} along @param {number} across */
    const at = (along, across) => fateOf(P, t, PP.makeBall(0, p.mx + p.ax*along + p.ay*across, p.my + p.ay*along - p.ax*across));
    let up = 0;
    for (let i = 0; i <= 40; i++) for (let j = -10; j <= 10; j++) {
      const along = -2*P.R + (p.shelf + 3.99*P.R)*i/40, across = 0.95*p.half*j/10;
      if (Math.hypot(p.mx + p.ax*along + p.ay*across - p.x, p.my + p.ay*along - p.ax*across - p.y) >= p.r) continue;
      over++; if (at(along, across)?.fate !== 'pot') up++;
    }
    if (up) bad.push(`${p.name}: ${up} centres over the hole stayed up`);
    if (at(p.shelf - 1e-4, 0) !== null) bad.push(`${p.name}: a ball 0.1 mm short of the lip dropped`);
  }
  check(`${cfg.name}: the drawn holes start at the slate lip; a centre over a hole drops, one just short stays`, () => [over > 0 && !bad.length, bad.join('; ') || `${over} centres over the holes, all pocketed`]);
}
