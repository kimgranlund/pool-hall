// Recorded tests/fixtures/physics-golden.json from the pre-module physics.js (CommonJS build).
// Usage: node tools/golden-from-v1.cjs <path to old physics.js> > tests/fixtures/physics-golden.json
const PP = require(process.argv[2]); const { P } = PP;
const R = P.R, L = P.L, W = P.W;
function rackBalls(order, rows) { // fixed order, identity orientation
  const balls = [PP.makeBall(0, L/4, W/2)], gap = 5e-5;
  let i = 0; rows.forEach((n, r) => { for (let j = 0; j < n; j++) { const id = order[i++]; if (id != null) balls.push(PP.makeBall(id, 3*L/4 + r*Math.sqrt(3)*(R+gap), W/2 + (j - (n-1)/2)*2*(R+gap))); } });
  return balls;
}
function run(w, maxT = 40) { let n = 0; while (PP.anyMoving(w) && n < maxT/PP.H) { PP.step(w); n++; } return n; }
const dump = (w, n) => ({ steps: n, balls: w.balls.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz, Q: b.Q, on: b.on, pocket: b.pocket ? b.pocket.i : null })), events: w.events.map(e => ({ type: e.type, t: e.t, ids: e.ids, pocket: e.pocket ?? null })) });
const out = {};
const scen = {
  break8: () => { const w = PP.createWorld(); w.balls = rackBalls([1,9,2,10,8,3,11,7,14,4,5,13,15,6,12], [1,2,3,4,5]); PP.strike(w.balls[0], { phi: 0.003, theta: 0, a: 0, b: 0.05, V: 8 }); return w; },
  break9side: () => { const w = PP.createWorld(); w.balls = rackBalls([1,2,3,4,9,5,6,7,8], [1,2,3,2,1]); const c = w.balls[0], one = w.balls[1]; c.y = W/2 - 0.073;
    PP.strike(c, { phi: Math.atan2(one.y - 0.024 - c.y, one.x - 0.049 - c.x), theta: 0, a: 0, b: 0, V: 4 }); return w; },
  masse: () => { const w = PP.createWorld(); w.balls = [PP.makeBall(0, 0.5, 0.635)]; PP.strike(w.balls[0], { phi: 0, theta: 70*Math.PI/180, a: 0.35, b: -0.1, V: 2.5 }); return w; },
  drawCut: () => { const w = PP.createWorld(); w.balls = [PP.makeBall(0, 0.6, 0.6), PP.makeBall(3, 1.3, 0.75)]; PP.strike(w.balls[0], { phi: 0.21, theta: 0.05, a: -0.2, b: -0.4, V: 3 }); return w; },
  englishRails: () => { const w = PP.createWorld(PP.POCKETS.protight); w.balls = [PP.makeBall(0, 0.8, 0.635), PP.makeBall(5, 2.0, 0.3)]; PP.strike(w.balls[0], { phi: -1.1, theta: 0, a: 0.45, b: 0.2, V: 5 }); return w; },
  wornCloth: () => { PP.setCloth('worn'); const w = PP.createWorld(); w.balls = [PP.makeBall(0, 0.4, 0.4)]; PP.strike(w.balls[0], { phi: 0.4, theta: 0, a: 0.1, b: 0.3, V: 4 }); return w; },
};
for (const [k, f] of Object.entries(scen)) { const w = f(); const n = run(w); out[k] = dump(w, n); }
PP.setCloth('t860');
// cushion and strike direct
const b = PP.makeBall(0, 1, 0.3); b.vx = 0.7; b.vy = -1.2; b.wx = 10; b.wz = -20; PP.resolveCushion(b, 0, 1); out.cushion = { vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz };
const s = PP.makeBall(0, 1, 0.5); const r = PP.strike(s, { phi: 0.3, theta: 0.2, a: 0.62, b: -0.1, V: 3 }); out.strikeMiscue = { r, vx: s.vx, vy: s.vy, wx: s.wx, wy: s.wy, wz: s.wz };
out.table = PP.buildTable(PP.POCKETS.tv);
process.stdout.write(JSON.stringify(out));
