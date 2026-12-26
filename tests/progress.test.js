// Experience points and cue unlocks (issue #37): what earns points, what the profile saves and refuses, undo and
// redo, the computer earning nothing, and the controller refusing a locked cue.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { createController } from '../src/app/controller.js';
import { CUE_BUILDS, DEFAULT_LOADOUTS, JUMP_ELEVATION, UNLOCK_ORDER, loadoutUnlocked } from '../src/app/cues.js';
import { FEATS, GAP_CAP_S, PROFILE_KEY, XP, createProgress, featsOf, newProfile, nextUnlock, noCounts, parseProfile, shotCounts, xpOf } from '../src/app/progress.js';
import { seeded } from '../src/rng.js';
import { P, check } from './helpers.js';
import { shot } from './builders.js';

/** @import { ShotRecord } from '../src/contracts' */
/** @import { ShotFacts } from '../src/app/progress.js' */

/** One shot's facts: a legal hit on the called 3, with the given facts and record fields changed.
 * @param {Partial<ShotFacts>} o @param {Partial<ShotRecord>} r @returns {ShotFacts} */
const facts = (o = {}, r = {}) => ({ record: shot({ first: 3, calledBall: 3, calledPocket: 2, ...r }), foul: null, a: 0, b: 0, elevationDeg: 0, slot: 'game', aimHit: 3, aimFull: true, over: false, ...o });
/** Which seats earn. @type {readonly [boolean, boolean]} */ const BOTH = [true, true];
/** @type {readonly [boolean, boolean]} */ const P1 = [true, false];
const same = (/** @type {readonly string[]} */ a, /** @type {readonly string[]} */ b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// --- the cues' unlock data
check('unlocks: every cue has a whole, non-negative unlockXp', () => [Object.values(CUE_BUILDS).every(c => Number.isInteger(c.unlockXp) && c.unlockXp >= 0)]);
check('unlocks: both starting racks are open from the start', () => [DEFAULT_LOADOUTS.every(l => loadoutUnlocked(l, 0))]);
check('unlocks: each slot has an open cue at 0 XP, and some cues are locked', () => [['break', 'jump', 'game', 'straight'].every(k => Object.values(CUE_BUILDS).some(c => c.slots.includes(k) && c.unlockXp === 0)) && UNLOCK_ORDER.length >= 5, String(UNLOCK_ORDER.length)]);
check('unlocks: the unlock order is by points', () => [UNLOCK_ORDER.every((c, i) => i === 0 || UNLOCK_ORDER[i - 1].unlockXp <= c.unlockXp)]);
check('unlocks: nextUnlock names the cheapest locked cue, then null past the last', () => {
  const n0 = nextUnlock(0), last = UNLOCK_ORDER.at(-1).unlockXp;
  return [n0?.at === UNLOCK_ORDER[0].unlockXp && nextUnlock(last) === null, JSON.stringify(n0)];
});

// --- what earns points
check('xp: computed from counts with the XP weights', () => {
  const c = noCounts(); c.seconds = 185; c.racks = 2; c.matches = 1; c.breakAndRuns = 1; c.feats.bank = 3; c.feats.english = 1;
  const want = 3*XP.minute + 2*XP.rack + XP.match + XP.breakAndRun + 3*XP.feat.bank + XP.feat.english;
  return [xpOf(c) === want, `${xpOf(c)} vs ${want}`];
});
check('feats: english is side spin on a shot that pockets', () => [same(featsOf(facts({ a: -0.35 }, { pots: [{ id: 3, pocket: 2 }] })), ['english']) && featsOf(facts({ a: 0.35 })).length === 0 && featsOf(facts({ a: 0.2 }, { pots: [{ id: 3, pocket: 2 }] })).length === 0]);
check('feats: a kick that hits a ball', () => [same(featsOf(facts({}, { kick: true })), ['kick'])]);
check('feats: a bank is the ball hit first pocketed off a cushion', () => [same(featsOf(facts({}, { pots: [{ id: 3, pocket: 2 }], hist: { 3: { cushions: 1, kissed: false } } })), ['bank'])
  && featsOf(facts({}, { pots: [{ id: 3, pocket: 2 }], hist: { 3: { cushions: 0, kissed: false } } })).length === 0]);
check('feats: a combination pockets a ball, not the one hit first, that another ball struck; two balls dropping apart is not one', () => [same(featsOf(facts({}, { first: 3, pots: [{ id: 5, pocket: 1 }], hist: { 5: { cushions: 0, kissed: true } } })), ['combo'])
  && featsOf(facts({}, { first: 3, pots: [{ id: 5, pocket: 1 }], hist: { 5: { cushions: 0, kissed: false } } })).length === 0]);
check('feats: a jump is a jump-cue stroke seen in the air over the ball on its aim line that then hits another ball; the cue angle alone earns nothing (reviews of PR 57)', () => [
  same(featsOf(facts({ slot: 'jump', elevationDeg: 35, aimHit: 4, over: true })), ['jump'])
  && featsOf(facts({ slot: 'jump', elevationDeg: 35, aimHit: 4, over: false })).length === 0   // swerved or squirted round it, or clipped a nearer ball
  && featsOf(facts({ slot: 'jump', elevationDeg: 35, aimHit: 3, over: true })).length === 0  // landed on the ball it was over
  && featsOf(facts({ slot: 'jump', aimHit: 4, over: true }, { first: null })).length === 0
  && featsOf(facts({ slot: 'jump', aimHit: 4, over: true }, { kick: true })).every(f => f !== 'jump')
  && featsOf(facts({ slot: 'game', aimHit: 4, over: true })).every(f => f !== 'jump')]);
check('feats: a massé is the cue above the zone, the tip off centre, and a first hit off the aim line (it curved)', () => [
  same(featsOf(facts({ elevationDeg: JUMP_ELEVATION[1], a: -0.3, aimHit: null })), ['masse'])
  && same(featsOf(facts({ elevationDeg: 70, a: 0.3, aimHit: 4 })), ['masse'])
  && featsOf(facts({ elevationDeg: 70, a: -0.3, aimHit: 3 })).length === 0 && featsOf(facts({ elevationDeg: 70, aimHit: null })).length === 0
  && featsOf(facts({ elevationDeg: 70, b: -0.4, aimHit: null })).length === 0 && featsOf(facts({ elevationDeg: 70, a: 0.3, aimHit: 4, aimFull: false })).length === 0]);
check('feats: none on a push out', () => [featsOf(facts({ a: 0.4 }, { push: true, kick: true, pots: [{ id: 3, pocket: 2 }] })).length === 0]);
check('feats: none on a foul or a break', () => [featsOf(facts({ foul: 'scratch', a: 0.4 }, { kick: true, pots: [{ id: 3, pocket: 2 }] })).length === 0 && featsOf(facts({ a: 0.4 }, { brk: true, pots: [{ id: 3, pocket: 2 }] })).length === 0]);
check('feats: every feat has a weight', () => [FEATS.every(f => XP.feat[f] > 0)]);

// --- wins, and who earns
const ctx = { params: P, rng: seeded(7) }, table = PP.buildTable(P);
const st = (o = {}) => ({ ...RU.newGame('nine', ctx, table, { race: 3 }).state, brk: false, ...o });
const won = (seat, o = {}) => { const s = st(o); s.winner = seat; s.players[seat].racks = o.racks ?? 1; return s; };
check('wins: a rack won by a player counts', () => { const d = shotCounts({ facts: facts(), shooter: 0, earning: BOTH, before: st(), after: won(0) }); return [d.racks === 1 && d.matches === 0]; });
check('wins: the rack that wins the race counts the match too', () => { const d = shotCounts({ facts: facts(), shooter: 0, earning: BOTH, before: st(), after: won(0, { racks: 3 }) }); return [d.racks === 1 && d.matches === 1]; });
check('wins: a break and run counts on top', () => {
  const a = won(0); a.players[0].stats = { ...a.players[0].stats, breakAndRuns: 1 };
  return [shotCounts({ facts: facts(), shooter: 0, earning: BOTH, before: st(), after: a }).breakAndRuns === 1];
});
check('feats: none on a stroke that loses the rack without a foul (8-ball\'s 8 down early); the winner still gets the rack', () => { const d = shotCounts({ facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: won(1) }); return [FEATS.every(f => d.feats[f] === 0) && d.racks === 1, JSON.stringify(d)]; });
check('wins: a rack the computer loses by its own foul is the player\'s', () => { const d = shotCounts({ facts: facts(), shooter: 1, earning: P1, before: st(), after: won(0) }); return [d.racks === 1, JSON.stringify(d)]; });
check('wins: the computer seat earns nothing, its feats included', () => {
  const d = shotCounts({ facts: facts({}, { kick: true }), shooter: 1, earning: P1, before: st(), after: won(1) });
  return [xpOf(d) === 0, JSON.stringify(d)];
});
check('drills earn no feats and no wins: a miss is no foul and a layout can be set again (review of PR 57)', () => { const d = shotCounts({ facts: facts({ slot: 'jump', aimHit: 4 }, { kick: true, pots: [{ id: 3, pocket: 2 }], hist: { 3: { cushions: 1, kissed: false } } }), shooter: 0, earning: BOTH, before: st({ game: 'drill' }), after: won(0, { game: 'drill' }) }); return [xpOf(d) === 0, JSON.stringify(d)]; });

// --- the saved profile
check('profile: a saved profile reads back as it was', () => {
  const p = newProfile(); p.counts.racks = 4; p.counts.feats.kick = 2; p.loadouts = [DEFAULT_LOADOUTS[1], DEFAULT_LOADOUTS[0]];
  const r = parseProfile(JSON.stringify(p)); return [r.problem === null && JSON.stringify(r.profile) === JSON.stringify(p)];
});
check('profile: another version, bad JSON or bad counts are refused whole, with a reason', () => {
  const bad = [JSON.stringify({ v: 2, counts: noCounts() }), '{', JSON.stringify({ v: 1, counts: { ...noCounts(), racks: -1 } }), JSON.stringify({ v: 1, counts: { seconds: 0 } })].map(parseProfile);
  return [bad.every(r => r.problem && xpOf(r.profile.counts) === 0), bad.map(r => r.problem).join('; ')];
});
check('profile: a rack naming a cue that no longer exists is dropped, the counts kept', () => {
  const p = newProfile(); p.counts.racks = 2; const r = parseProfile(JSON.stringify({ ...p, loadouts: [{ ...DEFAULT_LOADOUTS[0], game: 'gone' }, DEFAULT_LOADOUTS[1]] }));
  return [r.profile.loadouts === null && r.profile.counts.racks === 2 && !!r.problem, r.problem ?? ''];
});

/** A Storage stand-in. */
const memStore = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
check('progress: each shot is saved, and a new session reads it back', () => {
  const s = memStore(), p = createProgress({ storage: s, now: () => 0 });
  p.shot(1, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  const q = createProgress({ storage: s });
  return [q.xp() === XP.feat.kick && JSON.parse(s.m.get(PROFILE_KEY)).counts.feats.kick === 1, String(q.xp())];
});
check('progress: time at the table is the gap between strokes, each gap capped', () => {
  let t = 0; const p = createProgress({ now: () => t });
  const go = (tag, at) => { t = at; p.shot(tag, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: st() }); };
  go(1, 0); go(2, 30_000); go(3, 30_000 + 10*60_000);
  return [p.counts().seconds === 30 + GAP_CAP_S, String(p.counts().seconds)];
});
check('progress: undo takes a shot\'s points back, redo gives them again, once', () => {
  const p = createProgress({ now: () => 0 });
  p.shot(7, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: won(0) });
  const full = p.xp(); p.undo(7); const undone = p.xp(); p.undo(7); p.redo(7); p.redo(7);
  return [full === XP.feat.kick + XP.rack && undone === 0 && p.xp() === full, `${full} ${undone} ${p.xp()}`];
});
check('progress: a shot tag counts once', () => { const p = createProgress(); p.shot(1, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: st() }); try { p.shot(1, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: st() }); return [false]; } catch { return [true]; } });
check('progress: storage that throws keeps the profile in memory and warns', () => {
  const warned = []; const s = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const p = createProgress({ storage: s, warn: m => warned.push(m) });
  p.shot(1, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  return [p.xp() === XP.feat.kick && warned.length === 2, warned.join('; ')];
});
check('progress: crossing a threshold names the cue unlocked, once', () => {
  const first = UNLOCK_ORDER[0], p = createProgress(), racks = Math.ceil(first.unlockXp/XP.rack);
  let tag = 0; const seqs = [];
  for (let i = 0; i < racks + 1; i++) { p.shot(++tag, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: won(0) }); seqs.push(p.summary().seq); }
  const s = p.summary();
  return [s.unlocked.includes(first.name) && seqs.filter(q => q === 1).length === 2 && seqs.at(-1) === 1, `${s.unlocked} ${seqs}`];
});

// --- the controller with a profile
const play = c => { let n = 0; while (c.model().mode === 'run' && n++ < 20000) c.tick(1/60); };
check('controller: a locked cue cannot go in the rack, an open one can', () => {
  const c = createController({ game: 'nine', seed: 2, progress: createProgress() }), locked = UNLOCK_ORDER.find(b => b.slots.includes('game'));
  let refused = false; try { c.setCueSlot(0, 'game', locked.id); } catch (e) { refused = /unlocks at/.test(String(e)); }
  c.setCueSlot(0, 'game', 'pl-house');
  return [refused && c.model().loadouts[0].game === 'pl-house' && c.model().xp?.xp === 0, locked.id];
});
check('controller: setLoadouts refuses a rack with a locked cue', () => {
  const c = createController({ game: 'nine', seed: 2, progress: createProgress() }), locked = UNLOCK_ORDER.find(b => b.slots.includes('break'));
  try { c.setLoadouts([{ ...DEFAULT_LOADOUTS[0], break: locked.id }, DEFAULT_LOADOUTS[1]]); return [false, 'accepted']; } catch { return [c.model().loadouts[0].break === DEFAULT_LOADOUTS[0].break]; }
});
check('controller: a rack set is saved in the profile', () => {
  const p = createProgress(), c = createController({ game: 'nine', seed: 2, progress: p });
  c.setCueSlot(1, 'game', 'pl-house');
  return [p.loadouts()?.[1].game === 'pl-house'];
});
check('controller: without a profile every cue is open and model.xp is null', () => {
  const c = createController({ game: 'nine', seed: 2 }); c.setCueSlot(0, 'game', UNLOCK_ORDER.at(-1).id);
  return [c.model().xp === null];
});
{ // a real shot through the controller: counted at rest, taken back by undo, given again by redo
  const seen = [];
  const p = createProgress({ now: () => 0 }), spy = { ...p, shot: (t, o) => { seen.push({ t, o }); return p.shot(t, o); } };
  const c = createController({ game: 'nine', seed: 5, progress: spy });
  c.setAim(0); c.setTip(0.3, 0); c.setPower(0.6); c.fire(); play(c);
  const at = seen[0];
  check('controller: the profile gets the shot at rest, with its tag, record, the spin as played and both states', () => [seen.length === 1 && at.t === 1 && at.o.facts.a === 0.3 && at.o.facts.slot === 'break' && at.o.before.brk && !at.o.after.brk && at.o.facts.record.brk, JSON.stringify({ n: seen.length, a: at?.o.facts.a, slot: at?.o.facts.slot })]);
  // make the shot count for something, then check undo and redo move it
  const p2 = createProgress({ now: () => 0 }), c2 = createController({ game: 'nine', seed: 5, progress: { ...p2, shot: (t, o) => p2.shot(t, { ...o, after: won(0) }) } });
  c2.setAim(0); c2.setPower(0.6); c2.fire(); play(c2);
  const x1 = p2.xp(); c2.undo(); const x0 = p2.xp(); c2.redo(); const x2 = p2.xp(); c2.undo(); c2.undo();
  check('controller: undo takes the shot\'s points back and redo gives them again', () => [x1 === XP.rack && x0 === 0 && x2 === x1 && p2.xp() === 0, `${x1} ${x0} ${x2} ${p2.xp()}`]);
}

// --- review of PR 57
{ // who earns is taken at the stroke: switching Player 2 while the balls roll moves nothing
  let p2human = false; const seen = [];
  const p = createProgress({ now: () => 0, earns: s => s === 0 || p2human });
  const c = createController({ game: 'nine', seed: 5, progress: { ...p, shot: (t, o) => { seen.push(o.earning); return p.shot(t, o); } } });
  c.setAim(0); c.setPower(0.6); c.fire(); p2human = true; play(c);
  check('earning: fixed when the stroke is played, not when the balls stop', () => [JSON.stringify(seen[0]) === '[true,false]', JSON.stringify(seen[0])]);
}
{ // a cue unlocked by a shot leaves the rack when undo takes those points back, and a saved rack is checked on load
  const first = UNLOCK_ORDER[0], slot = first.slots[0];
  const p = createProgress({ now: () => 0 });
  const c = createController({ game: 'nine', seed: 5, progress: { ...p, shot: (t, o) => p.shot(t, { ...o, after: won(0) }) } });
  for (let i = 0; i < Math.ceil(first.unlockXp/XP.rack); i++) { c.setAim(0); c.setPower(0.6); c.fire(); play(c); c.nextRack(); }
  const at = p.xp(); c.setCueSlot(0, slot, first.id);
  c.undo(); c.undo();   // the next rack, then the shot that crossed the threshold
  check('undo: a cue whose points are taken back goes back to the seat\'s starting cue, and the rack is saved so', () => [at >= first.unlockXp && p.xp() < first.unlockXp && c.model().loadouts[0][slot] === DEFAULT_LOADOUTS[0][slot] && p.loadouts()?.[0][slot] === DEFAULT_LOADOUTS[0][slot], `${at} -> ${p.xp()}, ${c.model().loadouts[0][slot]}`]);
  const s = memStore(), q = createProgress({ storage: s }); q.saveLoadouts([{ ...DEFAULT_LOADOUTS[0], [slot]: first.id }, DEFAULT_LOADOUTS[1]]);
  const c2 = createController({ game: 'nine', seed: 5, progress: createProgress({ storage: s }), loadouts: createProgress({ storage: s }).loadouts() });
  check('load: a saved rack holding a cue still locked starts with the seat\'s starting cue there', () => [c2.model().loadouts[0][slot] === DEFAULT_LOADOUTS[0][slot]]);
}
check('massé at exactly the top of the zone: the controller\'s rounded angle reaches the profile (59.999... would miss it)', () => {
  const seen = []; const p = createProgress({ now: () => 0 });
  const c = createController({ game: 'nine', seed: 5, progress: { ...p, shot: (t, o) => { seen.push(o.facts); return p.shot(t, o); } } });
  c.setElevation(JUMP_ELEVATION[1]); c.setAim(0); c.setPower(0.3); c.fire(); play(c);
  return [seen[0].elevationDeg === JUMP_ELEVATION[1] && seen[0].slot === 'break', String(seen[0].elevationDeg)];
});
check('rack points: counted from the start of each rack, match or drill set', () => {
  const p = createProgress({ now: () => 0 }), c = createController({ game: 'nine', seed: 5, progress: { ...p, shot: (t, o) => p.shot(t, { ...o, after: won(0) }) } });
  c.setAim(0); c.setPower(0.6); c.fire(); play(c);
  const r1 = c.model().xp.rack; c.newGame('drill', undefined, { drill: 'stop' });
  return [r1 === XP.rack && c.model().xp.rack === 0, `${r1} ${c.model().xp.rack}`];
});
check('two tabs: each save adds its own change to what the other saved', () => {
  const s = memStore(), a = createProgress({ storage: s, now: () => 0 }), b = createProgress({ storage: s, now: () => 0 });
  a.shot(1, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  b.shot(1, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  b.undo(1); b.redo(1);
  return [JSON.parse(s.m.get(PROFILE_KEY)).counts.feats.kick === 2 && b.xp() === 2*XP.feat.kick, s.m.get(PROFILE_KEY)];
});
check('a profile that cannot be read is backed up before it is replaced', () => {
  const s = memStore(); s.setItem(PROFILE_KEY, JSON.stringify({ v: 2, counts: {} }));
  const p = createProgress({ storage: s, warn: () => {} }); p.saveLoadouts([DEFAULT_LOADOUTS[0], DEFAULT_LOADOUTS[1]]);
  return [JSON.parse(s.m.get(PROFILE_KEY + '.bak')).v === 2 && JSON.parse(s.m.get(PROFILE_KEY)).v === 1];
});
check('saved: false when storage refuses, true when it works', () => {
  const bad = createProgress({ storage: { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } }, warn: () => {} });
  return [!bad.summary().saved && createProgress({ storage: memStore() }).summary().saved && !createProgress().summary().saved];
});
check('unlock notice: time at the table that crosses a threshold names the cue, once per shot', () => {
  const c1 = UNLOCK_ORDER[0], s = memStore(), base = newProfile();
  base.counts.seconds = (c1.unlockXp/XP.minute - 1)*60;   // one minute short
  s.setItem(PROFILE_KEY, JSON.stringify(base));
  let t = 0; const p = createProgress({ storage: s, now: () => t });
  p.shot(1, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: st() });
  const before = p.summary().seq; t = 60_000;
  p.shot(2, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  const sm = p.summary(); return [before === 0 && sm.seq === 1 && sm.unlocked.includes(c1.name), `${before} ${sm.seq} ${sm.unlocked}`];
});

{ // a real jump through the controller: a ball squarely in the way, cleared by a firm jump-cue stroke, earns the feat;
  // the same layout with side on the cue ball, or a level stroke into the ball in the way, does not
  const P0 = PP.DEFAULT_PARAMS, y = P0.W/2;
  const layout = c => { const s = c.snapshot(); const keep = s.balls.filter(b => b.id === 0 || b.id === 1 || b.id === 2);
    for (const b of keep) { Object.assign(b, { on: true, vx: 0, vy: 0, vz: 0, z: 0, wx: 0, wy: 0, wz: 0, pocket: null }); }
    const [cb, b1, b2] = [0, 1, 2].map(id => keep.find(b => b.id === id));
    Object.assign(cb, { x: 1.0, y }); Object.assign(b2, { x: 1.25, y }); Object.assign(b1, { x: 1.9, y: y + 0.004 });
    c.restore({ ...s, balls: keep, match: { ...s.match, brk: false, turn: 0, inHand: 'none' } }); };
  const tryShot = (deg, side, power) => {
    const seen = []; const p = createProgress({ now: () => 0 });
    const c = createController({ game: 'eight', seed: 9, progress: { ...p, shot: (t, o) => { seen.push(o); return p.shot(t, o); } } });
    layout(c); c.setAim(0); c.setElevation(deg); c.setTip(side, 0); c.setPower(power); c.fire(); play(c);
    const o = seen[0]; return { first: o?.facts.record.first, aimHit: o?.facts.aimHit, aimFull: o?.facts.aimFull, over: o?.facts.over, slot: o?.facts.slot, jump: p.counts().feats.jump };
  };
  const jumped = tryShot(45, 0, 0.9), level = tryShot(0, 0, 0.75);
  check('controller: a jump-cue stroke over a ball squarely in the way earns the jump feat, with the aim line\'s ball as the controller saw it', () => [jumped.slot === 'jump' && jumped.aimHit === 2 && jumped.over && jumped.first === 1 && jumped.jump === 1, JSON.stringify(jumped)]);
  check('controller: a level stroke into the ball in the way is not seen in the air and earns no jump', () => [level.first === 2 && !level.over && level.jump === 0, JSON.stringify(level)]);
}
check('two tabs: a tab that did not change the racks keeps the racks the other tab saved', () => {
  const s = memStore(), a = createProgress({ storage: s, now: () => 0 }), b = createProgress({ storage: s, now: () => 0 });
  a.saveLoadouts([{ ...DEFAULT_LOADOUTS[0], game: 'pl-house' }, DEFAULT_LOADOUTS[1]]);
  b.shot(1, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  return [JSON.parse(s.m.get(PROFILE_KEY)).loadouts?.[0].game === 'pl-house'];
});
check('two tabs: points another tab earned are not announced as this shot\'s unlock', () => {
  const s = memStore(), a = createProgress({ storage: s, now: () => 0 }), b = createProgress({ storage: s, now: () => 0 });
  for (let i = 1; i <= Math.ceil(UNLOCK_ORDER[0].unlockXp/XP.rack); i++) a.shot(i, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: won(0) });
  b.shot(1, { facts: facts({ foul: 'scratch' }), shooter: 0, earning: BOTH, before: st(), after: st({ foul: 'scratch' }) });
  return [b.summary().seq === 0 && b.xp() >= UNLOCK_ORDER[0].unlockXp, `${b.summary().seq} ${b.xp()}`];
});
check('rack points: undo of a new rack brings the finished rack\'s points back, and redo clears them again', () => {
  const p = createProgress({ now: () => 0 }), c = createController({ game: 'nine', seed: 5, progress: { ...p, shot: (t, o) => p.shot(t, { ...o, after: won(0) }) } });
  c.setAim(0); c.setPower(0.6); c.fire(); play(c);
  c.newGame('nine'); const fresh = c.model().xp.rack; c.undo(); const back = c.model().xp.rack; c.redo(); const again = c.model().xp.rack;
  return [fresh === 0 && back === XP.rack && again === 0, `${fresh} ${back} ${again}`];
});
{ // fifth review: a cue ball that clips a nearer ball, lands and then hops into the aim-line ball is no jump
  const P0 = PP.DEFAULT_PARAMS, y = P0.W/2, R = P0.R, seen = []; const p = createProgress({ now: () => 0 });
  const c = createController({ game: 'eight', seed: 9, progress: { ...p, shot: (t, o) => { seen.push(o); return p.shot(t, o); } } });
  const s = c.snapshot(), keep = s.balls.filter(b => b.id === 0 || b.id === 1 || b.id === 2);
  for (const b of keep) Object.assign(b, { on: true, vx: 0, vy: 0, vz: 0, z: 0, wx: 0, wy: 0, wz: 0, pocket: null });
  const [cb, b1, b2] = [0, 1, 2].map(id => keep.find(b => b.id === id));
  Object.assign(cb, { x: 1.0, y }); Object.assign(b1, { x: 1.15, y: y + 2.02*R }); Object.assign(b2, { x: 1.6, y });
  c.restore({ ...s, balls: keep, match: { ...s.match, brk: false, turn: 0, inHand: 'none' } });
  c.setAim(0); c.setElevation(40); c.setTip(-0.4, 0); c.setPower(0.9); c.fire(); play(c);   // set so that without the watch's stop (p.done in watchOver) `over` comes out true
  const o = seen[0];
  check('controller: a clip of a nearer ball first stops the watch, so no jump is counted', () => [o.facts.record.first === 1 && o.facts.aimHit === 2 && !o.facts.over && p.counts().feats.jump === 0, JSON.stringify({ first: o.facts.record.first, aimHit: o.facts.aimHit, over: o.facts.over })]);
}
check('two tabs: a failed write after a merge does not add the other tab\'s counts again', () => {
  const s = memStore(), a = createProgress({ storage: s, now: () => 0 }), b = createProgress({ storage: s, now: () => 0, warn: () => {} });
  for (let i = 1; i <= 5; i++) a.shot(i, { facts: facts({}, { kick: true }), shooter: 0, earning: BOTH, before: st(), after: st() });
  const set = s.setItem; s.setItem = () => { throw new Error('quota'); };
  for (let i = 1; i <= 4; i++) b.shot(i, { facts: facts({ foul: 'scratch' }), shooter: 0, earning: BOTH, before: st(), after: st({ foul: 'scratch' }) });
  const during = b.xp(); s.setItem = set; b.saveLoadouts([DEFAULT_LOADOUTS[0], DEFAULT_LOADOUTS[1]]);
  return [during === 5*XP.feat.kick && JSON.parse(s.m.get(PROFILE_KEY)).counts.feats.kick === 5, `${during} ${s.m.get(PROFILE_KEY)}`];
});
check('two tabs: a rack change whose save failed is still written on the next good save', () => {
  const s = memStore(), a = createProgress({ storage: s }), b = createProgress({ storage: s, warn: () => {} });
  a.saveLoadouts([{ ...DEFAULT_LOADOUTS[0], game: 'pl-house' }, DEFAULT_LOADOUTS[1]]);
  const set = s.setItem; s.setItem = () => { throw new Error('quota'); };
  b.saveLoadouts([{ ...DEFAULT_LOADOUTS[0], game: 'pl-meucci-maple' }, DEFAULT_LOADOUTS[1]]);
  s.setItem = set; b.shot(1, { facts: facts(), shooter: 0, earning: BOTH, before: st(), after: st() });
  return [JSON.parse(s.m.get(PROFILE_KEY)).loadouts[0].game === 'pl-meucci-maple'];
});
check('controller: a jump landing on a ball close behind the one it cleared counts at 20 frames a second as at 60 (sixth review)', () => {
  const P0 = PP.DEFAULT_PARAMS, y = P0.W/2, R = P0.R, rows = [];
  const run = (gap, dt) => {
    const seen = []; const p = createProgress({ now: () => 0 });
    const c = createController({ game: 'eight', seed: 9, progress: { ...p, shot: (t, o) => { seen.push(o); return p.shot(t, o); } } });
    const s = c.snapshot(), keep = s.balls.filter(b => b.id === 0 || b.id === 1 || b.id === 2);
    for (const b of keep) Object.assign(b, { on: true, vx: 0, vy: 0, vz: 0, z: 0, wx: 0, wy: 0, wz: 0, pocket: null });
    const [cb, b1, b2] = [0, 1, 2].map(id => keep.find(b => b.id === id));
    Object.assign(cb, { x: 0.5, y }); Object.assign(b2, { x: 0.5 + gap, y }); Object.assign(b1, { x: 0.5 + gap + 2*R + 1e-4, y });
    c.restore({ ...s, balls: keep, match: { ...s.match, brk: false, turn: 0, inHand: 'none' } });
    c.setAim(0); c.setElevation(50); c.setPower(0.9); c.fire(); let n = 0; while (c.model().mode === 'run' && n++ < 4000) c.tick(dt);
    return seen[0] ? p.counts().feats.jump : -1;
  };
  for (let gap = 0.5; gap <= 1.0; gap += 0.05) rows.push([gap.toFixed(2), run(gap, 1/240), run(gap, 0.05)]);
  const jumps = rows.filter(r => r[1] === 1).length;
  return [jumps > 0 && rows.every(r => r[1] === r[2]), JSON.stringify(rows)];
});
