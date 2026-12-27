// Practice drills: one player, a set layout, a score over a set of attempts. The drill is a game like
// the others (GameKey 'drill'); which drill is `st.drill.key`. After each attempt the balls stay where they
// stopped and the player picks New layout or Repeat layout (applyChoice in match.js calls `drillNext`).
// The first-run lessons are drills too: one fixed layout, one attempt, a pass test (`judge`); a miss offers Try again.
// So is the table of the day: one layout from its date, cleared in as many visits as it takes.

import { makeBall, randomOrientation } from '../physics/ball.js';
import { DAILY_BALLS, dailyLayout } from './daily.js';
import { cueOf, objOn, spotAll } from './layout.js';
import { choose, keep, note } from './outcome.js';

/** @typedef {import('../contracts').GameDef} GameDef */
/** @typedef {import('../contracts').DrillKey} DrillKey */
/** @typedef {import('../contracts').LessonKey} LessonKey */
/** @typedef {import('../contracts').CallType} CallType */
/** @typedef {import('../contracts').DrillState} DrillState */
/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').Board} Board */
/** @typedef {import('../contracts').RuleCtx} RuleCtx */
/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').ShotRecord} ShotRecord */
/** @typedef {import('../contracts').ChoiceOption} ChoiceOption */
/** @typedef {{ layout: [number, number, number][], target: DrillState['target'], pocket: number | null }} Setup */
/** @typedef {{ ok: boolean, msg: string }} Verdict */
/**
 * @typedef {{ name: string, of: number, goal: string, inHand: 'none' | 'anywhere', setup(ctx: RuleCtx, d: DrillState): Setup,
 *   call?: CallType, judge?: (d: DrillState, board: Board, shot: ShotRecord, P: Params) => Verdict }} DrillDef
 * A lesson sets `judge` (its pass test, read after every stroke) and `call` when it asks for a called shot.
 */

/** Corner pockets as fractions of (L, W), in table pocket order (bottom-left, bottom-right, top-left, top-right). */
const CORNERS = /** @type {const} */ ([[0, 0], [1, 0], [0, 1], [1, 1]]);
const CORNER_NAMES = ['bottom-left', 'bottom-right', 'top-left', 'top-right'];
/** Line-up: balls on the long string from the head spot to the foot spot. */
const LINEUP_BALLS = 9;
const DEG = Math.PI/180;

/** @param {RuleCtx} ctx @param {number} lo @param {number} hi */
const between = (ctx, lo, hi) => lo + (hi - lo)*ctx.rng();
/** A point at least `m` ball radii inside every cushion. @param {Params} P @param {number} x @param {number} y @param {number} [m] */
const inside = (P, x, y, m = 3) => x > m*P.R && x < P.L - m*P.R && y > m*P.R && y < P.W - m*P.R;

/**
 * A corner pocket and the line from it into the table, `spread` degrees either side of the diagonal.
 * @param {RuleCtx} ctx @param {number} spread
 */
function corner(ctx, spread) {
  const k = Math.floor(ctx.rng()*4), [fx, fy] = CORNERS[k], P = ctx.params;
  const b = (45 + between(ctx, -spread, spread))*DEG;
  return { k, x: fx*P.L, y: fy*P.W, ux: (fx ? -1 : 1)*Math.cos(b), uy: (fy ? -1 : 1)*Math.sin(b) };
}

/** The lessons' straight-in shot: the 1 this far from the top-right corner, the cue ball this far behind it, metres. */
const LESSON_OBJ = 0.45, LESSON_CUE = 0.6;
/** How far the draw lesson's ring sits back from where the balls meet, metres. */
const LESSON_DRAW = 0.2;
/** The aim and shoot lessons' cut angle: a straight-in shot hit in the middle follows the 1 into the pocket. */
const LESSON_CUT = 12*Math.PI/180;
/** The straight-in layout, from the top-right corner (pocket 3) down its diagonal. @param {Params} P */
function straightIn(P) {
  const u = -Math.SQRT1_2, ox = P.L + u*LESSON_OBJ, oy = P.W + u*LESSON_OBJ;
  return { ox, oy, cx: ox + u*LESSON_CUE, cy: oy + u*LESSON_CUE, u };
}
/** The aim and shoot lessons' layout: the 1 as in `straightIn`, the cue ball off the line by `LESSON_CUT`. @param {Params} P */
function cutIn(P) {
  const s = straightIn(P), u = s.u, gx = s.ox + u*2*P.R, gy = s.oy + u*2*P.R;
  // the cue ball's path into the ghost ball: the 1's path to the pocket (-u, -u) turned by the cut (as cut shots set it)
  const vx = -u*Math.cos(LESSON_CUT) + u*Math.sin(LESSON_CUT), vy = -u*Math.cos(LESSON_CUT) - u*Math.sin(LESSON_CUT);
  return { ox: s.ox, oy: s.oy, cx: gx - vx*LESSON_CUE, cy: gy - vy*LESSON_CUE };
}
/** The 1 went in the lesson's pocket and the cue ball stayed on the table. @param {DrillState} d @param {ShotRecord} s */
const made = (d, s) => !s.scratch && s.jumped.length === 0 && s.pots.some(p => p.id === 1 && p.pocket === d.pocket);
/** Why a stroke at the 1 failed, in a few words. @param {DrillState} d @param {ShotRecord} s */
const missed = (d, s) => s.scratch ? 'Scratch.' : s.jumped.length ? 'A ball left the table.' : s.first == null ? 'No ball hit.' : s.pots.length ? 'Wrong pocket.' : 'Missed the pocket.';
/** The cue ball stopped inside the lesson's ring. @param {DrillState} d @param {Board} board */
const onRing = (d, board) => { const c = cueOf(board.balls); return !!d.target && Math.hypot(c.x - d.target.x, c.y - d.target.y) <= d.target.r; };
/** @type {DrillDef['judge']} a stroke in a pot lesson (aim, whose own test is before the stroke, and shoot) */
const judgePot = (d, _b, s) => made(d, s) ? { ok: true, msg: 'In.' } : { ok: false, msg: missed(d, s) };

/**
 * Each drill: its name, the set size, what to do, and a fresh layout. A layout that will not fit the table
 * after a few draws falls back to a fixed one, so setup always succeeds. The lessons' layouts are fixed, from the
 * table's size, so every attempt and every visit sees the same shot.
 * @type {Record<DrillKey, DrillDef>}
 */
export const DRILLS = {
  stop: {
    name: 'Stop shot', of: 10, inHand: 'none',
    goal: 'Pocket the 1 straight in and stop the cue ball on the ring.',
    setup(ctx) {
      const P = ctx.params;
      for (let t = 0; ; t++) {
        const c = t < 40 ? corner(ctx, 15) : { k: 3, x: P.L, y: P.W, ux: -Math.SQRT1_2, uy: -Math.SQRT1_2 };
        const d = t < 40 ? between(ctx, 0.3, 0.7) : 0.4, s = t < 40 ? between(ctx, 0.3, 0.75) : 0.4;
        const ox = c.x + c.ux*d, oy = c.y + c.uy*d, cx = ox + c.ux*s, cy = oy + c.uy*s;
        if (t >= 40 || (inside(P, ox, oy) && inside(P, cx, cy))) {
          return { layout: [[0, cx, cy], [1, ox, oy]], pocket: c.k, target: { x: ox + c.ux*2*P.R, y: oy + c.uy*2*P.R, r: 2*P.R } };
        }
      }
    },
  },
  cut: {
    name: 'Cut shots', of: 10, inHand: 'none',
    goal: 'Cut the 1 into the marked corner without scratching.',
    setup(ctx) {
      const P = ctx.params;
      for (let t = 0; ; t++) {
        const c = t < 40 ? corner(ctx, 20) : { k: 3, x: P.L, y: P.W, ux: -Math.SQRT1_2, uy: -Math.SQRT1_2 };
        const d = t < 40 ? between(ctx, 0.3, 0.8) : 0.5, s = t < 40 ? between(ctx, 0.4, 0.9) : 0.6;
        const a = (t < 40 ? between(ctx, 15, 55) : 30)*DEG*(ctx.rng() < 0.5 ? -1 : 1);
        const ox = c.x + c.ux*d, oy = c.y + c.uy*d, gx = ox + c.ux*2*P.R, gy = oy + c.uy*2*P.R;
        // the cue ball travels along v into the ghost ball; v is the object ball's path (-u) turned by the cut angle
        const vx = -c.ux*Math.cos(a) + c.uy*Math.sin(a), vy = -c.uy*Math.cos(a) - c.ux*Math.sin(a);
        const cx = gx - vx*s, cy = gy - vy*s;
        if (t >= 40 || (inside(P, ox, oy) && inside(P, cx, cy))) return { layout: [[0, cx, cy], [1, ox, oy]], pocket: c.k, target: null };
      }
    },
  },
  lineup: {
    name: 'Line-up', of: 3, inHand: 'anywhere',
    goal: `Run the ${LINEUP_BALLS} balls on the long string in any order. A miss or a foul ends the run.`,
    setup(ctx) {
      const P = ctx.params, step = (P.L/2)/(LINEUP_BALLS - 1);
      /** @type {[number, number, number][]} */ const layout = [[0, P.L/8, P.W/4]];
      for (let i = 0; i < LINEUP_BALLS; i++) layout.push([i + 1, P.L/4 + i*step, P.W/2]);
      return { layout, pocket: null, target: null };
    },
  },
  daily: {
    name: 'Table of the day', of: 0, inHand: 'anywhere',
    goal: `Clear all ${DAILY_BALLS} balls in any order, in as few visits as you can.`,
    setup: (ctx, d) => ({ layout: dailyLayout(d.day ?? '', ctx.params), pocket: null, target: null }),
  },
  'lesson-aim': {
    name: 'Aim', of: 1, inHand: 'none', judge: judgePot,
    goal: 'Follow the line from the 1. No shot needed.',
    setup(ctx) { const s = cutIn(ctx.params); return { layout: [[0, s.cx, s.cy], [1, s.ox, s.oy]], pocket: 3, target: null }; },
  },
  'lesson-shoot': {
    name: 'Shoot', of: 1, inHand: 'none', judge: judgePot,
    goal: 'Your aim resets for this shot.',
    setup(ctx) { const s = cutIn(ctx.params); return { layout: [[0, s.cx, s.cy], [1, s.ox, s.oy]], pocket: 3, target: null }; },
  },
  'lesson-power': {
    name: 'Power', of: 1, inHand: 'none',
    goal: 'Try a short stroke.',
    // the cue ball on the head string's middle, the ring two diamonds up table on the centre spot (a diamond is an eighth
    // of the length). Four diamonds needed the speed within about 6% (0.48 to 0.54 m/s, measured); two give about 20%.
    setup(ctx) { const P = ctx.params; return { layout: [[0, P.L/4, P.W/2]], pocket: null, target: { x: P.L/2, y: P.W/2, r: 4*P.R } }; },
    judge(d, board, s) {
      if (s.scratch) return { ok: false, msg: 'Scratch.' };
      if (onRing(d, board)) return { ok: true, msg: 'On the ring.' };
      const c = cueOf(board.balls), t = /** @type {NonNullable<DrillState['target']>} */ (d.target);
      return { ok: false, msg: c.x < t.x ? 'Short of the ring. Add power.' : 'Past the ring. Use less power.' };
    },
  },
  'lesson-draw': {
    name: 'Draw', of: 1, inHand: 'none',
    goal: 'Draw brings the cue ball back.',
    setup(ctx) {
      const P = ctx.params, s = straightIn(P), back = 2*P.R + LESSON_DRAW;
      return { layout: [[0, s.cx, s.cy], [1, s.ox, s.oy]], pocket: 3, target: { x: s.ox + s.u*back, y: s.oy + s.u*back, r: 4*P.R } };
    },
    judge(d, board, s) {
      if (!made(d, s)) return { ok: false, msg: missed(d, s) + ' Aim straight at the 1.' };
      if (onRing(d, board)) return { ok: true, msg: 'That\'s draw.' };
      // short of the ring means the cue ball stayed nearer the corner than the ring does
      const c = cueOf(board.balls), t = /** @type {NonNullable<DrillState['target']>} */ (d.target);
      return { ok: false, msg: c.x + c.y > t.x + t.y ? 'Lower the tip for more draw.' : 'Use less draw.' };
    },
  },
  'lesson-angle': {
    name: 'Cue angle', of: 1, inHand: 'none', judge: () => ({ ok: false, msg: 'No stroke needed. Raise the cue into the jump zone.' }),
    goal: 'The jump cue appears in the jump zone.',
    // the cue ball a hand's width off the head cushion, the 1 on the long string at the middle of the table
    setup(ctx) { const P = ctx.params; return { layout: [[0, 0.1 + P.R, P.W/2], [1, P.L/2, P.W/2]], pocket: null, target: null }; },
  },
  'lesson-call': {
    name: 'Ball in hand and calling', of: 1, inHand: 'anywhere', call: 'ball',
    goal: 'Aiming does not call the shot.',
    setup(ctx) { const P = ctx.params; return { layout: [[0, P.L/4, P.W/2], [1, P.L*0.7, P.W*0.3], [9, P.L*0.6, P.W*0.7]], pocket: null, target: null }; },
    // buildCall fills in a call from the aim when the player names none, so calledBall and calledPocket are set on
    // almost every stroke; the null case is a stroke with nothing on the aim line. That the player called by hand is
    // the controller's to require (it knows which picks were made); see CONTEXT.md.
    judge(_d, _b, s) {
      if (s.scratch) return { ok: false, msg: 'Scratch.' };
      if (s.calledBall == null || s.calledPocket == null) return { ok: false, msg: 'Call a ball and a pocket first.' };
      return s.pots.some(p => p.id === s.calledBall && p.pocket === s.calledPocket) ? { ok: true, msg: 'Called and made.' } : { ok: false, msg: 'Not where you called it.' };
    },
  },
};

/** The lessons in the order the first-run flow plays them. @type {readonly LessonKey[]} */
export const LESSONS = Object.freeze(['lesson-aim', 'lesson-shoot', 'lesson-power', 'lesson-draw', 'lesson-angle', 'lesson-call']);
/** @param {DrillKey} key @returns {key is LessonKey} */
export const isLesson = key => key.startsWith('lesson-');

/** A fresh drill record. @param {DrillKey} key @param {string} [day] which table of the day, YYYY-MM-DD @returns {DrillState} */
export function newDrill(key, day) {
  const d = DRILLS[key]; if (!d) throw new Error(`unknown drill ${key}`);
  /** @type {DrillState} */ const st = { key, name: d.name, tries: 0, of: d.of, score: 0, streak: 0, best: 0, target: null, pocket: null, layout: [] };
  if (key === 'daily') st.day = day;
  return st;
}

/** The cut angle of a stop or cut layout, degrees: between the cue ball's path into the ghost ball and the object ball's path to the pocket. @param {DrillState} d @param {Params} P */
export function cutAngle(d, P) {
  const cue = d.layout.find(l => l[0] === 0), obj = d.layout.find(l => l[0] === 1);
  if (!cue || !obj || d.pocket == null) return 0;
  const [fx, fy] = CORNERS[d.pocket], px = fx*P.L - obj[1], py = fy*P.W - obj[2], pl = Math.hypot(px, py);
  const gx = obj[1] - px/pl*2*P.R, gy = obj[2] - py/pl*2*P.R, vx = gx - cue[1], vy = gy - cue[2];
  return Math.abs(Math.atan2(vx*py - vy*px, vx*px + vy*py))/DEG;
}

/** What the player is asked to do on this attempt. @param {DrillState} d @param {Params} P */
function prompt(d, P) {
  if (isLesson(d.key)) return DRILLS[d.key].goal;
  if (d.key === 'daily') return `Ball in hand. ${DRILLS.daily.goal}`;
  if (d.key === 'lineup') return `Run ${d.tries + 1} of ${d.of}: ball in hand. Pocket all ${LINEUP_BALLS}.`;
  const where = d.pocket == null ? '' : ` in the ${CORNER_NAMES[d.pocket]} corner`;
  if (d.key === 'cut') return `Shot ${d.tries + 1} of ${d.of}: a ${Math.round(cutAngle(d, P))}° cut${where}.`;
  return `Shot ${d.tries + 1} of ${d.of}: pocket the 1${where} and stop on the ring.`;
}

/**
 * Lay out the next attempt: a fresh layout, or the last one again. Sets the board, the drill's target and pocket,
 * ball in hand, and the prompt. @param {MatchState} st @param {Board} board @param {RuleCtx} ctx @param {boolean} fresh
 */
export function drillNext(st, board, ctx, fresh) {
  const d = st.drill; if (!d) throw new Error('no drill in progress');
  const def = DRILLS[d.key];
  if (fresh || !d.layout.length) { const s = def.setup(ctx, d); d.layout = s.layout; d.target = s.target; d.pocket = s.pocket; }
  board.balls = d.layout.map(([id, x, y]) => { const b = makeBall(id, x, y); if (id) randomOrientation(b, ctx.rng); return b; });
  st.turn = 0; st.brk = false; st.pushAvail = false; st.choice = null; st.inHand = def.inHand;
  if (d.key === 'lineup') d.streak = 0;
  note(st, prompt(d, ctx.params));
}

/** The end card shows the set score separately from the last attempt. @param {MatchState} st @param {string} last */
function finish(st, last) {
  st.winner = 0; st.inHand = 'none';
  note(st, last);
}
/** @type {ChoiceOption[]} */ const SHOT_NEXT = [{ id: 'next', label: 'New layout' }, { id: 'again', label: 'Repeat layout' }];
/** @type {ChoiceOption[]} */ const RUN_NEXT = [{ id: 'next', label: 'Next run' }];
/** @type {ChoiceOption[]} */ const LESSON_AGAIN = [{ id: 'again', label: 'Try again' }];

/**
 * A stroke in a lesson: a pass ends it (winner 0, the set of one made); a miss offers Try again, which lays out the
 * same shot. The tries count every stroke, so the app can offer a hint after a few. Nothing is scored.
 * @param {MatchState} st @param {DrillState} d @param {Board} board @param {ShotRecord} shot @param {RuleCtx} ctx
 */
function judgeLesson(st, d, board, shot, ctx) {
  const judge = /** @type {NonNullable<DrillDef['judge']>} */ (DRILLS[d.key].judge);
  const v = judge(d, board, shot, ctx.params);
  d.tries++;
  if (v.ok) { d.score = 1; st.winner = 0; st.inHand = 'none'; note(st, v.msg); return; }
  choose(st, 0, v.msg, LESSON_AGAIN);
}

/** One attempt at a stop shot or a cut: judged, scored, then the player picks what comes next. @param {MatchState} st @param {DrillState} d @param {Board} board @param {ShotRecord} shot @param {RuleCtx} ctx */
function judgeShot(st, d, board, shot, ctx) {
  const P = ctx.params, potted = shot.pots.some(p => p.id === 1 && p.pocket === d.pocket);
  const fouled = shot.scratch || shot.jumped.length > 0;
  let ok = potted && !fouled, msg;
  if (shot.scratch) msg = potted ? 'You potted the 1 and scratched.' : 'Scratch.';
  else if (fouled) msg = 'A ball left the table.';
  else if (!potted) msg = shot.pots.length ? 'Wrong pocket.' : shot.first == null ? 'No ball hit.' : 'Missed the pocket.';
  else if (d.target) {
    const c = cueOf(board.balls), miss = Math.hypot(c.x - d.target.x, c.y - d.target.y), balls = (miss/(2*P.R)).toFixed(1);
    ok = miss <= d.target.r;   // fouled shots were caught above
    msg = `You potted the 1. The cue ball stopped ${ok ? 'inside' : 'outside'} the ring, ${balls} ${balls === '1.0' ? 'ball' : 'balls'} from the spot.`;
  } else msg = `Made the ${Math.round(cutAngle(d, P))}° cut.`;
  d.tries++;
  if (ok) { d.score++; d.streak++; d.best = Math.max(d.best, d.streak); } else d.streak = 0;
  st.players[0].score = d.score;
  if (d.tries >= d.of) return finish(st, msg);
  choose(st, 0, msg, SHOT_NEXT);
}

/** A shot in a run or a visit lost the cue ball or knocked a ball off the table. @param {ShotRecord} shot */
const lostBall = shot => shot.scratch || shot.jumped.length > 0;
/** Why a run or a visit ended. @param {ShotRecord} shot */
const whyOver = shot => shot.scratch ? 'Scratch.' : shot.jumped.length ? 'A ball left the table.' : shot.first == null ? 'No ball hit.' : 'No ball went in.';
/** @param {number} n @param {string} one */
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Line-up: a pot without a foul keeps the run going; anything else ends it. @param {MatchState} st @param {DrillState} d @param {Board} board @param {ShotRecord} shot */
function judgeRun(st, d, board, shot) {
  const fouled = lostBall(shot) || shot.first == null;
  if (!fouled && shot.pots.length) {
    d.streak += shot.pots.length; d.best = Math.max(d.best, d.streak);
    if (objOn(board.balls).length) { keep(st, `${d.streak} in a row.`); return; }
  }
  const cleared = !fouled && objOn(board.balls).length === 0;
  const msg = cleared ? `Cleared all ${LINEUP_BALLS} balls.` : `${whyOver(shot)} Run ended with ${count(d.streak, 'ball')}.`;
  d.tries++; d.score += d.streak; st.players[0].score = d.score;
  if (d.tries >= d.of) return finish(st, msg);
  choose(st, 0, msg, RUN_NEXT);
}

/**
 * The table of the day: a pot keeps the visit going, anything else ends it, and the next one starts with ball in hand
 * on the balls as they lie. A scratch or a ball off the table ends the visit too, and what it potted is spotted, so a
 * foul never clears a ball. `tries` counts the visits finished, the clearing one included.
 * @param {MatchState} st @param {DrillState} d @param {Board} board @param {ShotRecord} shot @param {RuleCtx} ctx
 */
function judgeVisit(st, d, board, shot, ctx) {
  const lost = lostBall(shot);
  if (lost && shot.pots.length) { spotAll(board, shot.pots, ctx.params); (st.returned ??= []).push(...shot.pots.map(p => p.id)); }
  const left = objOn(board.balls).length;
  d.score = st.players[0].score = DAILY_BALLS - left;
  if (!lost && shot.pots.length) {
    d.streak += shot.pots.length; d.best = Math.max(d.best, d.streak);
    if (left) { keep(st, `${count(left, 'ball')} left.`); return; }
    d.tries++;
    return finish(st, `Table cleared in ${count(d.tries, 'visit')}.`);
  }
  d.tries++; d.streak = 0; st.inHand = 'anywhere';
  note(st, `${whyOver(shot)} Visit ${d.tries + 1}: ball in hand, ${count(left, 'ball')} left.`);
}

/** @type {GameDef} */
export const drill = {
  name: 'Drill', short: 'Drill', showRacks: false, rackOutline: null, placesCue: true,
  target: st => (st.drill ? DRILLS[st.drill.key].goal : ''),
  rack(board, ctx, st) { drillNext(st, board, ctx, true); },
  call: st => (st.drill && DRILLS[st.drill.key].call) || 'none',
  legalFirst: (_st, balls) => objOn(balls).map(b => b.id),
  points: p => p.score,
  scoreLine: (_p, st) => {
    const d = st.drill; if (!d || isLesson(d.key)) return '';
    if (d.key === 'daily') return `visit ${st.winner == null ? d.tries + 1 : d.tries} · ${count(DAILY_BALLS - d.score, 'ball')} left`;
    return d.key === 'lineup' ? `run ${Math.min(d.tries + 1, d.of)} of ${d.of} · best ${d.best}` : `${d.tries} of ${d.of} · best streak ${d.best}`;
  },
  hint: st => (st.drill?.target ? 'The ring marks where the cue ball should stop.' : ''),
  resolve(st, board, shot, ctx) {
    const d = st.drill; if (!d) throw new Error('drill shot without a drill');
    st.brk = false; st.pushAvail = false;
    if (isLesson(d.key)) judgeLesson(st, d, board, shot, ctx);
    else if (d.key === 'lineup') judgeRun(st, d, board, shot);
    else if (d.key === 'daily') judgeVisit(st, d, board, shot, ctx);
    else judgeShot(st, d, board, shot, ctx);
  },
};
