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

// Issue #58. A cue ball sliding into a slower ball can catch it again and again, every 0.75 ms here, for a tenth of a
// second (9-ball, seed 8, at about 2.32-2.43 s). The 0.5 ms stepper is not the reference there: its contact search holds
// velocities fixed over a substep, so it misses a re-contact that the balls' acceleration brings inside one and snaps the
// chatter to whole substeps; it ends 7 mm from the event solver. At 1/32 of the substep it ends within 0.02 mm of it, with
// the aim moved 1e-5 rad either way too. The shot itself is that sensitive: such a move shifts where the nine balls stop by
// about 2 mm in both solvers alike, as a break does.
/** The stepper at 1/32 of its substep, to rest. @param {() => any} make */
const fine = make => { const w = make(); for (let n = 0; n < 60000*32 && PP.anyMoving(w); n++) PP.step(w, PP.H/32); return w; };
/** @param {any} a @param {any} b */
const endGap = (a, b) => Math.max(...a.balls.map((/** @type {any} */ x, /** @type {number} */ i) => x.on !== b.balls[i].on ? Infinity : x.on ? Math.hypot(x.x - b.balls[i].x, x.y - b.balls[i].y) : 0));
/** A rack shot: the controller's table and balls for a game and seed, struck with `input`. @param {'nine' | 'eight'} game @param {number} seed @param {any} input */
const rackShot = (game, seed, input) => { const m = createController({ game, seed }).model();
  return () => { const w = PP.createWorld({ params: m.params, table: m.table, balls: m.balls.map(PP.cloneBall) }); PP.strike(m.params, w.balls[0], input); return w; }; };
check('events: a long chatter ends within 0.1 mm of the stepper at 1/32 substep, with the aim moved 1e-5 rad either way, and in good time', () => {
  const out = [0, 1e-5, -1e-5].map(d => {
    const make = rackShot('nine', 8, { phi: 3.768 + d, theta: 0, a: -0.18111567240132476, b: 0.12725370220109908, V: 5 });
    const a = make(), t0 = performance.now(); PP.toRest(a, 20);
    return { d, ms: performance.now() - t0, gap: endGap(a, fine(make)) };
  });
  return [out.every(o => o.ms < 1000 && o.gap < 1e-4), out.map(o => `${o.d}: ${(o.gap*1000).toFixed(3)} mm, ${o.ms.toFixed(0)} ms`).join('; ')];
});

// Two touching balls closing slower than V_TOUCH are not a contact, in either solver (issue #58, as on a rail in #44),
// and closing a little faster they are. Rounding leaves such pairs at 1e-14 m/s; the event solver found that contact at
// the same instant again and again, while resolveBallBall, reading the speed the other way, did nothing, until the burst
// handoff took over.
/** Ball-ball contacts in 2 ms of two touching rolling balls, the rear one closing at dv. @param {'events' | 'step'} how @param {number} dv */
const touch = (how, dv) => { const a = PP.makeBall(1, 1, 0.5), b = PP.makeBall(2, 1 + 2*P.R, 0.5); a.vx = 0.5 + dv; a.wy = a.vx/P.R; b.vx = 0.5; b.wy = b.vx/P.R;
  const w = PP.createWorld({ balls: [a, b] }); if (how === 'events') advance(w, 4*PP.H); else for (let k = 0; k < 4; k++) PP.step(w);
  return w.events.filter(e => e.type === 'ball').length; };
check('events: two touching balls closing slower than V_TOUCH are not a contact in either solver, and a little faster are', () => {
  const slow = [touch('events', 1e-7), touch('step', 1e-7)], fast = [touch('events', 5e-6), touch('step', 5e-6)];
  return [slow.every(n => n === 0) && fast.every(n => n > 0), `contacts (events, stepper): at 0.1 um/s ${slow.join(', ')}; at 5 um/s ${fast.join(', ')}`];
});
// ... and a touching pair that the rear ball's spin turns into the front one is hit when it starts to close, not passed
// through, also with a third ball close enough behind to make it a cluster: the event solver let it sink 5 mm in before.
check('events: a touching ball that its topspin drives into another is stopped by it in either solver, alone or in a cluster', () => {
  const out = ['events', 'step'].flatMap(how => [2, 3].map(n => {
    const a = PP.makeBall(1, 1, 0.5), b = PP.makeBall(2, 1 + 2*P.R, 0.5), c = PP.makeBall(3, 1 + 4*P.R + 3e-4, 0.5), front = n === 3 ? [b, c] : [b];
    a.vx = 0.5; a.wy = 2*a.vx/P.R; for (const x of front) { x.vx = 0.5; x.wy = x.vx/P.R; }
    const w = PP.createWorld({ balls: [a, ...front] }); let deep = 0;
    for (let k = 0; k < 100; k++) { if (how === 'events') advance(w, 4*PP.H); else for (let j = 0; j < 4; j++) PP.step(w); deep = Math.max(deep, 2*P.R - Math.hypot(b.x - a.x, b.y - a.y), n === 3 ? 2*P.R - Math.hypot(c.x - b.x, c.y - b.y) : 0); }
    return { how, n, deep };
  }));
  return [out.every(o => o.deep < 2e-5), out.map(o => `${o.how} ${o.n} balls ${(o.deep*1e6).toFixed(2)} um`).join(', ')];
});
// In this 8-ball shot rounding left two balls touching at 1e-14 m/s; it ended 203 mm from the fine stepper.
check('events: the 8-ball shot that met a rounding-level touch ends within 0.5 mm of the stepper at 1/32 substep', () => {
  const make = rackShot('eight', 3, { phi: 0.42434694880513496, theta: 0, a: 0.2249276705784723, b: -0.02390511780977249, V: 7.232177694793791 });
  const a = make(); PP.toRest(a, 30);
  const g = endGap(a, fine(make));
  return [g < 5e-4, `${(g*1000).toFixed(3)} mm`];
});

// the next-event memo (issue #13) only skips searches: 2 ms calls with it and without it must match bit for bit,
// including when a ball is struck or moved between calls (Fable review of #13: dropping the snapshot check passed every other test)
{ const { forget } = await import('../src/physics/events.js'), { seeded } = await import('../src/rng.js');
  const keys = /** @type {(keyof typeof PP.POCKETS)[]} */ (Object.keys(PP.POCKETS));
  /** @param {number} seed @param {boolean} memo @param {(w: any, n: number) => void} [poke] */
  const play = (seed, memo, poke) => {
    const r = seeded(seed), n = 2 + Math.floor(r()*8), balls = /** @type {ReturnType<typeof PP.makeBall>[]} */ ([]);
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
