// Matches and drills: the race to N racks, match stats, and the three practice drills, scripted and with real physics.
import * as PP from '../src/physics/index.js';
import * as RU from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { P, check } from './helpers.js';

const ctx = { params: P, rng: seeded(21) };
const table = PP.buildTable(P);
const shot = (o) => Object.assign({ brk: false, first: null, pots: [], scratch: false, jumped: [], railAfter: true, railBalls: [], hist: {}, calledBall: null, calledPocket: null, push: false, lowestBefore: 1, legalBefore: [] }, o);
const toG = o => ({ st: o.state, balls: o.balls });
const fresh = (game, opts) => toG(RU.newGame(game, ctx, table, opts));
const res = (g, s) => toG(RU.resolve(g.st, g.balls, s, ctx));
const choose = (g, id) => toG(RU.applyChoice(g.st, g.balls, id, ctx));
const next = g => toG(RU.nextRack(g.st, ctx, table));
const ball = (g, id) => g.balls.find(b => b.id === id);
const pot = (g, id, pocket) => { ball(g, id).on = false; ball(g, id).pocket = pocket; return { id, pocket }; };
/** 9-ball: the shooter pockets the 9 on a legal shot (a combination off the 1). */
const winNine = g => res(g, shot({ first: 1, pots: [pot(g, 9, 3)], lowestBefore: 1 }));

// --- races
check('race: 9-ball, 8-ball and 10-ball default to a race to 5, the points games to one game, a drill to none',
  () => [['nine', 'eight', 'ten'].every(k => fresh(k).st.race === 5) && ['straight', 'bank', 'onepocket'].every(k => fresh(k).st.race === 1) && fresh('drill').st.race === 0,
    ['nine', 'straight', 'drill'].map(k => `${k} ${fresh(k).st.race}`).join(', ')]);
check('race: a race that is not a whole number of racks is refused', () => { try { fresh('nine', { race: -1 }); return [false]; } catch (e) { return [/race/.test(e.message), e.message]; } });
{ let g = fresh('nine', { race: 3 }); g.st.brk = false;
  const seen = [];
  for (let r = 0; r < 3; r++) {
    g.st.turn = 0; g.st.brk = false; g = winNine(g);
    seen.push(`${g.st.players[0].racks}-${g.st.players[1].racks} over=${RU.matchOver(g.st)}`);
    if (r < 2) g = next(g);
  }
  check('race to 3: the third rack won ends the match, not the first two', () => [seen[0].endsWith('false') && seen[1].endsWith('false') && seen[2] === '3-0 over=true', seen.join(' | ')]);
  const breakerBefore = g.st.breaker; g = next(g);
  check('race: after the match, the next rack is a rematch from 0–0 with the same race, the other player breaking',
    () => [g.st.players.every(p => p.racks === 0 && p.stats.shots === 0) && g.st.race === 3 && g.st.breaker !== breakerBefore && g.st.winner == null, JSON.stringify(g.st.players.map(p => p.racks))]); }
{ let g = fresh('nine', { race: 0 });
  for (let r = 0; r < 6; r++) { g.st.turn = 0; g.st.brk = false; g = winNine(g); if (RU.matchOver(g.st)) break; g = next(g); }
  check('open play: racks never end the match', () => [!RU.matchOver(g.st) && g.st.players[0].racks === 6, `${g.st.players[0].racks} racks`]); }
{ const g = fresh('straight', { goal: 25 }); g.st.players[0].score = 24; g.st.brk = false;
  const w = res(g, shot({ first: 3, pots: [pot(g, 3, 2)], calledBall: 3, calledPocket: 2 }));
  check('14.1 to 25 in a race to 1: reaching the goal wins the match', () => [w.st.winner === 0 && RU.matchOver(w.st), w.st.msg]); }

// --- stats
{ let g = fresh('nine'); const me = () => g.st.players[0].stats, op = () => g.st.players[1].stats;
  g = res(g, shot({ brk: true, first: 1, pots: [pot(g, 4, 0), pot(g, 6, 1)], railBalls: [1, 2, 3, 5], lowestBefore: 1 }));
  g = res(g, shot({ first: 1, pots: [pot(g, 1, 2)], lowestBefore: 1 }));
  const afterRun = { ...me() }, run = g.st.run;
  g = res(g, shot({ first: 2, lowestBefore: 2 }));                                            // a miss: the table passes
  check('stats: the break and the next shot count as shots that pocketed, and the run is the balls of the visit',
    () => [afterRun.shots === 2 && afterRun.made === 2 && afterRun.pots === 3 && run === 3 && afterRun.bestRun === 3 && g.st.run === 0 && me().shots === 3, JSON.stringify(afterRun)]);
  g = res(g, shot({ scratch: true, first: 2, lowestBefore: 2 }));
  check('stats: a foul counts to the fouler, and its pots do not count', () => [op().fouls === 1 && op().pots === 0 && op().shots === 1 && me().fouls === 0, JSON.stringify(op())]);
  g.st.turn = 0; g.st.clean = false; g = winNine(g);
  check('stats: a rack won after the opponent shot is not a break and run', () => [g.st.winner === 0 && me().breakAndRuns === 0 && !g.st.msg.startsWith('Break and run'), g.st.msg]);
  const carried = me().pots; g = next(g);
  check('stats: the next rack carries the match stats; the run starts again', () => [g.st.players[0].stats.pots === carried && g.st.run === 0 && g.st.clean, `${carried} balls`]); }
{ let g = fresh('nine');
  g = res(g, shot({ brk: true, first: 1, pots: [pot(g, 3, 0)], railBalls: [1, 2, 3, 5], lowestBefore: 1 }));
  for (const id of [1, 2, 4, 5, 6, 7, 8]) g = res(g, shot({ first: id, pots: [pot(g, id, 2)], lowestBefore: id }));
  g = winNine(g);
  const s = g.st.players[0].stats;
  check('stats: the breaker running the rack scores a break and run and a best run of 9', () => [g.st.winner === 0 && s.breakAndRuns === 1 && s.bestRun === 9 && s.pots === 9, JSON.stringify(s)]);
  check('stats: a break and run says so in front of the win line', () => [g.st.msg === 'Break and run. Player 1 pockets the 9.', g.st.msg]); }
{ let g = fresh('nine');
  g = res(g, shot({ brk: true, first: 1, pots: [pot(g, 9, 0)], railBalls: [1, 2, 3, 5], lowestBefore: 1 }));
  check('stats: a 9 on the break counts as a break and run but keeps the game\'s own line', () => [g.st.winner === 0 && g.st.players[0].stats.breakAndRuns === 1 && !g.st.msg.startsWith('Break and run'), g.st.msg]); }
{ const g = fresh('nine'); const out = RU.resolve(g.st, g.balls, shot({ brk: true, first: 1, railBalls: [1, 2, 3, 4], lowestBefore: 1 }), ctx);
  check('stats: the match state with stats and race still survives a structured clone', () => [JSON.stringify(structuredClone(out.state)) === JSON.stringify(out.state) && 'stats' in out.state.players[0]]); }

{ let g = fresh('straight'); g.st.brk = false;
  g = res(g, shot({ first: 3, pots: [pot(g, 5, 2)], calledBall: 3, calledPocket: 2 }));
  const s = g.st.players[0].stats;
  check('stats: 14.1, a ball that drops but is not the called one is spotted and does not count', () => [s.pots === 0 && s.made === 0 && s.bestRun === 0 && s.shots === 1, JSON.stringify(s)]); }
{ let g = fresh('onepocket'); if (g.st.choice) g = choose(g, g.st.choice.options[0].id); g.st.brk = false; g.st.turn = 0;
  const mine = g.st.players[0].pocket, theirs = g.st.players[1].pocket;
  g = res(g, shot({ first: 2, pots: [pot(g, 2, theirs), pot(g, 4, mine)] }));
  const s = g.st.players[0].stats;
  check('stats: one-pocket credits only the balls in the shooter\'s own pocket', () => [s.pots === 1 && g.st.players[1].stats.pots === 0, `${JSON.stringify(s)} ${g.st.msg}`]); }
{ let g = fresh('eight'); g = res(g, shot({ brk: true, first: 1, railBalls: [2, 3], lowestBefore: 1 })); g = choose(g, 'rerack');
  check('stats: a rerack gives the breaker a clean rack again, so a run-out counts as a break and run', () => [g.st.clean === true && g.st.brk]); }

// --- drills, scripted
{ const g = fresh('drill', { drill: 'stop' }), d = g.st.drill;
  const cue = ball(g, 0), obj = ball(g, 1), on = (x, y) => x > 2*P.R && x < P.L - 2*P.R && y > 2*P.R && y < P.W - 2*P.R;
  check('stop shot: two balls set inside the table, no ball in hand, the ring a ball from the object ball on the cue side',
    () => [g.balls.length === 2 && on(cue.x, cue.y) && on(obj.x, obj.y) && g.st.inHand === 'none' && !g.st.brk && !!d.target && d.pocket != null
      && Math.abs(Math.hypot(d.target.x - obj.x, d.target.y - obj.y) - 2*P.R) < 1e-9 && Math.hypot(d.target.x - cue.x, d.target.y - cue.y) < Math.hypot(obj.x - cue.x, obj.y - cue.y), g.st.msg]);
  check('stop shot: the cue ball, the object ball and the marked corner are on one line', () => {
    const [fx, fy] = [[0, 0], [1, 0], [0, 1], [1, 1]][d.pocket], px = fx*P.L, py = fy*P.W;
    const cross = (obj.x - cue.x)*(py - cue.y) - (obj.y - cue.y)*(px - cue.x);
    return [Math.abs(cross) < 1e-9 && RU.cutAngle(d, P) < 1e-6, `cut ${RU.cutAngle(d, P).toFixed(6)}°`]; });
  // made: the 1 drops in the marked corner and the cue ball stops on the ring
  let h = toG({ state: structuredClone(g.st), balls: structuredClone(g.balls) });
  Object.assign(ball(h, 0), { x: d.target.x + 0.3*P.R, y: d.target.y });
  h = res(h, shot({ first: 1, pots: [pot(h, 1, d.pocket)] }));
  check('stop shot: pocketed and stopped on the ring is made; the player then picks Next shot or Same shot again',
    () => [h.st.drill.score === 1 && h.st.drill.tries === 1 && h.st.drill.streak === 1 && h.st.players[0].score === 1 && h.st.choice?.options.map(o => o.id).join() === 'next,again' && h.st.turn === 0, h.st.msg]);
  const layout = JSON.stringify(h.st.drill.layout);
  const again = choose(h, 'again');
  check('stop shot: Same shot again lays out the same balls', () => [JSON.stringify(again.balls.map(b => [b.id, b.x, b.y])) === layout && !again.st.choice && again.balls.every(b => b.on), again.st.msg]);
  // rolled past the ring: pocketed but missed
  let k = toG({ state: structuredClone(g.st), balls: structuredClone(g.balls) });
  Object.assign(ball(k, 0), { x: d.target.x + 4*P.R, y: d.target.y });
  k = res(k, shot({ first: 1, pots: [pot(k, 1, d.pocket)] }));
  check('stop shot: pocketed but the cue ball rolled off the ring is a miss and says how far', () => [k.st.drill.score === 0 && k.st.drill.tries === 1 && /2\.0 balls from the spot/.test(k.st.msg), k.st.msg]);
  let w = toG({ state: structuredClone(g.st), balls: structuredClone(g.balls) });
  w = res(w, shot({ first: 1, pots: [pot(w, 1, (d.pocket + 1) % 4)] }));
  let j = toG({ state: structuredClone(g.st), balls: structuredClone(g.balls) });
  Object.assign(ball(j, 0), { x: d.target.x, y: d.target.y });
  j = res(j, shot({ first: 1, pots: [pot(j, 1, d.pocket)], jumped: [1] }));
  check('stop shot: a ball off the table is a miss, even with the cue ball on the ring', () => [j.st.drill.score === 0 && /left the table/.test(j.st.msg), j.st.msg]);
  check('stop shot: the wrong pocket is a miss', () => [w.st.drill.score === 0 && /Wrong pocket/.test(w.st.msg), w.st.msg]); }
{ let g = fresh('drill', { drill: 'cut' });
  const cuts = [];
  for (let i = 0; i < 9; i++) { cuts.push(RU.cutAngle(g.st.drill, P)); g = res(g, shot({ first: 1 })); g = choose(g, 'next'); }
  cuts.push(RU.cutAngle(g.st.drill, P));
  g = res(g, shot({ first: 1, pots: [pot(g, 1, g.st.drill.pocket)] }));
  check('cut shots: every layout is a cut between 15° and 55°', () => [cuts.every(a => a > 14.9 && a < 55.1), cuts.map(a => a.toFixed(0)).join(' ')]);
  check('cut shots: the tenth attempt ends the set with the score', () => [g.st.winner === 0 && g.st.drill.tries === 10 && g.st.drill.score === 1 && /1 of 10/.test(g.st.msg) && RU.matchOver(g.st), g.st.msg]);
  g = next(g);
  check('cut shots: Go again starts the same drill from 0', () => [g.st.game === 'drill' && g.st.drill.key === 'cut' && g.st.drill.tries === 0 && g.st.winner == null]); }
{ let g = fresh('drill', { drill: 'lineup' });
  check('line-up: nine balls on the long string, ball in hand anywhere', () => [g.balls.filter(b => b.id).length === 9 && g.balls.filter(b => b.id).every(b => Math.abs(b.y - P.W/2) < 1e-12) && g.st.inHand === 'anywhere', g.st.msg]);
  for (const id of [1, 2, 3]) g = res(g, shot({ first: id, pots: [pot(g, id, 0)] }));
  const kept = g.st.inHand === 'none' && !g.st.choice && g.st.drill.streak === 3;
  g = res(g, shot({ first: 5 }));
  check('line-up: pots keep the run going; a miss ends it and scores the run', () => [kept && g.st.drill.score === 3 && g.st.drill.tries === 1 && g.st.drill.best === 3 && g.st.choice?.options[0].id === 'next', g.st.msg]);
  g = choose(g, 'next');
  check('line-up: the next run racks all nine again with ball in hand', () => [g.balls.every(b => b.on) && g.st.inHand === 'anywhere' && g.st.drill.streak === 0, g.st.msg]);
  g = res(g, shot({ first: 1, scratch: true, pots: [pot(g, 1, 0)] }));
  check('line-up: a scratch ends the run and its ball does not count', () => [g.st.drill.score === 3 && g.st.drill.tries === 2 && /scratch/.test(g.st.msg), g.st.msg]);
  g = choose(g, 'next');
  for (let id = 1; id <= 9; id++) g = res(g, shot({ first: id, pots: [pot(g, id, 2)] }));
  check('line-up: clearing all nine ends the run; the third run ends the set', () => [g.st.winner === 0 && g.st.drill.score === 12 && g.st.drill.best === 9 && /12 balls in 3 runs/.test(g.st.msg), g.st.msg]); }

// --- drills with real physics: the layouts can be played as set
/** Play one stroke on a drill layout to rest and referee it. */
function play(g, stroke) {
  const w = PP.createWorld({ balls: g.balls.map(PP.cloneBall) });
  const call = RU.buildCall(RU.GAMES.drill, g.st, w.balls, PP.aimQuery(P, w.balls, stroke.phi), { ball: null, pocket: null }, false, table.pockets);
  PP.strike(P, w.balls[0], { theta: 0, a: 0, ...stroke });
  let n = 0; while (PP.anyMoving(w) && n++ < 60000) PP.step(w);
  return res({ st: g.st, balls: w.balls }, RU.shotRecord(w.events, g.st, call));
}
{ const r = seeded(5); let potted = 0, makeable = 0; const n = 12, miss = [];
  for (let i = 0; i < n; i++) {
    const g = toG(RU.newGame('drill', { params: P, rng: r }, table, { drill: 'stop' })), c = ball(g, 0), o = ball(g, 1), phi = Math.atan2(o.y - c.y, o.x - c.x);
    if (/^Made|^Missed\. Pocketed/.test(play(g, { phi, b: -0.25, V: 1.6 }).st.msg)) potted++;
    // a stop shot needs the draw matched to the distance: some stroke in a small grid must stop on the ring
    const ok = [-0.1, -0.2, -0.3, -0.4, -0.5].some(b => [1.4, 2.2].some(V => play(g, { phi, b, V }).st.drill.score === 1));
    if (ok) makeable++; else miss.push(`layout ${i}`);
  }
  check('stop shot, real physics: straight at the 1 pockets every layout, and every layout has a stroke that stops on the ring', () => [potted === n && makeable === n, `${potted}/${n} pocketed, ${makeable}/${n} makeable ${miss.join(' ')}`]); }
{ const r = seeded(6); let potted = 0; const n = 20, out = [];
  for (let i = 0; i < n; i++) {
    const g = toG(RU.newGame('drill', { params: P, rng: r }, table, { drill: 'cut' })), d = g.st.drill, c = ball(g, 0), o = ball(g, 1);
    const [fx, fy] = [[0, 0], [1, 0], [0, 1], [1, 1]][d.pocket], px = fx*P.L - o.x, py = fy*P.W - o.y, l = Math.hypot(px, py);
    const gx = o.x - px/l*2*P.R, gy = o.y - py/l*2*P.R;
    const h = play(g, { phi: Math.atan2(gy - c.y, gx - c.x), b: 0, V: 2.2 });
    if (h.st.drill.score) potted++; else out.push(`${Math.round(RU.cutAngle(d, P))}°: ${h.st.msg}`);
  }
  // aimed at the ghost ball with no allowance for throw: the thinner cuts can rattle, most must drop
  check('cut shots, real physics: aiming at the ghost ball pockets most layouts in the marked corner', () => [potted >= 0.75*n, `${potted}/${n} ${out.join(' | ')}`]); }
