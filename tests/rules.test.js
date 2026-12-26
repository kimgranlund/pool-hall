// Rules engine: scripted shot records for each game, then real physics breaks for all six.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { P, check } from './helpers.js';
import { ball, keysOf, must, off, pot, referee, shot, toGame } from './builders.js';

/** @import { FoulKind, GameKey, PhysicsEvent, ShotRecord } from '../src/contracts' */
/** @import { Game } from './builders.js' */

const { ctx, table, fresh: newGame, res, choose } = referee(7);
/** A new match past any opening choice. @param {GameKey} game @param {Parameters<typeof newGame>[1]} [opts] */
const fresh = (game, opts) => { const g = newGame(game, opts); return g.st.choice ? choose(g, g.st.choice.options[0].id) : g; };

// --- 8-ball
{ let g = fresh('eight');
  g = res(g, shot({ brk: true, first: 1, railBalls: [2, 3], railAfter: true }));
  const offered = !!g.st.choice && g.st.turn === 1;
  check('8-ball: break with <4 rails and nothing down offers re-break', () => [offered && /^Illegal break\. Fewer than four balls reached a rail\./.test(g.st.msg), g.st.msg]);
  g = choose(g, 'accept'); const accepted = g.st.turn === 1 && !g.st.brk;
  check('8-ball: accepting the table gives the shot to the opponent', () => [accepted]);
  g.st.turn = 0;
  g = res(g, shot({ first: 3, pots: [pot(g, 3, 2)], calledBall: 3, calledPocket: 2, legalBefore: [1,2,3,4,5,6,7,9,10,11,12,13,14,15] }));
  const groups = g.st.players[0].group === 'solids' && g.st.players[1].group === 'stripes' && g.st.turn === 0;
  check('8-ball: first called pot assigns groups', () => [groups]);
  g = res(g, shot({ first: 9, legalBefore: [1,2,4,5,6,7] })); const f = g.st;
  check('8-ball: hitting the other group first is a foul, ball in hand anywhere', () => [f.turn === 1 && f.inHand === 'anywhere', f.msg]);
  g.st.turn = 0; off(g, [1, 2, 4, 5, 6, 7]);
  g = res(g, shot({ first: 8, pots: [pot(g, 8, 1)], calledBall: 8, calledPocket: 1, legalBefore: [8] })); const w = g.st;
  check('8-ball: called 8 after clearing the group wins', () => [w.winner === 0, w.msg]); }
{ let g = fresh('eight'); g.st.brk = false; g.st.players[0].group = 'solids'; g.st.players[1].group = 'stripes';
  g = res(g, shot({ first: 2, pots: [pot(g, 8, 0)], calledBall: 2, calledPocket: 3, legalBefore: [1,2,3,4,5,6,7] }));
  check('8-ball: 8 down early loses', () => [g.st.winner === 1, g.st.msg]); }
// --- kick shots: the aim line meets a rail first, so the stroke has no ball on it; a picked pocket then calls
// the first ball the cue ball hits (WPA: a rail before contact is legal), instead of leaving the shot uncalled
{ const kick = (/** @type {Game} */ g, /** @type {number} */ objId, /** @type {number} */ pocket, /** @type {number[]} */ legal) => {
    const aim = { hit: null, ghost: { x: 0, y: 0 }, objDir: null };
    const call = RU.buildCall(RU.GAMES.eight, g.st, g.balls, aim, { ball: null, pocket }, false, table.pockets);
    /** @type {PhysicsEvent[]} */ const ev = [{ type: 'cushion', t: 0.1, ids: [0] }, { type: 'ball', t: 0.2, ids: [0, objId] }, { type: 'pocket', t: 0.5, ids: [objId], pocket }];
    off(g, [objId]);
    return res(g, RU.shotRecord(ev, g.st, { ...call, legalBefore: legal }));
  };
  let g = fresh('eight'); g.st.brk = false; g.st.turn = 0;
  g = kick(g, 3, 2, [1,2,3,4,5,6,7,9,10,11,12,13,14,15]);
  check('8-ball: one-rail kick into the called pocket counts (open table takes the group)', () => [g.st.turn === 0 && !g.st.foul && g.st.players[0].group === 'solids', g.st.msg]);
  g.st.turn = 0; off(g, [1, 2, 4, 5, 6, 7]);
  g = kick(g, 8, 1, [8]);
  check('8-ball: kicking the 8 into the called pocket wins', () => [g.st.winner === 0, g.st.msg]);
  let u = fresh('eight'); u.st.brk = false; u.st.turn = 0;
  const call = RU.buildCall(RU.GAMES.eight, u.st, u.balls, { hit: null, ghost: { x: 0, y: 0 }, objDir: null }, { ball: null, pocket: null }, false, table.pockets);
  const rec = RU.shotRecord([{ type: 'cushion', t: 0.1, ids: [0] }, { type: 'ball', t: 0.2, ids: [0, 3] }, { type: 'pocket', t: 0.5, ids: [3], pocket: 2 }], u.st, call);
  check('8-ball: a kick with no pocket picked stays uncalled', () => [rec.calledBall === null && rec.calledPocket === null]);
  const pk = { ball: null, pocket: 2, push: false, lowestBefore: 1, legalBefore: [] };
  const direct = RU.shotRecord([{ type: 'ball', t: 0.2, ids: [0, 3] }, { type: 'pocket', t: 0.5, ids: [3], pocket: 2 }], u.st, pk);
  check('a direct hit whose aim line missed the ball is not a kick: no ball is called after the fact', () => [direct.calledBall === null && !direct.calledAtContact]);
  const miss = RU.shotRecord([{ type: 'cushion', t: 0.1, ids: [0] }], u.st, pk);
  check('shotRecord.kick: cue ball to a cushion and then a ball is a kick; a direct hit or a kick that hits nothing is not (issue #37)', () => [rec.kick && !direct.kick && !miss.kick, `${rec.kick} ${direct.kick} ${miss.kick}`]);
  let w = fresh('eight'); w.st.brk = false; w.st.turn = 0; w.st.players[0].group = 'solids'; w.st.players[1].group = 'stripes';
  w = kick(w, 11, 2, [1,2,3,4,5,6,7]);
  check('8-ball: a kick that hits the other group first is still a foul', () => [w.st.foul === 'wrong-first' && w.st.turn === 1, w.st.msg]);
  let b = fresh('bank'); b.st.brk = false; b.st.turn = 0;
  /** @type {PhysicsEvent[]} */ const bev = [{ type: 'cushion', t: 0.1, ids: [0] }, { type: 'ball', t: 0.2, ids: [0, 4] }, { type: 'cushion', t: 0.3, ids: [4] }, { type: 'pocket', t: 0.6, ids: [4], pocket: 2 }];
  off(b, [4]); b = res(b, RU.shotRecord(bev, b.st, pk));
  check('bank: a kick with only a pocket picked is not a called bank, and says to call the ball', () => [b.st.players[0].score === 0 && b.st.turn === 1 && b.st.msg.includes('call the ball'), b.st.msg]);
  const late = RU.shotRecord([{ type: 'ball', t: 0.2, ids: [0, 3] }, { type: 'cushion', t: 0.3, ids: [0] }, { type: 'pocket', t: 0.5, ids: [3], pocket: 2 }], u.st, pk);
  check('a cue-ball rail after first contact is not a kick', () => [late.calledBall === null && !late.calledAtContact]);
  const jaw = RU.shotRecord([{ type: 'jaw', t: 0.1, ids: [0] }, { type: 'ball', t: 0.2, ids: [0, 3] }, { type: 'pocket', t: 0.5, ids: [3], pocket: 2 }], u.st, pk);
  check('a jaw before first contact counts as a kick', () => [jaw.calledBall === 3 && jaw.calledAtContact]);
  const named = RU.shotRecord([{ type: 'cushion', t: 0.1, ids: [0] }, { type: 'ball', t: 0.2, ids: [0, 3] }, { type: 'pocket', t: 0.5, ids: [3], pocket: 2 }], u.st, { ...pk, ball: 5 });
  check('a kick keeps a ball called at the stroke', () => [named.calledBall === 5 && !named.calledAtContact]);
  let s = fresh('straight', { goal: 150 }); s.st.brk = false; s.st.turn = 0;
  /** @type {PhysicsEvent[]} */ const sev = [{ type: 'cushion', t: 0.1, ids: [0] }, { type: 'ball', t: 0.2, ids: [0, 6] }, { type: 'pocket', t: 0.5, ids: [6], pocket: 4 }];
  off(s, [6]); s = res(s, RU.shotRecord(sev, s.st, { ...pk, pocket: 4 }));
  check('14.1: a kick into the picked pocket scores', () => [s.st.players[0].score === 1 && s.st.turn === 0, s.st.msg]); }
// --- 9-ball
{ let g = fresh('nine');
  g = res(g, shot({ brk: true, first: 1, pots: [pot(g, 4, 0)], lowestBefore: 1 })); const a = g.st;
  check('9-ball: ball on a legal break keeps the table and allows a push out', () => [a.turn === 0 && a.pushAvail]);
  g = res(g, shot({ first: 3, lowestBefore: 1 })); const b = g.st;
  check('9-ball: wrong ball first fouls, ball in hand', () => [b.turn === 1 && b.inHand === 'anywhere' && b.players[0].fouls === 1, b.msg]);
  g.st.turn = 0;
  g = res(g, shot({ first: 1, pots: [pot(g, 9, 3)], lowestBefore: 1 }));
  check('9-ball: combo on the 9 wins', () => [g.st.winner === 0, g.st.msg]); }
{ let g = fresh('nine'); g.st.brk = false;
  for (let i = 0; i < 3; i++) { g.st.turn = 0; g = res(g, shot({ scratch: true, first: 1, lowestBefore: 1 })); }
  check('9-ball: three consecutive fouls lose the rack', () => [g.st.winner === 1 && g.st.msg === 'Player 1 committed three consecutive fouls.', g.st.msg]); }
{ let g = fresh('nine'); g = res(g, shot({ brk: true, first: 1, railBalls: [1, 2, 3, 4], lowestBefore: 1 }));
  g = res(g, shot({ first: 5, railAfter: false, lowestBefore: 1, push: true })); const a = g.st;
  check('9-ball: push out is not a foul and gives the opponent the choice', () => [a.choice?.prompt === 'Player 2 pushed out. Player 1, who shoots next?' && a.choice.options[1].label === 'Let Player 2 shoot' && a.turn === 0 && a.players[1].fouls === 0, a.msg]);
  g = choose(g, 'give'); check('9-ball: handing back returns the shot to the pusher', () => [g.st.turn === 1]); }
// --- 10-ball
{ let g = fresh('ten'); g.st.brk = false;
  g = res(g, shot({ first: 1, pots: [pot(g, 1, 4)], calledBall: 1, calledPocket: 0, lowestBefore: 1 })); const a = g.st;
  check('10-ball: ball in the wrong pocket gives the opponent shoot-or-hand-back', () => [a.choice?.prompt === 'Player 1 missed the called shot. Player 2, who shoots next?' && a.choice.options[1].label === 'Let Player 1 shoot' && a.turn === 1 && choose(g, 'give').st.turn === 0 && choose(g, 'take').st.turn === 1, a.msg]);
  g = choose(g, 'take');
  g = res(g, shot({ first: 2, pots: [pot(g, 10, 2)], calledBall: 4, calledPocket: 2, lowestBefore: 2 }));
  check('10-ball: uncalled 10 is spotted, not a win', () => [g.st.winner == null && ball(g, 10).on, g.st.msg]); }
// --- 14.1
{ let g = fresh('straight', { goal: 3 });
  g = res(g, shot({ brk: true, first: 1, railBalls: [1], railAfter: true })); const a = g.st;
  const rerack = choose(g, 'rerack').st;
  g = choose(g, 'accept');
  check('14.1: a breaking violation costs 2 points with either choice', () => [
    a.choice?.prompt === 'Player 1 loses 2 points for a breaking violation. Player 2, choose how to continue.' &&
    a.choice.options[1].label === 'Rerack for Player 1 to break' && rerack.brk && rerack.turn === 0 && rerack.players[0].score === -2 &&
    !g.st.brk && g.st.turn === 1 && g.st.players[0].score === -2, a.msg]);
  const t = g.st.turn;
  g = res(g, shot({ first: 2, pots: [pot(g, 2, 0), pot(g, 7, 1)], calledBall: 2, calledPocket: 0 })); const b = g.st;
  check('14.1: called ball scores every ball made, and the status gives the points alone', () => [b.players[t].score === 2 && b.turn === t && b.msg === '+2', b.msg]);
  for (const x of g.balls) if (x.id !== 0 && x.id !== 15 && x.on) x.on = false;
  g = res(g, shot({ first: 3, pots: [{ id: 3, pocket: 1 }], calledBall: 3, calledPocket: 1 }));
  check('14.1: reaching the goal wins', () => [g.st.winner === t && g.st.msg === 'Player 2 reaches 3 points.', g.st.msg]); }
{ let g = fresh('straight', { goal: 150 }); g.st.brk = false;
  for (const x of g.balls) if (x.id > 2) x.on = false;
  g = res(g, shot({ first: 1, pots: [pot(g, 1, 0)], calledBall: 1, calledPocket: 0 }));
  const n = g.balls.filter(b => b.on && b.id).length;
  check('14.1: last-but-one ball triggers a 14-ball rerack, and the status says so', () => [n === 15 && g.st.msg === '+1. Rerack.' && g.st.inHand === 'none', `${n} balls; ${g.st.msg}`]); }
{ let g = fresh('straight', { goal: 150 }); g.st.brk = false;
  const slot = { x: ball(g, 5).x, y: ball(g, 5).y };   // a rack slot the rerack fills
  for (const x of g.balls) if (x.id > 2) x.on = false;
  Object.assign(ball(g, 0), slot);
  g = res(g, shot({ first: 1, pots: [pot(g, 1, 0)], calledBall: 1, calledPocket: 0 }));
  check('14.1: a cue ball in the rack area at the rerack gives ball in hand behind the head string', () => [g.st.inHand === 'kitchen-rerack' && g.st.turn === 0 && g.st.msg === '+1. Rerack. Ball in hand behind the head string.', `${g.st.inHand}; ${g.st.msg}`]); }
{ let g = fresh('straight', { goal: 150 }); g.st.brk = false;
  for (let i = 0; i < 3; i++) { g.st.turn = 0; g = res(g, shot({ first: 1, railAfter: false })); }
  check('14.1: third consecutive foul costs 1 + 1 + 16 and forces a re-break', () => [g.st.players[0].score === -18 && g.st.brk, String(g.st.players[0].score)]); }
// --- one-pocket
{ let g = fresh('onepocket');
  const mine = must(g.st.players[0].pocket), theirs = must(g.st.players[1].pocket);
  check('one-pocket: players get the two foot corners', () => [[mine, theirs].every(p => RU.FOOT_POCKETS.some(f => f === p)) && mine !== theirs]);
  g = res(g, shot({ brk: true, first: 1, pots: [pot(g, 3, mine), pot(g, 4, theirs), pot(g, 5, 4)] })); const a = g;
  check('one-pocket: own pocket scores, opponent pocket scores for them, others spotted', () => [a.st.players[0].score === 1 && a.st.players[1].score === 1 && ball(a, 5).on && a.st.turn === 0]);
  g = res(g, shot({ scratch: true, first: 2 }));
  check('one-pocket: foul costs a ball (spotted) and gives ball in hand in the kitchen', () => [g.st.players[0].score === 0 && g.st.inHand === 'kitchen' && ball(g, 3).on, g.st.msg]); }
// --- bank
{ let g = fresh('bank'); g.st.brk = false;
  g = res(g, shot({ first: 4, pots: [pot(g, 4, 3)], calledBall: 4, calledPocket: 3, hist: { 4: { cushions: 1, kissed: false } } })); const a = g.st;
  check('bank: one-rail bank in the called pocket scores', () => [a.players[0].score === 1 && a.turn === 0]);
  g = res(g, shot({ first: 5, pots: [pot(g, 5, 3)], calledBall: 5, calledPocket: 3, hist: { 5: { cushions: 0, kissed: false } } })); const b = g;
  check('bank: straight-in ball is spotted, turn passes', () => [b.st.players[0].score === 1 && b.st.turn === 1 && ball(b, 5).on, b.st.msg]);
  g = res(g, shot({ first: 6, pots: [pot(g, 6, 1)], calledBall: 6, calledPocket: 1, hist: { 6: { cushions: 2, kissed: true } } }));
  check('bank: kissed bank does not count', () => [g.st.players[1].score === 0 && g.st.turn === 0, g.st.msg]); }
// --- shotRecord from real events
{ const g = fresh('bank'); g.st.brk = false;
  /** @type {PhysicsEvent[]} */ const ev = [ { type: 'ball', t: 0.1, ids: [0, 4] }, { type: 'cushion', t: 0.3, ids: [4] }, { type: 'cushion', t: 0.32, ids: [0] }, { type: 'pocket', t: 0.6, ids: [4], pocket: 2 } ];
  const s = RU.shotRecord(ev, g.st, { ball: 4, pocket: 2, push: false, lowestBefore: 1, legalBefore: [] });
  check('shotRecord: first contact, rail, bank history, pocket', () => [s.first === 4 && s.railAfter && s.hist[4].cushions === 1 && !s.hist[4].kissed && s.pots[0].pocket === 2]);
  // a cue ball landing on top of its first ball meets it twice in one instant (the slate bounces it back): one hit, not a
  // kiss (review of PR 43); the cue ball meeting it again later is a kiss, as before
  /** @type {PhysicsEvent[]} */ const land = [ { type: 'ball', t: 0.1, ids: [0, 4] }, { type: 'ball', t: 0.1, ids: [4, 0] }, { type: 'cushion', t: 0.3, ids: [4] } ];
  const s2 = RU.shotRecord(land, g.st, { ball: 4, pocket: 2, push: false, lowestBefore: 1, legalBefore: [] });
  const s3 = RU.shotRecord([...land.slice(0, 1), { type: 'ball', t: 0.15, ids: [0, 4] }], g.st, { ball: 4, pocket: 2, push: false, lowestBefore: 1, legalBefore: [] });
  check('shotRecord: two cue-ball contacts with the first ball at one instant are one hit; a later one is a kiss', () => [s2.first === 4 && !s2.hist[4].kissed && s3.hist[4].kissed]); }
// --- the reducer never mutates its inputs, and its state survives a structured clone (undo, workers)
{ const g = fresh('nine'); const st0 = structuredClone(g.st), balls0 = structuredClone(g.balls);
  const out = RU.resolve(g.st, g.balls, shot({ brk: true, first: 1, railBalls: [1, 2, 3, 4], pots: [{ id: 4, pocket: 0 }], lowestBefore: 1 }), ctx);
  check('reducer: inputs unchanged, outputs are plain data', () => [JSON.stringify(g.st) === JSON.stringify(st0) && JSON.stringify(g.balls) === JSON.stringify(balls0) && JSON.stringify(structuredClone(out)) === JSON.stringify(out)]); }
// --- real physics breaks for every game: no exceptions, sane states
const rng = seeded(11);
for (const game of keysOf(RU.GAMES)) {
  /** @type {{ err: string | null, msg: string }[]} */ const results = [];
  for (let trial = 0; trial < 5; trial++) {
    let g = fresh(game, { goal: 50 });
    const w = PP.createWorld({ balls: g.balls.map(PP.cloneBall) });
    const call = RU.buildCall(RU.GAMES[game], g.st, w.balls, PP.aimQuery(P, w.balls, 0), { ball: null, pocket: null }, false, table.pockets);
    PP.strike(P, w.balls[0], { phi: (rng() - 0.5)*0.02, theta: 0, a: 0, b: 0, V: 7 });
    let n = 0; while (PP.anyMoving(w) && n++ < 60000) PP.step(w);
    const s = RU.shotRecord(w.events, g.st, call);
    /** @type {string | null} */ let err = null; try { g = toGame(RU.resolve(g.st, w.balls, s, ctx)); if (g.st.choice) g = choose(g, g.st.choice.options[0].id); } catch (e) { err = String(e); }
    results.push({ err, msg: g.st.msg });
  }
  check(`${RU.GAMES[game].name}: physics break resolves`, () => [results.every(r => !r.err && typeof r.msg === 'string'), results.map(r => r.err || r.msg).join(' | ')]);
}

// 14.1 rack outline: drawn round the rack, every ball inside it with at least R of room, apex toward the head
{ const RU2 = await import('../src/rules/index.js'), LAY = await import('../src/rules/layout.js');
  const P2 = (await import('../src/physics/index.js')).DEFAULT_PARAMS;
  const poly = must(RU2.GAMES.straight.rackOutline)(P2);
  const inside = (/** @type {number} */ x, /** @type {number} */ y) => poly.every((a, i) => { const b = poly[(i + 1) % 3], c = poly[(i + 2) % 3];
    const s = (b[0] - a[0])*(y - a[1]) - (b[1] - a[1])*(x - a[0]), sc = (b[0] - a[0])*(c[1] - a[1]) - (b[1] - a[1])*(c[0] - a[0]);
    return Math.sign(s) === Math.sign(sc) && Math.abs(s)/Math.hypot(b[0] - a[0], b[1] - a[1]) >= P2.R; });
  const sl = LAY.slots(P2, LAY.TRI15);
  check('14.1: the rack outline holds all 15 rack slots with a ball radius of room', () => [poly.length === 3 && sl.every(s => inside(s.x, s.y)), JSON.stringify(poly)]);
  check('14.1: the outline apex sits just head-side of the foot spot', () => { const ax = Math.min(...poly.map(p => p[0])), F = LAY.footSpot(P2); return [ax < F.x && F.x - ax < 3*P2.R, `${(F.x - ax).toFixed(4)} m`]; });
  check('only 14.1 draws a rack outline', () => [Object.entries(RU2.GAMES).every(([k, g]) => (g.rackOutline !== null) === (k === 'straight')), Object.keys(RU2.GAMES).join()]); }

// --- foul taxonomy: every FoulKind is reported as data, and every kind has a shot that produces it
{ const { FOUL_TEXT } = await import('../src/rules/outcome.js');
  const open = (/** @type {GameKey} */ game) => { const g = fresh(game); g.st.brk = false; g.st.turn = 0; return g; };
  /** @type {[label: string, game: GameKey, shot: Partial<ShotRecord>, kind: FoulKind | null][]} */
  const cases = [
    ['scratch', 'nine', { first: 1, scratch: true }, 'scratch'],
    ['scratch on the break', 'eight', { brk: true, first: 1, scratch: true }, 'break-scratch'],
    ['no ball hit', 'nine', { first: null }, 'no-hit'],
    ['wrong ball first', 'nine', { first: 3, lowestBefore: 1 }, 'wrong-first'],
    ['no rail after contact', 'nine', { first: 1, railAfter: false }, 'no-rail'],
    ['illegal break', 'nine', { brk: true, first: 1, railBalls: [] }, 'illegal-break'],
    ['clean miss', 'nine', { first: 1 }, null],
    ['one-pocket scratch costs a ball', 'onepocket', { first: 1, scratch: true }, 'scratch'],
    ['bank pool no rail', 'bank', { first: 1, railAfter: false }, 'no-rail'],
    ['14.1 scratch on the break', 'straight', { brk: true, first: 1, scratch: true }, 'break-scratch'],
    ['an object ball off the table', 'nine', { first: 1, jumped: [3] }, 'jumped'],
  ];
  const seen = new Set();
  for (const [label, game, s, want] of cases) {
    const g0 = open(game); if (s.brk) g0.st.brk = true;
    const g = res(g0, shot(s));
    if (g.st.foul) seen.add(g.st.foul);
    check(`foul kind: ${label} (${game}) reports ${want}`, () => [g.st.foul === want, `${g.st.foul}; ${g.st.msg}`]);
  }
  const kinds = Object.keys(FOUL_TEXT);
  check('foul kind: every FoulKind is produced by a case above', () => [kinds.every(k => seen.has(k)), kinds.filter(k => !seen.has(k)).join()]);

  let g = open('nine'); g = res(g, shot({ first: null })); g.st.turn = 0; g = res(g, shot({ first: 1 }));
  check('foul kind: the next legal shot clears it', () => [g.st.foul === null, String(g.st.foul)]);
  g = open('nine');
  for (let i = 0; i < 3; i++) { g.st.turn = 0; g = res(g, shot({ first: null })); }
  check('foul kind: a third consecutive foul ends the rack and keeps its kind', () => [g.st.winner === 1 && g.st.foul === 'no-hit', `${g.st.winner} ${g.st.foul}`]);
  g = open('nine'); g = res(g, shot({ first: 3, lowestBefore: 1 }));
  check('foul kind: the message is rendered from the kind', () => [g.st.msg.startsWith(`Foul: ${FOUL_TEXT['wrong-first']} (lowest is the 1)`), g.st.msg]);
}

// a ball off the table (issue #10): the cue ball off is a scratch; an object ball off is a foul and comes back on the
// foot spot before the game rules look, so a jumped 9 never wins
{ const rec = RU.shotRecord([{ type: 'ball', t: 0.1, ids: [0, 1] }, { type: 'off', t: 0.3, ids: [9] }, { type: 'off', t: 0.4, ids: [0] }], fresh('nine').st, { ball: null, pocket: null, push: false, lowestBefore: 1, legalBefore: [1] });
  check('jumped: the record lists the object ball off the table, and the cue ball off is a scratch', () => [rec.scratch && JSON.stringify(rec.jumped) === '[9]', JSON.stringify(rec)]);
  const g0 = fresh('nine'); g0.st.brk = false; g0.st.turn = 0;
  const nine = ball(g0, 9); nine.on = false; nine.pocket = null;
  const g = res(g0, shot({ first: 1, jumped: [9] })), n9 = ball(g, 9);
  check('jumped: a 9 off the table is spotted, the shot is a foul, and nobody wins', () => [n9.on && g.st.returned?.[0] === 9 && /The 9 is back .*foot spot/.test(g.st.msg) && g.st.foul === 'jumped' && g.st.winner == null && g.st.turn === 1, g.st.msg]);
}
// the auto call aims at the pocket's mouth, not its drawn hole (whose centre sits shelf + r behind the mouth): a ball
// sent along a shallow line, 6 deg off the rail, straight at a side mouth is called for that side pocket
{ const g = fresh('eight'), tb = PP.buildTable(P);
  for (const p of tb.pockets.filter(q => q.kind === 'side')) for (const sx of [-1, 1]) {
    const ox = p.mx + sx*0.5, oy = p.my - p.ay*0.05, ux = (p.mx - ox), uy = (p.my - oy), l = Math.hypot(ux, uy);
    const balls = [PP.makeBall(0, ox - ux/l*0.3, oy - uy/l*0.3), PP.makeBall(3, ox, oy)];
    const call = RU.buildCall(RU.GAMES.eight, { ...g.st, brk: false }, balls, PP.aimQuery(P, balls, Math.atan2(uy, ux)), { ball: null, pocket: null }, false, tb.pockets);
    check(`auto call: a shallow line at the ${p.name} mouth from the ${sx < 0 ? 'left' : 'right'} calls that pocket`, () => [call.pocket === p.i, `called ${call.pocket}`]);
  } }
// a ball hanging in the jaws, at or past the mouth chord but short of the slate lip, sent into the pocket straight or
// cut up to 80 deg off its axis, on or off the axis, is called for that pocket at every preset (review of PR 32: aiming
// at the mouth centre called a neighbour, and an angle to any point in a side hole is nearer a corner for a thin cut)
for (const cfg of Object.values(PP.POCKETS)) {
  const g = fresh('eight'), tb = PP.buildTable(P, cfg), bad = /** @type {string[]} */ ([]); let n = 0;
  for (const p of tb.pockets) for (const dep of [0, 0.002, p.shelf*0.9]) for (const lat of [0, 0.4]) for (const off of [0, 30, -30, 60, -60, 80, -80]) {
    const ox = p.mx + p.ax*dep + p.ay*lat*p.half, oy = p.my + p.ay*dep - p.ax*lat*p.half;
    const t = Math.atan2(p.ay, p.ax) + off*Math.PI/180, ux = Math.cos(t), uy = Math.sin(t);
    const balls = [PP.makeBall(0, ox - ux*0.4, oy - uy*0.4), PP.makeBall(3, ox, oy)];
    const aim = PP.aimQuery(P, balls, t);
    if (aim.hit !== 3) continue;
    n++;
    const call = RU.buildCall(RU.GAMES.eight, { ...g.st, brk: false }, balls, aim, { ball: null, pocket: null }, false, tb.pockets);
    if (call.pocket !== p.i) bad.push(`${p.name} ${(dep*1000).toFixed(1)}mm lat ${lat} ${off}deg -> ${call.pocket}`);
  }
  check(`auto call (${cfg.name}): a ball hanging in a mouth, cut up to 80 deg, is called for that pocket`, () => [n > 150 && bad.length === 0, `${n} cases; ${bad.slice(0, 4).join('; ')}`]);
}
// a ball off the table on a break or a push out (issue #16): object balls can now leave the slate in a played shot, so
// the breaks of 8-ball, bank and one-pocket and the 9/10-ball push out check for one too (WPA: a foul)
{ const brkJump = (/** @type {GameKey} */ game) => { const g = fresh(game); g.st.turn = 0; off(g, [5]); return res(g, shot({ brk: true, first: 1, jumped: [5], railBalls: [2, 3, 4, 6], railAfter: true })); };
  const e = brkJump('eight'), e5 = ball(e, 5);
  check('jumped on the break: 8-ball, a foul, ball in hand behind the head string, the ball spotted', () => [e.st.foul === 'jumped' && e.st.turn === 1 && e.st.inHand === 'kitchen' && !e.st.brk && e5.on, e.st.msg]);
  const b = brkJump('bank');
  check('jumped on the break: bank pool, a foul that owes a ball, the ball spotted', () => [b.st.foul === 'jumped' && b.st.turn === 1 && !b.st.brk && b.st.players[0].score === -1 && b.st.players[0].fouls === 1 && ball(b, 5).on, `${b.st.msg} score ${b.st.players[0].score}`]);
  const o = brkJump('onepocket');
  check('jumped on the break: one-pocket, a foul', () => [o.st.foul === 'jumped' && o.st.turn === 1, o.st.msg]);
  for (const game of /** @type {const} */ (['nine', 'ten'])) {
    const g = fresh(game); g.st.brk = false; g.st.turn = 0; g.st.pushAvail = true; off(g, [5]);
    const p = res(g, shot({ push: true, first: null, jumped: [5], railAfter: false }));
    check(`jumped on a push out: ${game}, a foul, not a push`, () => [p.st.foul === 'jumped' && p.st.turn === 1 && !p.st.choice, p.st.msg]);
  }
  const g = fresh('nine'); g.st.brk = false; g.st.turn = 0; g.st.pushAvail = true;
  const clean = res(g, shot({ push: true, first: null, railAfter: false }));
  check('push out (control): with nothing off the table it is still a legal push', () => [!clean.st.foul && !!clean.st.choice, clean.st.msg]); }
