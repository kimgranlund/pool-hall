// The computer player's wider shot list: two-ball combinations, two-rail kicks, and one-pocket
// position play. Each test has a control that switches the feature off and shows the test fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as PP from '../src/physics/index.js';
import { newGame } from '../src/rules/index.js';
import { seeded } from '../src/rng.js';
import { comboLines, kickAims } from '../src/app/ai/geometry.js';
import { field, playOut } from '../src/app/ai/evaluate.js';
import { plan, LEVELS, KICK_FAN } from '../src/app/ai/plan.js';
import { evalLocal } from '../src/app/ai/pool.js';

/** @import { AiState } from '../src/app/ai/evaluate.js' */

const P = PP.DEFAULT_PARAMS, { R } = P, table = PP.buildTable(P, PP.POCKETS.regulation);
/** A table in `game` after the break with these balls, Player 2 to shoot.
 * @param {AiState['match']['game']} game @param {[number, number, number][]} spec @param {Partial<AiState['match']>} over @returns {AiState} */
function state(game, spec, over = {}) {
  const m = newGame(game, { params: P, rng: seeded(1) }, table).state;
  return { params: P, table, balls: spec.map(([id, x, y]) => PP.makeBall(id, x, y)), match: { ...m, brk: false, inHand: 'none', turn: 1, ...over } };
}
const rot = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ a) => [x*Math.cos(a) - y*Math.sin(a), x*Math.sin(a) + y*Math.cos(a)];

/** 9 near the top-right corner; the 1 behind it at a 12° cut; the cue behind the 1 at a 20° cut. */
function comboTable() {
  const pk = table.pockets[3], nine = [2.25, 1.02], u9 = [pk.mx - nine[0], pk.my - nine[1]], l9 = Math.hypot(u9[0], u9[1]);
  const g9 = [nine[0] - 2*R*u9[0]/l9, nine[1] - 2*R*u9[1]/l9], [a1x, a1y] = rot(u9[0]/l9, u9[1]/l9, 0.21);
  const one = [g9[0] - 0.35*a1x, g9[1] - 0.35*a1y], g1 = [one[0] - 2*R*a1x, one[1] - 2*R*a1y], [c0x, c0y] = rot(a1x, a1y, -0.35);
  const cue = [g1[0] - 0.55*c0x, g1[1] - 0.55*c0y];
  return state('nine', [[0, cue[0], cue[1]], [1, one[0], one[1]], [9, nine[0], nine[1]], [2, 0.5, 0.25], [3, 0.4, 1.0]]);
}

test('ai combos: the 1 into the 9 is found, and the pro plays it to win the rack', async () => {
  const s = comboTable(), [c, one, nine] = s.balls;
  const lines = comboLines(P, table, s.balls, c.x, c.y, one, nine);
  assert.ok(lines.some(l => l.pot === 9 && l.obj === 1 && l.pocket === 3 && l.kind === 'combo'), JSON.stringify(lines));
  const p = await plan(s, 'pro', evalLocal, seeded(3));
  const { st } = playOut(s, s.balls.map(PP.cloneBall), p, p.picks);
  assert.equal(st.winner, 1, `${p.kind} V=${p.V.toFixed(2)}: ${st.msg}`);
});

test('ai combos (control): with combinations switched off the same table is not won', async () => {
  const s = comboTable(), was = LEVELS.pro.combos;
  LEVELS.pro.combos = 0;
  try {
    const p = await plan(s, 'pro', evalLocal, seeded(3));
    const { st } = playOut(s, s.balls.map(PP.cloneBall), p, p.picks);
    assert.notEqual(st.winner, 1, 'won without combos, so the combo test above proves nothing');
  } finally { LEVELS.pro.combos = was; }
});

// V 3.5: slow rails are measured dead (0.65 below 0.85 m/s), so a softer two-rail kick can stop short; this checks the aim geometry
test('ai kicks: most two-rail mirror aims reach the ball first in the real physics somewhere across the fan', () => {
  const cue = PP.makeBall(0, 0.6, 0.35), obj = PP.makeBall(1, 0.9, 0.9), balls = [cue, obj];
  const aims = kickAims(P, table, balls, cue.x, cue.y, obj, 2), one = kickAims(P, table, balls, cue.x, cue.y, obj, 1);
  assert.ok(aims.length > one.length + 3, `${aims.length} aims with two rails, ${one.length} with one`);
  const hits = (/** @type {number} */ phi) => {
    const w = PP.createWorld({ params: P, table, balls: balls.map(PP.cloneBall) });
    PP.strike(w.params, /** @type {any} */ (w.balls[0]), { phi, theta: 0, a: 0, b: 0, V: 3.5 });
    for (let n = 0; n < 20000 && PP.anyMoving(w); n++) { PP.step(w); if (w.events.some(e => e.type === 'ball')) break; }
    return w.events.some(e => e.type === 'ball' && e.ids.includes(1));
  };
  const two = aims.slice(one.length), fan = two.filter(phi => KICK_FAN.some(d => hits(phi + d))).length, bare = two.filter(hits).length;
  assert.ok(fan >= 0.7*two.length, `${fan} of ${two.length} two-rail aims hit the ball within the fan`);
  assert.ok(fan > bare, `the fan adds hits (${bare} on the bare mirror line)`);
});

test('ai one-pocket: a ball by your pocket scores higher than the same ball by theirs', () => {
  const mine = 3, theirs = 2, base = newGame('onepocket', { params: P, rng: seeded(1) }, table).state;
  const [one, two] = base.players;
  /** @type {AiState['match']['players']} */ const players = [{ ...one, pocket: theirs }, { ...two, pocket: mine }];
  const at = (/** @type {number} */ x, /** @type {number} */ y) => state('onepocket', [[0, 1.27, 0.2], [1, x, y], [2, 1.27, 0.64]], { players });
  const near = at(2.3, 1.05), far = at(0.24, 1.05), mid = at(1.27, 1.05);
  const f = (/** @type {AiState} */ s) => field(s, s.match, s.balls, 12);
  assert.ok(f(near) > 5 && f(far) < -5 && Math.abs(f(mid)) < 0.5, `${f(near).toFixed(2)} ${f(mid).toFixed(2)} ${f(far).toFixed(2)}`);
  assert.equal(field({ ...near, match: { ...near.match, game: 'nine' } }, { ...near.match, game: 'nine' }, near.balls, 12), 0, 'other games are untouched');
});
