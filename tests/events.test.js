// The event-based solver (physics/events.js) against the fixed-substep stepper: the same shots end in
// the same place, and its polynomial root finder finds the roots it should.
import * as PP from '../src/physics/index.js';
import { advance, rootsIn } from '../src/physics/events.js';
import { P, check } from './helpers.js';
import { createController } from '../src/app/controller.js';

check('events: rootsIn finds all four roots of (t-1)(t-2)(t-3)(t-4) in [0, 5]', () => { const r = rootsIn([24, -50, 35, -10, 1], 0, 5);
  return [r.length === 4 && r.every((x, i) => Math.abs(x - (i + 1)) < 1e-9), r.map(x => x.toFixed(9)).join(' ')]; });
check('events: rootsIn finds a double root where the curve only touches zero', () => { const r = rootsIn([4, -4, 1], 0, 5); return [r.length === 1 && Math.abs(r[0] - 2) < 1e-6, r.join(' ')]; });
check('events: rootsIn finds none where there are none', () => [rootsIn([1, 0, 1], -5, 5).length === 0, '']);

const run = (/** @type {any} */ s, /** @type {any[]} */ more, /** @type {boolean} */ ev) => {
  const c = PP.makeBall(0, 0.6, 0.5), w = PP.createWorld({ balls: [c, ...more.map(PP.cloneBall)] }); PP.strike(P, c, s);
  for (let n = 0; n < 60000 && PP.anyMoving(w); n++) { if (ev) advance(w, 4*PP.H); else for (let k = 0; k < 4; k++) PP.step(w); }
  return w; };
const gapOf = (/** @type {any} */ s, /** @type {any[]} */ more = []) => { const a = run(s, more, false), b = run(s, more, true);
  return Math.max(...a.balls.map((x, i) => x.on !== b.balls[i].on ? Infinity : x.on ? Math.hypot(x.x - b.balls[i].x, x.y - b.balls[i].y) : 0)); };
for (const [name, s, more] of /** @type {[string, any, any[]][]} */ ([
  ['draw into the rail', { phi: 0.1, theta: 0, a: 0, b: -0.4, V: 3 }, []],
  ['english off two rails', { phi: 0.7, theta: 0, a: 0.4, b: 0.2, V: 4 }, []],
  ['cut shot', { phi: Math.atan2(0.12, 0.7) - 0.03, theta: 0, a: 0, b: 0.2, V: 2 }, [PP.makeBall(3, 1.3, 0.62)]],
  ['jump over a ball', { phi: 0, theta: 30*Math.PI/180, a: 0, b: 0, V: 5 }, [PP.makeBall(1, 0.85, 0.5)]],
])) { const g = gapOf(s, more); check(`events: ${name} ends within 0.1 mm of the stepper`, () => [g < 1e-4, `${(g*1000).toFixed(4)} mm`]); }

// A sliding cue ball that catches a slower ball closes on it again ever sooner after each contact (an inelastic
// pair), an endless run of events. Past 64 contacts in half a millisecond the rest of that piece goes to the stepper.
check('events: a chattering pair runs out in good time, with the same balls on the table as the stepper', () => {
  const m = createController({ game: 'nine', seed: 8 }).model();
  const input = { phi: 3.768, theta: 0, a: -0.18111567240132476, b: 0.12725370220109908, V: 5 };
  const world = () => { const w = PP.createWorld({ params: m.params, table: m.table, balls: m.balls.map(PP.cloneBall) }); PP.strike(m.params, w.balls[0], input); return w; };
  const a = world(), t0 = performance.now(); PP.toRest(a, 20); const ms = performance.now() - t0;
  const b = world(); for (let n = 0; n < 40000 && PP.anyMoving(b); n++) PP.step(b);
  const gap = Math.max(...a.balls.map((x, i) => x.on !== b.balls[i].on ? Infinity : x.on ? Math.hypot(x.x - b.balls[i].x, x.y - b.balls[i].y) : 0));
  // the push itself differs by 0.2 mm, and the nine balls it scatters spread that to about 20-40 mm, as a break does
  // (40 mm since issue #48 changed how running english leaves a rail: the gap at the push was still 0.2 mm, at 2.41 s)
  return [ms < 1000 && gap < 0.05, `${ms.toFixed(0)} ms, largest end gap ${(gap*1000).toFixed(3)} mm`];
});

// the next-event memo (issue #13) only skips searches: 2 ms calls with it and without it must match bit for bit,
// including when a ball is struck or moved between calls (Fable review of #13: dropping the snapshot check passed every other test)
{ const { forget } = await import('../src/physics/events.js'), { seeded } = await import('../src/rng.js');
  const keys = /** @type {(keyof typeof PP.POCKETS)[]} */ (Object.keys(PP.POCKETS));
  /** @param {number} seed @param {boolean} memo @param {(w: any, n: number) => void} [poke] */
  const play = (seed, memo, poke) => {
    const r = seeded(seed), n = 2 + Math.floor(r()*8), balls = [];
    for (let i = 0; i < n; i++) { let x = 0, y = 0; do { x = 0.2 + r()*(P.L - 0.4); y = 0.2 + r()*(P.W - 0.4); } while (balls.some(b => Math.hypot(b.x - x, b.y - y) < 3*P.R)); balls.push(PP.makeBall(i, x, y)); }
    const w = PP.createWorld({ pockets: PP.POCKETS[keys[seed % keys.length]], balls });
    const s = { phi: r()*2*Math.PI, theta: r() < 0.3 ? r()*0.9 : 0, a: (r() - 0.5)*0.6, b: (r() - 0.5)*0.6, V: 0.5 + r()*7 };
    if (!poke) PP.strike(P, w.balls[0], s);
    const trace = [];
    for (let k = 0; k < 6000 && (k < 10 || PP.anyMoving(w)); k++) {
      if (poke) poke(w, k); if (k === 5 && poke) PP.strike(P, w.balls[0], s);
      if (!memo) forget(w); advance(w, 4*PP.H);
      trace.push(w.balls.map(b => [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.wx, b.wy, b.wz, b.on ? 1 : 0].join()).join('|'));
    }
    return trace.join('\n') + '\n' + JSON.stringify(w.events);
  };
  let bad = []; for (let seed = 1; seed <= 60; seed++) if (play(seed, true) !== play(seed, false)) bad.push(seed);
  check('events: 60 random shots in 2 ms calls match bit for bit with and without the next-event memo', () => [bad.length === 0, bad.join(' ')]);
  // idle on a resting table, then strike; and nudge a resting ball into the cue ball's path between calls
  const idle = [101, 102, 103].filter(sd => play(sd, true, () => {}) !== play(sd, false, () => {}));
  check('events: striking after idle calls ignores the idle memo', () => [idle.length === 0, idle.join(' ')]);
  const nudge = (/** @type {any} */ w, /** @type {number} */ k) => { if (k === 20) { const o = w.balls[1]; o.x = Math.min(P.L - 0.1, Math.max(0.1, o.x + 0.03)); } };
  const moved = [201, 202, 203, 204].filter(sd => play(sd, true, nudge) !== play(sd, false, nudge));
  check('events: a ball moved between calls is seen by the next call', () => [moved.length === 0, moved.join(' ')]); }
