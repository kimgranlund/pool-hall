// The first-run onboarding's app layer: the saved record, where the page opens, the flow's steps, and the controller's
// own pass tests (aim, cue angle), the hand-made call in the calling lesson, and the passes and misses it reports.
import { createController, sendsInto, AIM_HOLD } from '../src/app/controller.js';
import { lessonExample, recordExample, createOnboarding, parseOnboarding, entry, ONBOARDING_KEY, SHOW_ME_AFTER } from '../src/app/onboarding.js';
import { createProgress } from '../src/app/progress.js';
import { createReplay } from '../src/app/replay.js';
import { LESSONS } from '../src/rules/index.js';
import { check } from './helpers.js';

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, m }; };
const play = c => { let n = 0; while (c.model().mode === 'run' && n++ < 20000) c.tick(1/60); };
/** Hold the aim for `s` seconds of frames. */
const hold = (c, s) => { for (let t = 0; t < s; t += 1/60) c.tick(1/60); };
const lessonOn = (key, onboarding) => { const c = createController({ seed: 1, onboarding }); c.newGame('drill', undefined, { drill: key }); return c; };

for (const key of LESSONS) {
  const example = lessonExample(key);
  const replay = createReplay(), live = lessonOn(key, createOnboarding()).model();
  replay.demonstrate(recordExample(key));
  const preview = replay.frame(live, 0);
  replay.seek(1);
  const last = replay.frame(live, 0);
  if (key === 'lesson-aim' || key === 'lesson-angle') hold(example, 1);
  else { example.fire(); play(example); }
  const target = example.model();
  const same = !last ? ['lesson-aim', 'lesson-angle'].includes(key) : last.balls.every((b, i) =>
    b.on === target.balls[i].on && (!b.on || Math.hypot(b.x - target.balls[i].x, b.y - target.balls[i].y) < 0.001));
  check(`Show me: ${key} passes on the standard table`, () => [
    target.match.winner === 0 && preview?.mode === 'aim' && same && replay.count() === 0, target.match.msg]);

}

// ---- the record and where the page opens
{ const st = memory(), o = createOnboarding({ storage: st });
  const fresh = o.state();
  o.begin(); const begun = parseOnboarding(st.getItem(ONBOARDING_KEY));
  check('onboarding: a device with no record is new; Start lessons saves the first lesson as the step',
    () => [fresh.status === 'new' && fresh.step == null && begun?.status === 'started' && begun.step === LESSONS[0], JSON.stringify(begun)]);
  for (const k of LESSONS) o.passed(k);
  const done = o.record();
  check('onboarding: passing every lesson in turn finishes the flow, every lesson ticked, no step left',
    () => [done?.status === 'done' && done.step == null && done.passed.join() === LESSONS.join(), JSON.stringify(done)]);
  const again = createOnboarding({ storage: st }).state();
  check('onboarding: the record is read back on the next visit', () => [again.status === 'done' && again.passed.length === 6, JSON.stringify(again)]);
  o.open('lesson-draw'); o.passed('lesson-draw');
  check('onboarding: a lesson replayed from Settings after the flow is done keeps it done', () => [o.record()?.status === 'done' && o.record()?.step === 'lesson-angle', JSON.stringify(o.record())]); }
{ const bad = ['not json', '{"v":2,"status":"done","step":null,"passed":[]}', '{"v":1,"status":"finished","step":null,"passed":[]}',
    '{"v":1,"status":"started","step":"lesson-jump","passed":[]}', '{"v":1,"status":"started","step":null,"passed":["stop"]}'];
  check('onboarding: an unreadable record (not JSON, another version, unknown status, step or lesson) counts as none',
    () => [bad.every(t => parseOnboarding(t) === null) && parseOnboarding('{"v":1,"status":"skipped","step":null,"passed":["lesson-power","lesson-aim"]}')?.passed.join() === 'lesson-aim,lesson-power', 'passed kept in lesson order']); }
{ const started = { v: 1, status: /** @type {const} */ ('started'), step: /** @type {const} */ ('lesson-draw'), passed: [] };
  const cases = [
    [entry({ record: null, hasProfile: false, link: false }), 'welcome'],
    [entry({ record: null, hasProfile: true, link: false }), null],
    [entry({ record: null, hasProfile: false, link: true }), null],
    [entry({ record: started, hasProfile: true, link: false }), 'resume'],
    [entry({ record: { ...started, status: 'skipped' }, hasProfile: false, link: false }), null],
    [entry({ record: { ...started, status: 'done', step: null }, hasProfile: false, link: false }), null],
  ];
  check('onboarding: the welcome opens on a first visit only, never on a link or for a returning player; a flow left part way resumes',
    () => [cases.every(([got, want]) => got === want), cases.map(c => c[0]).join()]); }
{ const st = memory(), o = createOnboarding({ storage: st });
  o.begin(); o.passed('lesson-aim'); o.passed('lesson-shoot'); o.passed('lesson-power');
  const left = createOnboarding({ storage: st }); const r = left.record();
  check('onboarding: a flow left at step 4 resumes at Draw', () => [r?.status === 'started' && r.step === 'lesson-draw' && entry({ record: r, hasProfile: true, link: false }) === 'resume', JSON.stringify(r)]);
  left.skip();
  check('onboarding: Skip saves skipped and the welcome does not come back', () => [left.record()?.status === 'skipped' && entry({ record: left.record(), hasProfile: false, link: false }) === null, JSON.stringify(left.record())]); }
{ const o = createOnboarding(); o.begin();
  const seen = [];
  for (let i = 0; i < SHOW_ME_AFTER; i++) { seen.push(o.state().showMe); o.missed('lesson-aim', 'Wrong pocket.'); }
  const after = o.state(); o.missed('lesson-power'); const other = o.state().misses;
  o.passed('lesson-aim');
  check('onboarding: a retry hint after three misses on the open step; a pass moves on and clears the misses',
    () => [seen.every(s => !s) && after.showMe && after.feedback === 'Wrong pocket.' && !o.state().feedback && other === SHOW_ME_AFTER && o.state().misses === 0 && !o.state().showMe && o.state().step === 'lesson-shoot', `misses ${after.misses}`]); }
{ const warned = []; const st = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
  const o = createOnboarding({ storage: st, warn: m => warned.push(m) }); o.begin();
  check('onboarding: storage that refuses keeps the flow for this visit and says it is not saved', () => [o.state().step === LESSONS[0] && !o.state().saved && warned.length === 1, warned.join()]); }

// ---- the controller's pass tests
{ const P = { mx: 0, my: 0, ax: 1, ay: 0, half: 0.06 }, R = 0.028, o = { x: -0.5, y: 0 };
  const a = d => [Math.cos(d*Math.PI/180), Math.sin(d*Math.PI/180)];
  check('sendsInto: straight at the mouth goes in; past the mouth less a ball, or away from the pocket, does not',
    () => [sendsInto(o, a(0), P, R) && sendsInto(o, a(3), P, R) && !sendsInto(o, a(4), P, R) && !sendsInto(o, a(180), P, R), 'half 0.06, R 0.028, 0.5 m out: inside 3.7°']); }
{ // aim: the cue starts on the 1's centre, a 12° cut sent wide of the corner; turning it onto the pocket and holding passes
  const ob = createOnboarding(); ob.open('lesson-aim');
  const c = lessonOn('lesson-aim', ob), m0 = c.model(), d = m0.match.drill;
  hold(c, 1);
  const centre = c.model().match.winner;
  // scan the aim from the centre of the 1 and find the window that sends it into the marked corner
  const phi0 = m0.stroke.phi, o = m0.balls.find(b => b.id === 1), p = m0.table.pockets[d.pocket];
  const ok = []; for (let k = -400; k <= 400; k++) { const phi = phi0 + k*0.0005; c.setAim(phi); const g = c.model(), dir = g.contact?.objDir; if (dir && sendsInto(o, dir, p, g.params.R)) ok.push(phi); }
  const mid = ok[Math.floor(ok.length/2)];
  c.setAim(mid); hold(c, AIM_HOLD*0.8); const early = c.model().match.winner;
  c.nudgeAim(0.2); c.tick(1/60); c.setAim(mid); hold(c, AIM_HOLD*0.8); const broken = c.model().match.winner;
  hold(c, AIM_HOLD*0.4); const passed = c.model();
  check('aim lesson: the opening aim (centre of the 1) does not pass; the line held in the pocket for half a second does, a break in the hold starts it again',
    () => [centre == null && ok.length > 0 && early == null && broken == null && passed.match.winner === 0 && passed.over && passed.onboarding?.step === 'lesson-shoot' && passed.onboarding.passed.includes('lesson-aim'),
      `window ${ok.length} steps of 0.0005 rad; ${passed.match.msg}`]);
  // the window is honest: a middle-ball stroke from its middle, at a medium speed, pots the 1 in the marked corner
  const s = lessonOn('lesson-aim'); s.setAim(mid); s.setPower(0.4); s.fire(); play(s);
  check('aim lesson: a stroke from the middle of the passing window pots the 1 (real physics)', () => [s.model().match.winner === 0, s.model().match.msg]); }
{ const ob = createOnboarding(); ob.open('lesson-angle');
  const c = lessonOn('lesson-angle', ob);
  c.setElevation(20); hold(c, 0.2); const low = c.model().match.winner;
  c.beginAdjust(); c.setElevation(30); hold(c, 0.2); const dragging = c.model().match.winner;
  c.endAdjust(); c.tick(1/60); const m = c.model();
  check('cue angle lesson: below the jump zone does not pass; in it passes once the knob is let go, and the jump cue is in hand',
    () => [low == null && dragging == null && m.match.winner === 0 && m.cueSlot === 'jump' && m.onboarding?.passed.includes('lesson-angle'), `${m.match.msg} slot ${m.cueSlot}`]); }
{ // a raised cue, side spin or loaded power must not follow the player into the next lesson, or out of the lessons
  const ob = createOnboarding(); ob.open('lesson-angle');
  const c = lessonOn('lesson-angle', ob);
  const load = () => { c.setElevation(68.8); c.setTip(0.2, -0.3); c.setPower(0.5); };
  const level = () => { const s = c.model().stroke; return s.theta === 0 && s.a === 0 && s.b === 0 && s.pull === 0; };
  c.setElevation(40); c.tick(1/60); load();
  c.newGame('drill', undefined, { drill: 'lesson-call' }); const call = level(), slot = c.model().cueSlot;
  load(); c.newGame('nine'); const left = level();
  load(); c.newGame('eight'); const kept = !level();
  check('lessons: each one opens with a level cue, a centre tip and no power, and so does the game after them; other games keep the stroke',
    () => [call && slot === 'game' && left && kept, JSON.stringify({ call, slot, left, kept })]); }
{ // calling: the stroke waits for a ball and a pocket picked by hand
  const ob = createOnboarding(); ob.open('lesson-call');
  const c = lessonOn('lesson-call', ob), m0 = c.model(), one = m0.balls.find(b => b.id === 1), cue = m0.balls[0];
  // the bottom-right corner: a gentle cut from where ball in hand leaves the cue ball (the side pocket is nearer, but too thin)
  const p = m0.table.pockets.reduce((best, q) => q.mx - q.my > best.mx - best.my ? q : best);
  // the ghost ball for that pocket, aimed from where the cue ball sits
  const ux = p.mx - one.x, uy = p.my - one.y, ul = Math.hypot(ux, uy), gx = one.x - ux/ul*2*m0.params.R, gy = one.y - uy/ul*2*m0.params.R;
  c.setAim(Math.atan2(gy - cue.y, gx - cue.x)); c.setPower(0.4);
  const bare = c.fire(), msg1 = c.model().match.msg;
  c.callBallAt(one.x, one.y); const ballOnly = c.fire(), msg2 = c.model().match.msg;
  c.callPocket(p.i); const shot = c.fire(); play(c);
  const m = c.model();
  check('calling lesson: no stroke until a ball and a pocket are called by hand; then the called pot passes',
    () => [!bare && /Call a ball/.test(msg1) && !ballOnly && /call a pocket/.test(msg2) && shot && m.match.winner === 0 && m.onboarding?.passed.includes('lesson-call'),
      `${msg1} | ${msg2} | ${m.match.msg}`]);
  const g = createController({ seed: 1 }); g.newGame('drill', undefined, { drill: 'lesson-shoot' }); g.setPower(0.3);
  const t = createController({ game: 'straight', seed: 2 }); t.setPower(0.3);
  check('calling lesson: the hand-made call is asked only there; other lessons and called games shoot without one',
    () => [g.fire() && t.fire() && t.lastCall()?.ball != null, `14.1 break called the ${t.lastCall()?.ball} from the aim`]); }
{ // misses are reported: an extra hint after three
  const ob = createOnboarding(); ob.open('lesson-shoot');
  const messages = [];
  const c = createController({ seed: 1, onboarding: ob, onSettled: ({ after }) => messages.push(after.msg) });
  c.newGame('drill', undefined, { drill: 'lesson-shoot' });
  for (let i = 0; i < SHOW_ME_AFTER; i++) { c.setAim(c.model().stroke.phi + 1.2); c.setPower(0.2); c.fire(); play(c); c.choose('again'); }
  const s = c.model().onboarding;
  ob.open('lesson-power');
  c.newGame('drill', undefined, { drill: 'lesson-power' });
  const power = value => { c.setPower(value); c.fire(); play(c); c.choose('again'); return ob.state().feedback; };
  const short = power(0.07), rebound = power(0.45);
  check('lessons: missed strokes keep feedback after reset, including a rebound that finishes short', () =>
    [s?.misses === SHOW_ME_AFTER && s.showMe && s.feedback && s.step === 'lesson-shoot' && /Add power/.test(short) && /hit a cushion/.test(rebound)
      && messages.at(-2) === short && messages.at(-1) === rebound,
      JSON.stringify({ s, short, rebound })]); }
for (const key of ['lesson-call', 'lesson-angle']) {
  const ob = createOnboarding();
  const c = createController({ seed: 1, onboarding: ob, progress: createProgress() });
  ob.open('lesson-shoot');
  c.newGame('drill', undefined, { drill: 'lesson-shoot' });
  const boundary = !c.model().canUndo && !c.undo() && !c.redo();
  c.setAim(c.model().stroke.phi + 1.2); c.setPower(.2); c.fire(); play(c); c.choose('again');
  const attempt = c.undo() && c.redo();
  ob.open(key);
  c.newGame('drill', undefined, { drill: key });
  const atStart = !c.model().canUndo && !c.undo();
  if (key === 'lesson-angle') { c.setElevation(40); hold(c, 1); }
  ob.skip();
  c.newGame('nine');
  check(`lessons: Undo leaves ${key} closed and restores the earlier game`, () =>
    [boundary && attempt && atStart && c.undo() && c.model().match.game === 'eight' && c.redo() && c.model().match.game === 'nine', c.model().match.game]);
}
{ const c = createController({ seed: 1 }); c.newGame('drill', undefined, { drill: 'lesson-aim' });
  check('lessons: a controller without onboarding plays them and shows none', () => [c.model().onboarding === null, 'no onboarding']); }
