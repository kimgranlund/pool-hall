// Input rules without a DOM: which tool the held keys select, and the one-tenth fine factor and
// the power drag gain.
import { DRAG_PX, FINE, PULL_GAIN, TAP_MS, TAP_PX, aimTurn, armPx, isMac, isTap, modsOf, pullDelta, toolOf } from '../src/input/gestures.js';
import { replayKey } from '../src/input/bindings.js';
import { check } from './helpers.js';

const m = (o = {}) => ({ shift: false, stroke: false, call: false, angle: false, ...o });
const t = o => { const r = toolOf(m(o)); return r.tool + (r.fine ? '+fine' : ''); };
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

const cue = [1, 0.6], from = [2, 0.6], to = [2, 0.7];
const coarse = aimTurn(cue, from, to, false), fine = aimTurn(cue, from, to, true);
check('aim drag turns with the pointer around the cue ball', () => [Math.abs(coarse - Math.atan2(0.1, 1)) < 1e-12, String(coarse)]);
check('Shift aim drag turns one tenth as far', () => [Math.abs(fine - coarse*FINE) < 1e-15, `${fine} vs ${coarse}`]);
check('aim drag across the ±π seam takes the short way', () => [Math.abs(aimTurn([0, 0], [-1, 0.001], [-1, -0.001], false)) < 0.01, '']);
const pd = pullDelta([1, 0], [2, 0.6], [1.8, 0.6], false), pdf = pullDelta([1, 0], [2, 0.6], [1.8, 0.6], true);
check('dragging back along the cue loads twice the drag (half the travel for full power), Shift a tenth', () => [PULL_GAIN === 2 && Math.abs(pd - 0.4) < 1e-12 && Math.abs(pdf - 0.04) < 1e-12, `${pd} ${pdf}`]);
check('dragging forward unloads', () => [pullDelta([1, 0], [2, 0.6], [2.1, 0.6], false) < 0, '']);

// replay keys
const idle = { active: false, t: 0, duration: 0, rate: 1, paused: false }, run = { active: true, t: 1, duration: 4, rate: 0.5, paused: false };
check('replay: P plays the last shot, or nothing when none is kept', () => [replayKey('p', idle, 2)?.do === 'play' && replayKey('P', idle, 0) === null, '']);
check('replay: P or Escape stops a running replay; Space pauses, then resumes', () => [replayKey('p', run, 2)?.do === 'stop' && replayKey('Escape', run, 2)?.do === 'stop' && replayKey(' ', run, 2)?.do === 'pause' && replayKey(' ', { ...run, paused: true }, 2)?.do === 'resume', '']);
check('replay: [ and ] step the rate and stop at the ends', () => { const r = (k, rate) => /** @type {any} */ (replayKey(k, { ...idle, rate }, 1)).rate; return [r(']', 0.5) === 1 && r('[', 0.5) === 0.25 && r('[', 0.25) === 0.25 && r(']', 1) === 1, '']; });
check('replay: arrows scrub 0.25 s, clamped to the shot', () => { const f = k => /** @type {any} */ (replayKey(k, run, 1)).fraction; return [f('ArrowRight') === 1.25/4 && f('ArrowLeft') === 0.75/4 && /** @type {any} */ (replayKey('ArrowLeft', { ...run, t: 0.1 }, 1)).fraction === 0, '']; });
check('replay: other shot keys are blocked while it runs, and pass through when it does not', () => [replayKey('r', run, 1)?.do === 'block' && replayKey('Enter', run, 1)?.do === 'block' && replayKey('r', idle, 1) === null && replayKey(' ', idle, 1) === null && replayKey('ArrowLeft', idle, 1) === null, '']);

// Steadier aim near the cue ball (issue #7): a plain drag turns at most AIM_CAP per screen pixel.
{
  const { aimFollow, aimFine, snapsOnArm, screenToWorldStep, AIM_CAP, AIM_SNAP } = await import('../src/input/gestures.js');
  const PX = 1/350;   // metres per screen pixel on a desktop-sized table (assumed; the cap itself is in pixels)
  const cue = /** @type {[number, number]} */ ([1, 0.6]);
  const ang = (/** @type {[number, number]} */ p) => Math.atan2(p[1] - cue[1], p[0] - cue[0]);
  const wrapD = (/** @type {number} */ d) => Math.atan2(Math.sin(d), Math.cos(d));
  // 1 cm from the cue ball a 1 px sideways step is about 16° exactly; capped, it turns AIM_CAP
  const near = aimFollow(cue, 0, 0, [cue[0] + 0.01, cue[1] + PX], 1);
  check('aim: close to the cue ball a pixel of drag turns the aim exactly the cap (1°), not the 16° the pointer turned', () => [Math.abs(near - AIM_CAP) < 1e-12 && Math.atan2(PX, 0.01) > 10*AIM_CAP, `${(near*180/Math.PI).toFixed(3)}° (exact would be ${(Math.atan2(PX, 0.01)*180/Math.PI).toFixed(2)}°)`]);
  const far = aimFollow(cue, 0, 0, [cue[0] + 0.5, cue[1] + PX], 1);
  check('aim: far from the cue ball a drag points the cue straight at the pointer', () => [Math.abs(far - Math.atan2(PX, 0.5)) < 1e-15, `${far} vs ${Math.atan2(PX, 0.5)}`]);
  // after passing close by, the lag closes as the pointer moves away
  let phi = 0, at = /** @type {[number, number]} */ ([cue[0] + 0.02, cue[1]]);
  const move = (/** @type {[number, number]} */ to) => { phi = aimFollow(cue, phi, 0, to, Math.hypot(to[0] - at[0], to[1] - at[1])/PX); at = to; };
  for (const to of /** @type {[number, number][]} */ ([[cue[0], cue[1] + 0.02], [cue[0] - 0.02, cue[1]]])) move(to);
  const lag = Math.abs(wrapD(phi - ang(at)));
  for (let k = 1; k <= 60; k++) move([cue[0] - 0.02 - 0.01*k, cue[1] + 0.001*k]);
  check('aim: after passing near the cue ball, the aim lags, then catches up with the pointer once it is well away', () => [lag > 0.5 && Math.abs(wrapD(phi - ang(at))) < 1e-9, `lag ${lag.toFixed(2)} rad, then ${wrapD(phi - ang(at))}`]);
  // Shift refines, leaving an offset; a plain 1 px move after letting go turns the aim no more than that pixel turns the pointer
  {
    let p = /** @type {[number, number]} */ ([cue[0] + 0.5, cue[1]]), aim = 0, off = 0;
    for (let k = 0; k < 20; k++) { const q = /** @type {[number, number]} */ ([p[0], p[1] + PX]); aim += aimFine(cue, p, q, 1); off = wrapD(aim - ang(q)); p = q; }
    const q = /** @type {[number, number]} */ ([p[0], p[1] + PX]), after = aimFollow(cue, aim, off, q, 1), pixel = Math.abs(wrapD(ang(q) - ang(p)));
    const lost = aimFollow(cue, aim, 0, q, 1);   // control: without the offset the refinement is pulled back toward the pointer
    check('aim: letting go of Shift keeps the fine refinement (a plain pixel turns the aim no more than that pixel)', () => [Math.abs(off) > 0.01 && Math.abs(after - aim) <= pixel + 1e-12 && Math.abs(lost - aim) > 2*pixel, `offset ${(off*180/Math.PI).toFixed(2)}°, kept ${((after - aim)*180/Math.PI).toFixed(3)}°, control ${((lost - aim)*180/Math.PI).toFixed(3)}°`]);
  }
  check('aim: Shift near the cue ball is never coarser than a plain drag (a tenth of the cap)', () => { const d = aimFine(cue, [cue[0] + 0.01, cue[1]], [cue[0], cue[1] + 0.01], 5); return [Math.abs(d) <= 5*AIM_CAP*0.1 + 1e-12, `${d}`]; });
  check('aim: arming snaps to the pointer anywhere off the cue ball, not on it, and never with Shift', () => [snapsOnArm(cue, [cue[0] + 0.1, cue[1]], false) && snapsOnArm(cue, [cue[0], cue[1] + AIM_SNAP*1.01], false) && !snapsOnArm(cue, [cue[0] + 0.03, cue[1]], false) && !snapsOnArm(cue, [cue[0] + 0.5, cue[1]], true), '']);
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
