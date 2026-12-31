// Input rules without a DOM: which tool the held keys select, and the one-tenth fine factor and
// the power drag gain.
import { DRAG_PX, FINE, PULL_GAIN, QUICK_STEPS, TAP_MS, TAP_PX, aimTurn, armPx, isMac, isTap, modsOf, onCueStick, pullDelta, quickTip, radialPull, toolOf } from '../src/input/gestures.js';
import { replayKey } from '../src/input/bindings.js';
import { check } from './helpers.js';

const m = (o = {}) => ({ shift: false, stroke: false, call: false, angle: false, ...o });
const t = (/** @type {Parameters<typeof m>[0]} */ o = {}) => { const r = toolOf(m(o)); return r.tool + (r.fine ? '+fine' : ''); };
check('no modifier: aim', () => [t() === 'aim', t()]);
check('Shift: fine aim', () => [t({ shift: true }) === 'aim+fine', t({ shift: true })]);
check('Cmd/Ctrl+Shift: spin (Option is not used: Claude\'s artifact viewer takes it for commenting)', () => [t({ stroke: true, shift: true }) === 'spin', t({ stroke: true, shift: true })]);
check('V held: cue angle, with Shift fine', () => [t({ angle: true }) === 'angle' && t({ angle: true, shift: true }) === 'angle+fine', t({ angle: true, shift: true })]);
check('Cmd/Ctrl: power (Shift pressed during the drag makes it fine)', () => [t({ stroke: true }) === 'power', t({ stroke: true })]);
check('C held: call, over any modifier', () => [t({ call: true, stroke: true, shift: true, angle: true }) === 'call', t({ call: true, stroke: true })]);
const ev = { shiftKey: false, altKey: true, metaKey: true, ctrlKey: false }, none = { call: false, angle: false };
check('stroke key is Cmd on a Mac and Ctrl elsewhere', () => [modsOf(ev, true, none).stroke && !modsOf(ev, false, none).stroke && modsOf({ ...ev, metaKey: false, ctrlKey: true }, false, none).stroke, '']);
check('held letters pass through, Option changes nothing', () => { const r = modsOf(ev, true, { call: false, angle: true }); return [r.angle && !r.call && toolOf(r).tool === 'angle', JSON.stringify(r)]; });
check('platform detection', () => [isMac({ platform: 'MacIntel' }) && !isMac({ platform: 'Win32' }) && !isMac({ platform: 'Linux x86_64' }), '']);

const cue = /** @type {[number, number]} */ ([1, 0.6]), from = /** @type {[number, number]} */ ([2, 0.6]), to = /** @type {[number, number]} */ ([2, 0.7]);
const coarse = aimTurn(cue, from, to, false), fine = aimTurn(cue, from, to, true);
check('aim drag turns with the pointer around the cue ball', () => [Math.abs(coarse - Math.atan2(0.1, 1)) < 1e-12, String(coarse)]);
check('Shift aim drag turns one tenth as far', () => [Math.abs(fine - coarse*FINE) < 1e-15, `${fine} vs ${coarse}`]);
check('aim drag across the ±π seam takes the short way', () => [Math.abs(aimTurn([0, 0], [-1, 0.001], [-1, -0.001], false)) < 0.01, '']);
const pd = pullDelta([1, 0], [2, 0.6], [1.8, 0.6], false), pdf = pullDelta([1, 0], [2, 0.6], [1.8, 0.6], true);
check('dragging back along the cue loads twice the drag (half the travel for full power), Shift a tenth', () => [PULL_GAIN === 2 && Math.abs(pd - 0.4) < 1e-12 && Math.abs(pdf - 0.04) < 1e-12, `${pd} ${pdf}`]);
check('dragging forward unloads', () => [pullDelta([1, 0], [2, 0.6], [2.1, 0.6], false) < 0, '']);
check('a stroke drag loads by distance from the press in any direction (twice the drag), and none back at the press', () => {
  const o = /** @type {[number, number]} */ ([2, 0.6]), ways = /** @type {[number, number][]} */ ([[2.2, 0.6], [1.8, 0.6], [2, 0.8], [2, 0.4], [2.1414, 0.7414]]);
  return [ways.every(t => Math.abs(radialPull(o, t) - 0.4) < 1e-3) && radialPull(o, o) === 0, ways.map(t => radialPull(o, t).toFixed(4)).join(' ')];
});

check('a touch counts as on the cue stick behind the ball, near its line, and not on the ball or in front of it', () => {
  const cue = /** @type {[number, number]} */ ([1, 0.6]), dir = /** @type {[number, number]} */ ([1, 0]), tol = 0.02;
  const on = onCueStick(cue, dir, [0.8, 0.61], tol), ahead = onCueStick(cue, dir, [1.2, 0.6], tol), ball = onCueStick(cue, dir, [0.97, 0.6], tol), wide = onCueStick(cue, dir, [0.8, 0.65], tol);
  return [on && !ahead && !ball && !wide, `${on} ${ahead} ${ball} ${wide}`];
});
// replay keys
const idle = { active: false, t: 0, duration: 0, rate: 1, paused: false }, run = { active: true, t: 1, duration: 4, rate: 0.5, paused: false };
check('replay: P plays the last shot, or nothing when none is kept', () => [replayKey('p', idle, 2)?.do === 'play' && replayKey('P', idle, 0) === null, '']);
check('replay: P or Escape stops a running replay; Space pauses, then resumes', () => [replayKey('p', run, 2)?.do === 'stop' && replayKey('Escape', run, 2)?.do === 'stop' && replayKey(' ', run, 2)?.do === 'pause' && replayKey(' ', { ...run, paused: true }, 2)?.do === 'resume', '']);
check('replay: [ and ] step the rate and stop at the ends', () => { const r = (/** @type {string} */ k, /** @type {number} */ rate) => /** @type {any} */ (replayKey(k, { ...idle, rate }, 1)).rate; return [r(']', 0.5) === 1 && r('[', 0.5) === 0.25 && r('[', 0.25) === 0.25 && r(']', 1) === 1, '']; });
check('replay: arrows scrub 0.25 s, clamped to the shot', () => { const f = (/** @type {string} */ k) => /** @type {any} */ (replayKey(k, run, 1)).fraction; return [f('ArrowRight') === 1.25/4 && f('ArrowLeft') === 0.75/4 && /** @type {any} */ (replayKey('ArrowLeft', { ...run, t: 0.1 }, 1)).fraction === 0, '']; });
check('replay: other shot keys are blocked while it runs, and pass through when it does not', () => [replayKey('r', run, 1)?.do === 'block' && replayKey('Enter', run, 1)?.do === 'block' && replayKey('r', idle, 1) === null && replayKey(' ', idle, 1) === null && replayKey('ArrowLeft', idle, 1) === null, '']);

// Aim drags turn the aim, never point it (Kim, 16 Dec 2026); a plain drag turns at most AIM_CAP per screen pixel (issue #7).
{
  const { aimRotate, screenToWorldStep, AIM_CAP } = await import('../src/input/gestures.js');
  const PX = 1/350;   // metres per screen pixel on a desktop-sized table (assumed; the cap itself is in pixels)
  const cue = /** @type {[number, number]} */ ([1, 0.6]);
  const ang = (/** @type {[number, number]} */ p) => Math.atan2(p[1] - cue[1], p[0] - cue[0]);
  // 1 cm from the cue ball a 1 px sideways step is about 16°; capped, it turns AIM_CAP
  const near = aimRotate(cue, [cue[0] + 0.01, cue[1]], [cue[0] + 0.01, cue[1] + PX], 1, false);
  check('aim: close to the cue ball a pixel of drag turns the aim exactly the cap (1°), not the 16° the pointer turned', () => [Math.abs(near - AIM_CAP) < 1e-12 && Math.atan2(PX, 0.01) > 10*AIM_CAP, `${(near*180/Math.PI).toFixed(3)}°`]);
  const far = aimRotate(cue, [cue[0] + 0.5, cue[1]], [cue[0] + 0.5, cue[1] + PX], 1, false);
  check('aim: far from the cue ball a drag turns the aim by exactly the pointer\'s turn around the ball', () => [Math.abs(far - Math.atan2(PX, 0.5)) < 1e-15, `${far}`]);
  // the turn is relative: a drag pressed on the far side of the table, pointing nowhere near the aim, turns the aim by its own turn
  let phi = 2.5, at = /** @type {[number, number]} */ ([cue[0] - 0.4, cue[1] - 0.3]);
  const a0 = ang(at);
  for (let k = 1; k <= 30; k++) { const to = /** @type {[number, number]} */ ([at[0] + 0.004, at[1] - 0.004]); phi += aimRotate(cue, at, to, Math.hypot(to[0] - at[0], to[1] - at[1])/PX, false); at = to; }
  const turned = phi - 2.5, ptr = Math.atan2(Math.sin(ang(at) - a0), Math.cos(ang(at) - a0));
  check('aim: a drag anywhere turns the aim by the pointer\'s turn, and never points the cue at the pointer', () => [Math.abs(turned - ptr) < 1e-9 && Math.abs(Math.atan2(Math.sin(phi - ang(at)), Math.cos(phi - ang(at)))) > 1, `turned ${turned.toFixed(4)}, pointer ${ptr.toFixed(4)}, aim ${phi.toFixed(2)} vs pointer at ${ang(at).toFixed(2)}`]);
  check('aim: Shift turns a tenth, and near the cue ball never coarser than a tenth of the cap', () => {
    const d = aimRotate(cue, [cue[0] + 0.01, cue[1]], [cue[0], cue[1] + 0.01], 5, true), f = aimRotate(cue, [cue[0] + 0.5, cue[1]], [cue[0] + 0.5, cue[1] + PX], 1, true);
    return [Math.abs(d) <= 5*AIM_CAP*0.1 + 1e-12 && Math.abs(f - far*0.1) < 1e-15, `${d} ${f}`]; });
  check('keys: I J K L move the cue ball by screen direction on the flat and the turned table', () => {
    const eq = (/** @type {number[]} */ a, /** @type {number[]} */ b) => a.every((v, i) => v === b[i]);
    return [eq(screenToWorldStep(0, 1, false), [0, 1]) && eq(screenToWorldStep(1, 0, false), [1, 0]) && eq(screenToWorldStep(0, 1, true), [1, -0]) && eq(screenToWorldStep(1, 0, true), [0, -1]), ''];
  });
}

// a tap on the table (the full-bleed controls toggle): short, still, alone, and it did nothing else
const tap = (/** @type {Partial<Parameters<typeof isTap>[0]>} */ o = {}) => isTap({ travel: 2, ms: 120, alone: true, acted: false, ...o });
check('tap: a short still press alone is a tap', () => [tap(), '']);
check('tap: moving TAP_PX or more is no tap', () => [tap({ travel: TAP_PX - 0.1 }) && !tap({ travel: TAP_PX }), '']);
check('tap: TAP_MS or longer is no tap', () => [tap({ ms: TAP_MS - 1 }) && !tap({ ms: TAP_MS }), '']);
check('tap: a second finger at any time makes it no tap', () => [!tap({ alone: false }), '']);
check('tap: a press that aimed, placed, called or began a stroke is no tap', () => [!tap({ acted: true }), '']);
check('tap: a finger arms an aim drag only past the tap distance; a mouse at DRAG_PX', () => [armPx('touch') === TAP_PX && armPx('pen') === TAP_PX && armPx('mouse') === DRAG_PX && TAP_PX > DRAG_PX, '']);

// the named spins on the phone's spin face: one tap sets the first step, the next tap the second, then back to the first
const [s1, s2] = QUICK_STEPS;
check('Follow: a first tap sets the first step of top', () => { const r = quickTip('follow', 0.1, -0.2); return [r[0] === 0 && r[1] === s1, String(r)]; });
check('Follow again: one step stronger, then back to the first', () => { const r = quickTip('follow', 0, s1), q = quickTip('follow', 0, s2); return [r[1] === s2 && q[1] === s1, `${r} ${q}`]; });
check('Draw and Left go the other ways; Right after Left starts at its first step', () => {
  const d = quickTip('draw', 0, 0), l = quickTip('left', 0, 0), r = quickTip('right', -s1, 0);
  return [d[0] === 0 && d[1] === -s1 && l[0] === -s1 && l[1] === 0 && r[0] === s1 && r[1] === 0, `${d} ${l} ${r}`]; });
check('Stop is the centre, from anywhere', () => { const r = quickTip('stop', 0.3, -0.2); return [r[0] === 0 && r[1] === 0, String(r)]; });
check('every step stays inside the 0.5 R miscue limit of a leather tip', () => [QUICK_STEPS.every(s => s > 0 && s < 0.5), String(QUICK_STEPS)]);

// where the spin face opens: never over the cue ball, always on screen
import { facePlace } from '../src/input/controls.js';
{
  const face = { w: 208, h: 320 }, screen = { w: 440, h: 956 };
  const clear = (/** @type {{ x: number, y: number, r: number }} */ ball, /** @type {[number, number]} */ [x, y]) => x + face.w <= ball.x - ball.r || x >= ball.x + ball.r || y + face.h <= ball.y - ball.r || y >= ball.y + ball.r;
  const on = (/** @type {[number, number]} */ [x, y]) => x >= 8 && y >= 8 && x + face.w <= screen.w - 8 && y + face.h <= screen.h - 8;
  for (const ball of [{ x: 220, y: 100, r: 9 }, { x: 220, y: 900, r: 9 }, { x: 20, y: 478, r: 9 }, { x: 430, y: 479, r: 9 }]) {
    const at = facePlace(ball, face, screen);
    check(`spin face for a ball at ${ball.x}, ${ball.y}: on screen and clear of the ball`, () => [clear(ball, at) && on(at), String(at)]);
  }
}

// aim on a phone: tap a ball (full ball), then a pocket (the ghost ball); the lever turns finer farther from the cue ball
import { LEVER_MAX, LEVER_MIN, cutAim, fullAim, leverRate, leverTurn } from '../src/input/gestures.js';
{
  const deg = Math.PI/180;
  check('lever: 0.2° a point near the cue ball, 0.02° far from it, never outside those', () =>
    [Math.abs(leverRate(20) - 0.2*deg) < 1e-12 && Math.abs(leverRate(400) - 0.02*deg) < 1e-12 && leverRate(0) === LEVER_MAX && leverRate(1e6) === LEVER_MIN && leverRate(60) < leverRate(30), `${leverRate(60)/deg}`]);
  check('lever: a 10-point arc 300 points out turns 0.2°', () => { const t = leverTurn(10/300, 300); return [Math.abs(t - 0.2*deg) < 1e-12, String(t/deg)]; });
  check('full ball: straight at the ball', () => [Math.abs(fullAim([0, 0], [1, 1]) - Math.PI/4) < 1e-12, '']);
  const R = 0.028575, cue = /** @type {[number, number]} */ ([0.5, 0.3]), ball = /** @type {[number, number]} */ ([1.5, 0.6]), mouth = /** @type {[number, number]} */ ([2.5, 0.6]);
  check('cut: a straight-in ball is aimed full', () => { const a = cutAim([0.5, 0.6], ball, mouth, R); return [Math.abs(a) < 1e-12, String(a)]; });
  check('cut: the aim line passes through the ghost ball, two radii behind the ball from the pocket', () => {
    const a = cutAim(cue, ball, mouth, R), g = [ball[0] - 2*R, ball[1]];
    const off = Math.abs((g[0] - cue[0])*Math.sin(a) - (g[1] - cue[1])*Math.cos(a));
    return [off < 1e-12, String(off)]; });
}

// ---- the controls ring and the two-finger aim (section 10, step 4f)
import { PAIR_RATE, RING_R, RING_STEPS, SWIPE_FAST, SWIPE_RATE, SWIPE_SLOW, pairTurn, ringPlace, swipeSpeed } from '../src/input/gestures.js';
import { hitOf } from '../src/view/ringmiddle.js';
{
  const room = { w: 428, top: 140, bottom: 914 }, open = ringPlace({ x: 214, y: 500 }, room), low = ringPlace({ x: 214, y: 900 }, room);
  check('the controls ring centres on the tap, with the power steps under it, or over it low on the screen', () =>
    [open.x === 214 && open.y === 500 && open.steps === 'below' && low.steps === 'above', JSON.stringify([open, low])]);
  /** @type {string[]} */ const off = [];
  for (const w of [360, 428]) for (const bottom of [628, 914]) for (let x = 0; x <= w; x += 20) for (let y = 0; y <= bottom; y += 20) {
    const p = ringPlace({ x, y }, { w, top: 140, bottom }), up = p.steps === 'above' ? RING_STEPS : 0, down = RING_STEPS - up;
    if (p.x < RING_R || p.x + RING_R > w || p.y - RING_R - up < 140 || p.y + RING_R + down > bottom) off.push(`${w}x${bottom} at ${x},${y}`);
  }
  check('the controls ring and its steps stay on screen wherever the tap is', () => [off.length === 0, off.join(' ') || 'none off']);
  // aimed along +x at a ball off to one side of the line: its share of a full hit, and right of the aim is -y
  const R = .0286, share = (/** @type {number} */ y) => hitOf({ hit: 9, ghost: { x: 0, y: 0 }, objDir: [Math.sqrt(4*R*R - y*y), y] }, 0, R);
  check('how much of the ball the aim hits: all of it, half to the right, and none without a ball', () =>
    [share(0)?.share === 1 && Math.abs((share(-R)?.share ?? 0) - .5) < 1e-9 && Math.abs((share(-R)?.off ?? 0) - .5) < 1e-9 && hitOf({ hit: null, ghost: { x: 0, y: 0 }, objDir: null }, 0, R) === null, JSON.stringify([share(0), share(-R)])]);
  check('two fingers turn the aim at one rate at every distance, finer than the lever anywhere', () =>
    [[30, 100, 400].every(d => Math.abs(pairTurn(100/d, d) - 100*PAIR_RATE) < 1e-12) && PAIR_RATE < LEVER_MIN, `${PAIR_RATE*180/Math.PI}`]);
  const deg = Math.PI/180;
  /** Degrees for a 180 point drag at one speed, `d` points out, with a move every `ms`. @param {number} v @param {number} d @param {number} ms */
  const drag = (v, d, ms) => { let speed = 0, turn = 0; for (let x = 0; x < 180; x += v*ms/1000) { speed = swipeSpeed(speed, v*ms/1000, ms); turn += leverTurn(v*ms/1000/d, d, speed); } return turn/deg; };
  check('a slow drag keeps the lever exactly; the rate climbs with speed and never passes the swipe rate', () => {
    const rates = [0, SWIPE_SLOW, 300, 500, SWIPE_FAST, 5000].map(v => leverTurn(1/200, 200, v));
    return [rates[0] === leverTurn(1/200, 200) && rates[1] === rates[0] && rates[2] > rates[1] && rates[3] > rates[2] && Math.abs(rates[4] - SWIPE_RATE) < 1e-12 && rates[5] === rates[4], rates.map(r => r/deg).join(' ')];
  });
  check('a quick 180 point swipe is most of a quarter turn at any distance and any touch rate; a slow one is under 4° far out', () => {
    const quick = [100, 300, 600].flatMap(d => [8, 16].map(ms => drag(SWIPE_FAST, d, ms))), slow = drag(100, 300, 16);
    return [quick.every(q => q > 70 && q < 95) && slow < 4, quick.map(q => q.toFixed(1)).join(' ') + ' against ' + slow.toFixed(1)];
  });
  check('a move with no time between it and the last leaves the speed alone', () => [swipeSpeed(200, 30, 0) === 200, '']);
}
