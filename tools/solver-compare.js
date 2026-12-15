// Runs the same shots with the fixed-substep stepper (world.js step) and the event solver (events.js
// advance) and reports how far apart every ball ends and how long each took. The event solver becomes the
// default only if these agree and it is faster. Usage: node tools/solver-compare.js
import * as PP from '../src/physics/index.js';
import { advance } from '../src/physics/events.js';
import { seeded } from '../src/rng.js';

const P = PP.DEFAULT_PARAMS, { R, L, W } = P;
const SAMPLE = 4*PP.H;
/** Run to rest. 'step': 0.5 ms substeps; 'events': event solver called per 2 ms replay sample; 'events-free':
 *  event solver called per second, as a search that only wants the end would. @param {() => import('../src/contracts').World} make @param {'step' | 'events' | 'events-free'} how */
function run(make, how) {
  const w = make(), t0 = performance.now(); let n = 0;
  while (PP.anyMoving(w) && n++ < 120/SAMPLE) { if (how === 'step') for (let k = 0; k < 4; k++) PP.step(w); else advance(w, how === 'events' ? SAMPLE : 1); }
  return { w, ms: performance.now() - t0 };
}
const rack = (/** @type {number[]} */ rows) => { const FOOT = { x: 3*L/4, y: W/2 }, out = []; let id = 1;
  rows.forEach((k, r) => { for (let j = 0; j < k; j++) out.push(PP.makeBall(id++, FOOT.x + r*Math.sqrt(3)*(R + 5e-5), FOOT.y + (j - (k - 1)/2)*2*(R + 5e-5))); }); return out; };
const one = (/** @type {any} */ s, /** @type {import('../src/contracts').BallState[]} */ more = []) => () => { const c = PP.makeBall(0, 0.6, 0.5); const w = PP.createWorld({ balls: [c, ...more.map(PP.cloneBall)] }); PP.strike(P, c, s); return w; };
const rng = seeded(7);
/** @type {[string, () => import('../src/contracts').World][]} */
const shots = [
  ['straight into the rail', one({ phi: 0, theta: 0, a: 0, b: 0, V: 2 })],
  ['draw', one({ phi: 0.1, theta: 0, a: 0, b: -0.4, V: 3 })],
  ['english off two rails', one({ phi: 0.7, theta: 0, a: 0.4, b: 0.2, V: 4 })],
  ['cut shot', one({ phi: Math.atan2(0.62 - 0.5, 1.3 - 0.6) - 0.03, theta: 0, a: 0, b: 0.2, V: 2 }, [PP.makeBall(3, 1.3, 0.62)])],
  ['jump', one({ phi: 0, theta: 30*Math.PI/180, a: 0, b: 0, V: 5 }, [PP.makeBall(1, 0.85, 0.5)])],
  ['massé', one({ phi: 0, theta: 70*Math.PI/180, a: 0.35, b: 0, V: 2.5 })],
  ...Array.from({ length: 6 }, (_, i) => /** @type {[string, () => any]} */ ([`random three-ball ${i + 1}`, one({ phi: rng()*6.28, theta: 0, a: (rng() - 0.5)*0.6, b: (rng() - 0.5)*0.8, V: 1 + rng()*4 },
    [PP.makeBall(1, 0.3 + rng()*1.9, 0.2 + rng()*0.87), PP.makeBall(2, 0.3 + rng()*1.9, 0.2 + rng()*0.87)])])),
  ['9-ball break', () => { const c = PP.makeBall(0, L/4, W/2 + 0.1), w = PP.createWorld({ balls: [c, ...rack([1, 2, 3, 2, 1])] }); PP.strike(P, c, { phi: Math.atan2(-0.1, 3*L/4 - L/4), theta: 0, a: 0, b: 0, V: 8 }); return w; }],
  ['15-ball break', () => { const c = PP.makeBall(0, L/4, W/2), w = PP.createWorld({ balls: [c, ...rack([1, 2, 3, 4, 5])] }); PP.strike(P, c, { phi: 0.003, theta: 0, a: 0, b: 0.05, V: 8 }); return w; }],
];
const rows = [];
for (const [name, make] of shots) {
  const a = run(make, 'step'), b = run(make, 'events'), f = run(make, 'events-free');
  const gap = Math.max(...a.w.balls.map((x, i) => { const y = b.w.balls[i]; return x.on !== y.on ? Infinity : x.on ? Math.hypot(x.x - y.x, x.y - y.y) : 0; }));
  rows.push({ shot: name, 'end gap mm': gap === Infinity ? 'pocketing differs' : (gap*1000).toFixed(3), 'step ms': a.ms.toFixed(0), 'events ms (2 ms samples)': b.ms.toFixed(0), 'events ms (to rest)': f.ms.toFixed(0) });
}
console.table(rows);
