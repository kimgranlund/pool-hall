// The match controller: the mode state machine (aim, pull, adjust, place, run), the shot lifecycle
// and undo/redo. No DOM. Input calls its commands; the view reads `model()` each frame.
//
// Shot lifecycle: aim at rest -> shoot() fixes the Call from aimQuery on the resting balls ->
// the SimPort runs the shot -> when it stops, the rules reducer referees the event log and
// returns the next resting table. The controller never reaches past the SimPort into a world.

import { DEFAULT_PARAMS, POCKETS, CLOTHS, CUES, aimQuery, buildTable, centreBallSpeed, cloneBall, predictContact, tipContact, withCloth, withCueBuild, withTableSize } from '../physics/index.js';
import { CUE_BUILDS, DEFAULT_LOADOUTS, JUMP_ELEVATION, SLOTS, SLOT_NAMES, SLOT_RATING, buildIn, cueMetrics, cueParts, cueScores, cuesFor, elevationDegOf, isUnlocked, loadoutUnlocked, slotFor, withSlot } from './cues.js';
import { GAMES, applyChoice, buildCall, callType, headSpot, isLesson, matchOver, newGame, nextRack, placementZone, resolve, shotRecord } from '../rules/index.js';
import { inThreadSim } from './sim-port.js';
import { silence, soundFrame } from './sound.js';
import { seeded, newSeed } from '../rng.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').MatchState} MatchState */
/** @typedef {import('../contracts').GameKey} GameKey */
/** @typedef {import('../contracts').ClothKey} ClothKey */
/** @typedef {import('../contracts').Cloth} Cloth */
/** @typedef {import('../contracts').CueKey} CueKey */
/** @typedef {import('../contracts').Cue} Cue */
/** @typedef {import('../contracts').PocketKey} PocketKey */
/** @typedef {import('../contracts').TableSize} TableSize */
/** @typedef {import('../contracts').ChoiceId} ChoiceId */
/** @typedef {import('../contracts').Call} Call */
/** @typedef {import('../contracts').CallType} CallType */
/** @typedef {import('../contracts').AimResult} AimResult */
/** @typedef {import('../contracts').RuleOutcome} RuleOutcome */
/** @typedef {import('../contracts').SimPort} SimPort */
/** @typedef {import('../contracts').StrikeResult} StrikeResult */

/** aim: at rest; pull: a stroke being loaded; adjust: tip or elevation being dragged; place: ball in hand being moved; run: balls moving */
/** @typedef {'aim' | 'pull' | 'adjust' | 'place' | 'run'} Mode */
/** @typedef {{ phi: number, theta: number, a: number, b: number, pull: number }} Stroke */
/** @typedef {{ ball: number | null, pocket: number | null }} Picks */
/** @typedef {import('../contracts').CueSlot} CueSlot */
/** @typedef {import('../contracts').CueBuild} CueBuild */
/** @typedef {import('../contracts').CueLoadout} CueLoadout */
/** @typedef {{ V: number, launch: number, miscue: boolean, squirtDeg: number, cue: string, slot: CueSlot }} LastStrike  cue: the build's name */
/** @typedef {import('../contracts').ContactPrediction & { V: number, loaded: boolean }} Guide  the first contact at cue speed V; loaded: V is the power set now, not the last stroke's */
/** Undo point and hot-reload payload: plain data only. */
/** A ball in a player's tray: potted by `seat`, in the order the balls dropped. */
/** @typedef {{ id: number, seat: import('../contracts').Seat }} TrayBall */
/** @typedef {import('../contracts').Seat} Seat */
/** The cues are a setting, not table state: undo leaves them as they are. */
/** size: absent in a table saved before there were sizes, which was a 9 ft one. @typedef {{ pockets: PocketKey, cloth: ClothKey, size?: TableSize }} Equipment */
/** own: the player's pockets, cloth and table size, put aside while the table of the day is on. */
/** @typedef {{ balls: BallState[], match: MatchState, pockets: PocketKey, cloth: ClothKey, size?: TableSize, potted?: TrayBall[], own?: Equipment }} Snapshot */

/**
 * Everything the view needs for one frame. Read-only by convention; the view writes only the DOM.
 * @typedef {object} Model
 * @property {Params} params
 * @property {Table} table
 * @property {readonly BallState[]} balls     resting balls, or the live ones while a shot runs
 * @property {MatchState} match
 * @property {boolean} over                  the rack just won also won the match (or finished the drill)
 * @property {Mode} mode
 * @property {Readonly<Stroke>} stroke
 * @property {Readonly<Picks>} picks
 * @property {boolean} pushArmed
 * @property {CallType} callType
 * @property {number[]} legal                 legal first targets for the shooter now
 * @property {AimResult} aim                  first contact along the aim line now
 * @property {[number, number, number]} tip   cue-tip contact point relative to the ball centre (physics tipContact)
 * @property {number} simDt                   simulated seconds in the last frame
 * @property {{x: number, y: number}[]} cuePath  cue-ball samples added in the last frame
 * @property {import('../contracts').SoundFrame} sounds  the sound events the last frame's play passed and the balls rolling; silent at rest
 * @property {LastStrike | null} lastStrike
 * @property {Guide | null} contact          the first contact as the physics plays it (throw included), for the guide
 * @property {[number[], number[]]} trays     object balls each player has potted and that are still off the table, first dropped first
 * @property {boolean} canUndo
 * @property {boolean} canRedo
 * @property {PocketKey} pockets
 * @property {Cloth} cloth                   the cloth preset in play (name and friction)
 * @property {import('../contracts').PreviewPaths | null} [preview]  aim preview paths; main.js adds them, the controller never sets them
 * @property {import('./ai/advisor.js').AdvisorState} [advice]  the pro's shot, when asked for; main.js adds it, the controller never sets it
 * @property {import('./practice.js').PracticeModel} [practice]  the guided practice of a suggested shot; phototable.js adds it, the controller never sets it
 * @property {Cue} cue                       the shaft of the cue in hand (name and endmass)
 * @property {CueBuild} cueBuild             the cue in hand: the shooter's cue for this stroke's slot
 * @property {CueSlot} cueSlot               which of the shooter's four cues that is (break, jump, game, 14.1)
 * @property {readonly [CueLoadout, CueLoadout]} loadouts  each seat's four cues
 * @property {readonly [number, number]} jumpZone  cue angles, degrees, that pick up the jump cue (the jump zone on the angle dial)
 * @property {import('../contracts').XpSummary | null} xp  experience points and cue unlocks, or null when the controller keeps no profile
 * @property {import('./daily.js').DailyState | null} daily  the table of the day: today's result, and the day on the table; null when the controller keeps none
 * @property {import('./onboarding.js').OnboardingState | null} onboarding  the first-run lessons' progress, or null when the controller keeps none
 */

/** Drag for full power, in world metres (~45% of the table width: long enough to be precise). */
export const PULL_MAX = 0.45;
/**
 * Pull-back to cue speed. Normal shots top out at a 6 m/s cue (an 18 mph power shot); most of the
 * drag covers 0.5-3 m/s ball speeds, where nearly all real shots are (Dr Dave: slow 1-2 mph, medium
 * 3-5, fast 8-12). Only the opening break gets the full 10 m/s cue (about a 30 mph cue ball).
 * @param {number} pull @param {boolean} breakShot
 */
export function cueSpeed(pull, breakShot) {
  const f = Math.max(0, Math.min(1, pull/PULL_MAX));
  return breakShot ? 0.25 + 9.75*Math.pow(f, 2.4) : 0.2 + 5.8*Math.pow(f, 2.2);
}
/** Least pull that counts as a stroke, metres. */
export const MIN_PULL = 0.004;
/** Highest cue elevation the controls allow, degrees (a full massé stroke). */
export const MAX_ELEVATION = 80;
/** The guide's pull before any stroke has been played: half of full, a medium shot (about 2 m/s). */
export const GUIDE_PULL = PULL_MAX/2;
/** The table a page opens with, and the one the table of the day is always played on, so it is the same for everyone. */
const HOUSE = /** @type {Readonly<Required<Equipment>>} */ (Object.freeze({ pockets: 'regulation', cloth: 't860', size: '9ft' }));
/** Undo depth, shots and restarts. */
const HISTORY = 50;
/** How long the aim lesson's line must stay in the pocket before it passes, seconds (spec: half a second). */
export const AIM_HOLD = 0.5;

/**
 * Whether a ball sent from `o` along the unit direction `dir` crosses the pocket's mouth with its whole width inside
 * it: the aim lesson's pass test, on the guide's object-ball direction (throw included).
 * @param {{ x: number, y: number }} o @param {readonly [number, number]} dir @param {import('../contracts').Pocket} p @param {number} R
 */
export function sendsInto(o, dir, p, R) {
  const along = dir[0]*p.ax + dir[1]*p.ay; if (along <= 0) return false;
  const t = ((p.mx - o.x)*p.ax + (p.my - o.y)*p.ay)/along; if (t <= 0) return false;
  const lat = (o.x + t*dir[0] - p.mx)*p.ay - (o.y + t*dir[1] - p.my)*p.ax;
  return Math.abs(lat) < p.half - R;
}

/**
 * @param {{ game?: GameKey, goal?: number, seed?: number, sim?: SimPort, pockets?: PocketKey, cloth?: ClothKey, size?: TableSize, loadouts?: readonly [CueLoadout, CueLoadout], progress?: import('./progress.js').Progress, onboarding?: import('./onboarding.js').Onboarding, daily?: import('./daily.js').Daily, onSettled?: (s: import('./gamelog.js').Settled) => void }} [opts]
 *   `onSettled` hears each shot the rules resolved, for the game log
 *   daily: says which day it is and keeps the table of the day's first result; without it that drill needs a `day` and every try is practice
 *   onboarding: told of each lesson passed or missed; without one the lessons still play and pass, and nothing is kept
 *   progress: the saved profile (experience points, cue unlocks, the saved racks); without one every cue is open and nothing is counted
 */
export function createController(opts = {}) {
  let pocketKey = opts.pockets ?? HOUSE.pockets;
  /** Params without a cue: the table's bed and cloth. The cue in hand is added by `equip`. */
  let base = withCloth(withTableSize(DEFAULT_PARAMS, opts.size ?? HOUSE.size), opts.cloth ?? HOUSE.cloth);
  const progress = opts.progress ?? null;
  const onboarding = opts.onboarding ?? null;
  const daily = opts.daily ?? null;
  /** The player's own pockets, cloth and table size, while the table of the day is on. */
  /** @type {Equipment | null} */ let own = null;
  /** @type {[CueLoadout, CueLoadout]} */ let loadouts = checkLoadouts(opts.loadouts ?? DEFAULT_LOADOUTS);
  /** @type {CueSlot} */ let slot = 'game';
  let build = buildIn(loadouts[0], slot);
  let params = withCueBuild(base, build);
  let table = buildTable(params, POCKETS[pocketKey]);
  const sim = opts.sim ?? inThreadSim();
  const rng = seeded(opts.seed ?? newSeed());
  const ctx = () => ({ params, rng });

  /** @type {Mode} */ let mode = 'aim';
  /** @type {Stroke} */ const stroke = { phi: 0, theta: 0, a: 0, b: 0, pull: 0 };
  /** @type {Pick<Stroke, 'a' | 'b' | 'theta'> | null} */ let beforeAdjust = null;
  /** @type {{ x: number, y: number, phi: number } | null} */ let beforePlace = null;
  /** @type {Picks} */ let picks = { ball: null, pocket: null };
  let pushArmed = false;
  /** @type {Snapshot[]} */ let history = [];   // states before each shot or restart, oldest first
  /** @type {Snapshot[]} */ let future = [];    // states undone, most recent last
  /** @type {Call | null} */ let pending = null;
  /** The stroke as played, for the profile: spin and the cue angle are reset after the stroke, the record comes at rest. */
  /** @type {{ tag: number, seat: Seat, earning: [boolean, boolean], a: number, b: number, elevationDeg: number, slot: CueSlot, aimHit: number | null, aimFull: boolean, over: boolean, done: boolean, cue: { x: number, y: number, z: number } | null, phi: number, V: number, start: [number, number] } | null} */ let played = null;
  /** Each shot gets a tag; the snapshot before it (in history) and after it (in future, once undone) carry it, so the
   *  profile can take a shot's points back on undo and give them again on redo. */
  let shotTag = 0; const tags = /** @type {WeakMap<Snapshot, number>} */ (new WeakMap());
  /** A new rack, match or drill set restarts the end card's "XP this rack"; its snapshots carry the count's base on the
   *  other side of the step, so undo and redo put it back (third review of PR 57). */
  const rackMarks = /** @type {WeakMap<Snapshot, number>} */ (new WeakMap());
  const markRack = () => { if (!progress) return; rackMarks.set(/** @type {Snapshot} */ (history.at(-1)), progress.rackBase()); progress.rackStart(); };
  /** @type {Call | null} */ let lastCall = null;
  /** @type {LastStrike | null} */ let lastStrike = null;
  let live = /** @type {readonly BallState[] | null} */ (null);
  let simDt = 0;
  /** @type {{x: number, y: number}[]} */ let cuePath = [];
  /** @type {import('../contracts').SoundFrame} */ let sounds = silence();
  let playhead = 0;                          // seconds of play since the strike
  let scale = 1;
  /** Pull of the last normal (non-break) stroke: the guide's power when none is loaded. */
  let lastPull = GUIDE_PULL;
  /** @type {{ key: string, value: Guide | null }} */ let guideMemo = { key: '', value: null };
  /** @type {TrayBall[]} */ let potted = [];
  /** Balls already off the table when the stroke was played: they are not this shot's pots. */
  let offAtStrike = new Set(/** @type {number[]} */ ([]));
  /** Seconds the aim lesson's line has stayed in the pocket, without a break. */
  let held = 0;

  const start = newGame(opts.game ?? 'eight', ctx(), table, { goal: opts.goal });
  let match = start.state;
  /** @type {BallState[]} */ let balls = start.balls;

  /**
   * Put the right cue in the shooter's hand for the stroke as it stands: the break cue on a break, the jump cue
   * at a jump's elevation, else the game's playing cue. A tip offset past the new tip's miscue limit is pulled in.
   */
  function equip() {
    slot = slotFor({ brk: match.brk, game: match.game, elevationDeg: elevationDegOf(stroke.theta) });
    const b = buildIn(loadouts[match.turn], slot);
    if (b !== build || params.cloth !== base.cloth) { build = b; params = withCueBuild(base, b); }
    const n = Math.hypot(stroke.a, stroke.b), m = params.miscue;
    if (n > m) { stroke.a *= m/n; stroke.b *= m/n; }
  }

  /**
   * Put a seat's default cue back in any slot holding a cue still locked: after undo takes back the points that
   * unlocked it, or a saved rack read under weights that now price it higher (review of PR 57).
   */
  function dropLocked() {
    if (!progress) return;
    const xp = progress.xp(); let changed = false;
    loadouts = /** @type {[CueLoadout, CueLoadout]} */ (loadouts.map((l, seat) => {
      let out = l;
      for (const k of SLOTS) if (!isUnlocked(buildIn(out, k), xp)) { out = withSlot(out, k, DEFAULT_LOADOUTS[seat][k]); changed = true; }
      return out;
    }));
    if (changed) { equip(); progress.saveLoadouts(loadouts); }
  }
  const game = () => GAMES[match.game];
  const cue = () => balls.find(b => b.id === 0);
  const ballsNow = () => live ?? balls;
  const ct = () => callType(game(), match, pushArmed && match.pushAvail);
  const inHand = () => match.inHand !== 'none';

  /** Take a rules outcome: new state and resting balls; a pocketed cue ball returns to the head spot. */
  /** @param {RuleOutcome} out */
  function take(out) {
    match = out.state; balls = out.balls;
    prunePots();
    const c = cue();
    if (c && !c.on) placeCueNear(headSpot(params).x, headSpot(params).y);
    picks = { ball: null, pocket: null }; pushArmed = false;
    equip();
  }
  /** Object balls that dropped during the shot go to the shooter's tray, in the order they are first seen off. @param {readonly BallState[]} list */
  function notePots(list) {
    for (const b of list) if (b.id !== 0 && !b.on && b.pocket != null && !offAtStrike.has(b.id) && !potted.some(p => p.id === b.id)) potted.push({ id: b.id, seat: match.turn });
  }
  /** A ball back on the table (spotted, re-racked, undone) leaves its tray. */
  function prunePots() { potted = potted.filter(p => balls.some(b => b.id === p.id && !b.on)); }
  /** @param {number} x @param {number} y */
  function placeCueNear(x, y) {
    const c = cue(); if (!c) return;
    while (balls.some(b => b !== c && b.on && Math.hypot(b.x - x, b.y - y) < 2.05*params.R)) x -= 2.1*params.R;
    Object.assign(c, { on: true, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, pocket: null });
  }
  /**
   * Start of a turn: when the rules allow exactly one first ball (9-ball, 10-ball, the 8 at the end of
   * 8-ball), point the cue at it. Otherwise the aim stays where it was.
   */
  function aimAtNext() {
    if (match.winner != null || match.choice) return;
    const legal = game().legalFirst(match, balls), c = cue();
    const t = legal.length === 1 ? balls.find(b => b.id === legal[0] && b.on) : undefined;
    if (c && c.on && t) stroke.phi = Math.atan2(t.y - c.y, t.x - c.x);
  }
  /** @returns {Snapshot} */
  const snapshot = () => ({ balls: balls.map(cloneBall), match: structuredClone(match), pockets: pocketKey, cloth: base.cloth, size: base.size, potted: potted.map(p => ({ ...p })), ...(own && { own: { ...own } }) });
  /** Record the state before a shot or restart; a new action drops whatever was undone. */
  const remember = () => { history.push(snapshot()); if (history.length > HISTORY) history.shift(); future = []; };

  /** The lesson being played, or null. */
  const lesson = () => (match.game === 'drill' && match.drill && isLesson(match.drill.key) ? match.drill.key : null);
  /** Which table of the day is on, or null. */
  const dayOn = () => match.drill?.day ?? null;
  /** The first try at a day counts until its table is cleared: it cannot be undone or restarted. */
  const counting = () => { const day = dayOn(); return !!daily && day != null && daily.result(day) == null; };
  /** @param {Equipment} e */
  function furnish(e) {
    pocketKey = e.pockets; base = withCloth(withTableSize(DEFAULT_PARAMS, e.size ?? HOUSE.size), e.cloth); params = withCueBuild(base, build); table = buildTable(params, POCKETS[pocketKey]);
  }
  /** Put the house table on for the table of the day, and the player's own back after it. @param {boolean} on */
  function useHouse(on) {
    if (on && !own) { own = { pockets: pocketKey, cloth: base.cloth, size: base.size }; furnish(HOUSE); }
    else if (!on && own) { furnish(own); own = null; }
  }
  // A lesson snapshot only describes its table. Undo cannot switch the
  // instruction card or put a closed lesson on the Redo stack.
  const canUndo = () => mode !== 'run' && history.length > 0 &&
    !(counting() && history.at(-1)?.match.drill?.day === dayOn()) &&
    (!onboarding || !lesson() || history.at(-1)?.match.drill?.key === match.drill?.key);
  /**
   * The two lessons that pass before any stroke, judged here because the rules never see the aim or the cue angle
   * (src/rules/CONTEXT.md): aim passes once the guide sends the 1 into the marked pocket for AIM_HOLD seconds; cue angle
   * as soon as the cue angle picks up the jump cue. Only at rest in aim mode, so a knob still being dragged does not
   * end the lesson under the finger. @param {number} dt
   */
  function lessonTick(dt) {
    const key = lesson(), d = match.drill;
    if (!key || !d || match.winner != null || match.choice || mode !== 'aim') { held = 0; return; }
    if (key === 'lesson-angle') { if (slot === 'jump') passLesson(key, 'That\'s the jump zone.'); return; }
    if (key !== 'lesson-aim' || d.pocket == null) return;
    const aim = aimQuery(params, balls, stroke.phi), o = aim.hit === 1 ? balls.find(b => b.id === 1) : undefined;
    const dir = guide(balls, aim)?.objDir ?? aim.objDir;
    held = o && dir && sendsInto(o, dir, table.pockets[d.pocket], params.R) ? held + dt : 0;
    if (held >= AIM_HOLD) passLesson(key, 'On the line.');
  }
  /** A lesson passed without a stroke: it ends as a stroke's pass ends it (rules/drills.js judgeLesson). @param {import('../contracts').LessonKey} key @param {string} msg */
  function passLesson(key, msg) {
    held = 0;
    match = { ...match, winner: 0, inHand: 'none', msg, drill: match.drill && { ...match.drill, score: 1 } };
    onboarding?.passed(key);
  }

  /** @param {number} tick wall seconds since the last frame */
  function tick(tick) {
    cuePath = []; simDt = 0; sounds = silence(scale, playhead);
    if (mode !== 'run') { lessonTick(tick); return; }
    const f = sim.advance(tick, scale);
    live = f.balls; simDt = f.simDt; cuePath = f.cuePath; playhead += f.simDt; sounds = soundFrame(f.sounds, f.balls, params, scale, playhead);
    watchOver(live);
    notePots(live);
    if (!f.moving) settle();
  }
  /**
   * The jump feat's evidence, from the shot itself (fourth review of PR 57): the cue ball off the cloth while it passes
   * within two radii, in plan, of the ball that was on its aim line at the stroke. Checked on the segment between
   * frames, so a fast frame cannot step over the window. A cue ball that swerves round the ball stays more than 2R from
   * it. Watching stops at the first contact (any object ball moving), so a hop after the cue ball clipped another ball,
   * or across the spot of a ball already knocked away, is not a jump (fifth review of PR 57).
   * @param {readonly BallState[]} now
   */
  function watchOver(now) {
    const p = played; if (!p || p.over || p.done || p.aimHit == null) return;
    // by position, not velocity: the worker's played-back samples need not carry velocities
    const moved = now.filter(b => { const s = b.id !== 0 && balls.find(o => o.id === b.id); return !!s && s.on && (!b.on || Math.hypot(b.x - s.x, b.y - s.y) > 1e-4 || b.z > 1e-4); });
    if (moved.length) {
      p.done = true;
      // the frame that holds the first contact may also hold the pass over the ball (a slow frame): still check its
      // segment, unless the ball struck is the one on the aim line, which the cue ball then did not clear
      if (moved.some(b => b.id === p.aimHit)) return;
    }
    const c = now.find(b => b.id === 0), o = balls.find(b => b.id === p.aimHit); if (!c || !o) return;
    const prev = p.cue ?? { x: c.x, y: c.y, z: c.z }; p.cue = { x: c.x, y: c.y, z: c.z };
    const dx = c.x - prev.x, dy = c.y - prev.y, L2 = dx*dx + dy*dy;
    const t = L2 > 0 ? Math.max(0, Math.min(1, ((o.x - prev.x)*dx + (o.y - prev.y)*dy)/L2)) : 0;
    const near = Math.hypot(prev.x + t*dx - o.x, prev.y + t*dy - o.y) < 2*params.R;
    if (near && Math.max(prev.z, c.z) > 0.1*params.R) p.over = true;
  }
  function settle() {
    balls = (live ?? balls).map(cloneBall); live = null; mode = 'aim';
    notePots(balls);
    if (match.winner == null && pending) {
      const before = match, events = sim.events(), record = shotRecord(events, match, pending);
      const counted = counting();
      take(resolve(match, balls, record, ctx()));
      if (counted) daily?.settled(snapshot());
      const key = before.drill && isLesson(before.drill.key) ? before.drill.key : null;
      // Power has no object ball, so railAfter misses rebounds. Correct the verdict
      // before the game log and the automatic reset consume it.
      if (key === 'lesson-power' && match.choice && !record.scratch && events.some(e => e.type === 'cushion' || e.type === 'jaw')) {
        const msg = 'The cue ball hit a cushion. Aim at the ring and use less power.';
        match = { ...match, msg, choice: { ...match.choice, prompt: msg } };
      }
      const p = played;
      try { if (p && pending) opts.onSettled?.({ seat: p.seat, record, before, after: match, call: pending, stroke: { phi: p.phi, a: p.a, b: p.b, elevationDeg: p.elevationDeg, V: p.V }, cue: p.start }); }
      catch (e) { console.warn('game log:', e); }
      if (key && onboarding) {
        if (match.winner === 0) onboarding.passed(key);
        else onboarding.missed(key, match.choice?.prompt);
      }
      try { if (progress && p) progress.shot(p.tag, { facts: { record, foul: match.foul, a: p.a, b: p.b, elevationDeg: p.elevationDeg, slot: p.slot, aimHit: p.aimHit, aimFull: p.aimFull, over: p.over }, shooter: p.seat, earning: p.earning, before, after: match }); }
      finally { pending = null; played = null; aimAtNext(); }
      return;
    }
    pending = null; played = null;
    aimAtNext();
  }

  /**
   * The guide's first contact as the physics plays it, at the loaded power, or at the last stroke's
   * when none is loaded. Recomputed only when the stroke, the power or the two balls change.
   * @param {readonly BallState[]} now @param {import('../contracts').AimResult} aim @returns {Guide | null}
   */
  function guide(now, aim) {
    const c = now.find(b => b.id === 0), o = aim.hit == null ? undefined : now.find(b => b.id === aim.hit);
    if (mode === 'run' || !c || !c.on || !o) return null;
    const loaded = stroke.pull > MIN_PULL, pull = loaded ? stroke.pull : lastPull;
    // speed in 2% steps: a long soft run costs ~5 ms, so a power drag re-predicts only when the speed really moves
    const V = Math.exp(Math.round(Math.log(cueSpeed(pull, match.brk))*50)/50);
    const key = [stroke.phi, stroke.theta, stroke.a, stroke.b, V, c.x, c.y, o.id, o.x, o.y, params.size, params.cloth, build.id].join();
    if (key !== guideMemo.key) {
      const p = predictContact(params, table, c, o, { phi: stroke.phi, theta: stroke.theta, a: stroke.a, b: stroke.b, V });
      guideMemo = { key, value: p && { ...p, V, loaded } };
    }
    return guideMemo.value;
  }

  dropLocked(); equip(); aimAtNext();   // the first turn too (and a saved rack holding a cue no longer unlocked)

  const api = {
    // ---- reads
    /** @returns {Model} */
    model() {
      const now = ballsNow(), aim = aimQuery(params, now, stroke.phi);
      return {
        params, table, balls: now, match, over: matchOver(match), mode, stroke, picks, pushArmed,
        callType: mode === 'run' ? 'none' : ct(),
        legal: match.winner == null ? game().legalFirst(match, now) : [],
        aim, contact: guide(now, aim),
        tip: tipContact(params, stroke).r,
        simDt, cuePath, sounds, lastStrike, pockets: pocketKey, cloth: CLOTHS[params.cloth], cue: CUES[params.cue], cueBuild: build, cueSlot: slot, loadouts: [loadouts[0], loadouts[1]], xp: progress ? progress.summary() : null, onboarding: onboarding ? onboarding.state() : null, daily: daily ? daily.state(match) : null, jumpZone: JUMP_ELEVATION,
        trays: [potted.filter(p => p.seat === 0).map(p => p.id), potted.filter(p => p.seat === 1).map(p => p.id)],
        canUndo: canUndo(), canRedo: future.length > 0 && mode !== 'run',
      };
    },
    /** The call sent to the rules for the last stroke (tests and the HUD read it). */
    lastCall: () => lastCall,
    snapshot,
    /** Cue speed the current pull would give, and the centre-ball launch speed it means. */
    power() { const V = stroke.pull > MIN_PULL ? cueSpeed(stroke.pull, match.brk) : 0; return { V, launch: centreBallSpeed(params, V), fraction: stroke.pull/PULL_MAX }; },

    // ---- aiming
    /** @param {number} phi */
    setAim(phi) { if (mode === 'aim' || mode === 'pull') stroke.phi = phi; },
    /** Point the cue at a table position (ignored on the cue ball itself, where the direction is noise). @param {number} x @param {number} y */
    aimAt(x, y) { const c = cue(); if (c && mode === 'aim' && Math.hypot(y - c.y, x - c.x) > params.R) stroke.phi = Math.atan2(y - c.y, x - c.x); },
    /** @param {number} d radians */
    nudgeAim(d) { if (mode !== 'run') stroke.phi += d; },
    /** Unit vector of the aim, for input that measures drags along the cue. @returns {[number, number]} */
    aimDir() { return [Math.cos(stroke.phi), Math.sin(stroke.phi)]; },
    /** Cue-ball centre, for input that measures drags around it. @returns {[number, number] | null} */
    cuePos() { const c = cue(); return c && c.on ? [c.x, c.y] : null; },
    /** Tip offset as fractions of R, clamped to the miscue limit (the largest offset a real tip grips). */
    /** @param {number} a @param {number} b */
    setTip(a, b) { if (mode === 'run') return; const n = Math.hypot(a, b), m = params.miscue; if (n > m) { a *= m/n; b *= m/n; } stroke.a = a; stroke.b = b; },
    /** Keep the other coordinate exact when only one axis moves at the grip limit.
     * @param {number} a @param {number} b @param {boolean} horizontal */
    setTipAxis(a, b, horizontal) {
      if (mode === 'run') return;
      const m = params.miscue, fixed = Math.max(-m, Math.min(m, horizontal ? b : a));
      const reach = Math.sqrt(Math.max(0, m*m - fixed*fixed));
      const value = Math.max(-reach, Math.min(reach, horizontal ? a : b));
      stroke.a = horizontal ? value : fixed;
      stroke.b = horizontal ? fixed : value;
    },
    /** @param {number} da @param {number} db */
    nudgeTip(da, db) {
      const a = stroke.a + da, b = stroke.b + db;
      if (da === 0 || db === 0) api.setTipAxis(a, b, da !== 0);
      else api.setTip(a, b);
    },
    /** Cue elevation in degrees, clamped to 0..MAX_ELEVATION. @param {number} deg */
    setElevation(deg) { if (mode !== 'run') { stroke.theta = Math.max(0, Math.min(MAX_ELEVATION, deg))*Math.PI/180; equip(); } },
    elevation() { return stroke.theta*180/Math.PI; },

    // ---- stroke: load power, then release or fire. The aim does not move while loading.
    /** Start a stroke from zero power along the current aim. */
    beginPull() {
      const c = cue(); if (mode !== 'aim' || !c || !c.on || match.choice) return false;
      stroke.pull = 0; mode = 'pull'; return true;
    },
    /** Loaded power as a pull length in metres, 0..PULL_MAX; works while loading or at rest. @param {number} p */
    setPull(p) { if (mode === 'aim' || mode === 'pull') stroke.pull = Math.max(0, Math.min(PULL_MAX, p)); },
    pull() { return stroke.pull; },
    /** Loaded power as a fraction of full, 0..1 (the panel bar and the R/F keys). @param {number} f */
    setPower(f) { api.setPull(f*PULL_MAX); },
    /** Release: shoots when power is loaded, else returns to aiming. */
    endPull() { if (mode !== 'pull') return false; const ok = stroke.pull > MIN_PULL && api.shoot(); if (!ok) { mode = 'aim'; stroke.pull = 0; } return ok; },
    cancelPull() { if (mode === 'pull') { mode = 'aim'; stroke.pull = 0; } },
    /** Shoot at the loaded power (keyboard or the Shoot button). False when nothing is loaded. */
    fire() { return mode === 'aim' && stroke.pull > MIN_PULL && api.shoot(); },

    // ---- tip or elevation being dragged: blocks aiming and strokes until released
    beginAdjust() {
      if (mode !== 'aim') return false;
      beforeAdjust = { a: stroke.a, b: stroke.b, theta: stroke.theta };
      mode = 'adjust'; return true;
    },
    endAdjust(cancelled = false) {
      if (mode !== 'adjust') return;
      // Changing the angle can also change the cue and clamp the tip.
      if (cancelled && beforeAdjust) { Object.assign(stroke, beforeAdjust); equip(); }
      beforeAdjust = null; mode = 'aim';
    },

    // ---- ball in hand
    /** Whether a press here grabs the cue ball. @param {number} x @param {number} y */
    grabs(x, y) { const c = cue(); return mode === 'aim' && inHand() && !!c && c.on && Math.hypot(c.x - x, c.y - y) < 1.6*params.R; },
    /** @param {number} x @param {number} y */
    beginPlace(x, y) {
      const c = cue(); if (!c || !api.grabs(x, y)) return false;
      beforePlace = { x: c.x, y: c.y, phi: stroke.phi };
      mode = 'place'; api.dragCue(x, y); return true;
    },
    /** Move the cue ball inside the placement zone; an overlapping spot keeps the last legal one. */
    /** @param {number} x @param {number} y */
    dragCue(x, y) {
      if (mode !== 'place') return;
      const { R, L, W } = params, zone = placementZone(match, params);
      x = Math.max(R, Math.min(zone.maxX - R*0.01, L - R, x)); y = Math.max(R, Math.min(W - R, y));
      const c = cue(); if (!c) return;
      if (balls.some(b => b !== c && b.on && Math.hypot(b.x - x, b.y - y) < 2.02*R)) return;
      Object.assign(c, { x, y });
    },
    endPlace(cancelled = false) {
      if (mode !== 'place') return;
      // A legal starting point can be on the head string, beyond dragCue's inset.
      const c = cue();
      if (cancelled && beforePlace && c) {
        c.x = beforePlace.x; c.y = beforePlace.y; stroke.phi = beforePlace.phi;
      } else if (!cancelled) aimAtNext();
      beforePlace = null; mode = 'aim';
    },
    /**
     * Keyboard placement: move the cue ball by (dx, dy) m inside the zone, keeping the aim. 'busy' while an option is
     * pending or the rack is over, 'no-hand' without ball in hand, 'blocked' when a ball, a rail or the head string stops it.
     * @param {number} dx @param {number} dy @returns {'moved' | 'blocked' | 'no-hand' | 'busy'}
     */
    nudgeCue(dx, dy) {
      if (match.choice || match.winner != null) return 'busy';
      const c = cue(); if (mode !== 'aim' || !inHand() || !c || !c.on) return 'no-hand';
      const x0 = c.x, y0 = c.y; mode = 'place'; api.dragCue(x0 + dx, y0 + dy); mode = 'aim';
      return c.x !== x0 || c.y !== y0 ? 'moved' : 'blocked';
    },

    // ---- calls
    /** C-click: call (or uncall) a ball. @param {number} x @param {number} y */
    callBallAt(x, y) {
      if (mode !== 'aim') return;
      const hit = balls.find(b => b.id && b.on && Math.hypot(b.x - x, b.y - y) < 1.4*params.R);
      if (hit) picks = { ...picks, ball: picks.ball === hit.id ? null : hit.id };
    },
    /**
     * Keyboard call: the next (dir 1) or previous (-1) stop after the one called now. The stops are "from your aim"
     * (null), then the balls on the table by number, or the pockets clockwise round the table, so a call made
     * by mistake can be taken back from the keyboard. 'busy' while an option is pending or the rack is over;
     * 'no-call' when the shot calls nothing of that kind.
     * @param {'ball' | 'pocket'} kind @param {1 | -1} dir @returns {'called' | 'no-call' | 'busy'}
     */
    cycleCall(kind, dir) {
      if (match.choice || match.winner != null || mode !== 'aim') return 'busy';
      const t = ct(); if (t === 'none' || (kind === 'ball' && t !== 'ball')) return 'no-call';
      const around = (/** @type {number} */ i) => Math.atan2(table.pockets[i].y - params.W/2, table.pockets[i].x - params.L/2);   // pockets in order around the table
      // every ball on the table: a called-ball game (14.1, bank, 10-ball) lets you call any of them, by combination too
      const ids = kind === 'ball' ? balls.filter(b => b.id && b.on).map(b => b.id).sort((a, b) => a - b)
        : table.pockets.map((_, i) => i).sort((a, b) => around(a) - around(b));
      /** @type {(number | null)[]} */ const stops = [null, ...ids];
      const now = kind === 'ball' ? picks.ball : picks.pocket, at = Math.max(0, stops.indexOf(now));
      const next = stops[(at + dir + stops.length) % stops.length];
      picks = kind === 'ball' ? { ...picks, ball: next } : { ...picks, pocket: next };
      return 'called';
    },
    /** @param {number} i pocket index */
    callPocket(i) { if (mode === 'aim') picks = { ...picks, pocket: picks.pocket === i ? null : i }; },
    togglePush() { pushArmed = !pushArmed; },

    // ---- the shot
    shoot() {
      const c = cue();
      if (match.choice || match.winner != null || !c || !c.on || mode === 'run') return false;
      // the calling lesson teaches the call, so the call is made by hand: buildCall would fill a missing one from the
      // aim, and the auto-called ball would pass (src/rules/CONTEXT.md, review of PR 112)
      if (lesson() === 'lesson-call' && (picks.ball == null || picks.pocket == null)) {
        const msg = picks.ball != null ? 'Now call a pocket.' : picks.pocket != null ? 'Pocket selected. Call a ball.' : 'Call a ball and a pocket first.';
        match = { ...match, msg };
        return false;
      }
      const V = cueSpeed(stroke.pull, match.brk);
      remember(); tags.set(/** @type {Snapshot} */ (history.at(-1)), ++shotTag);
      // who earns is fixed now: switching Player 2 while the balls roll must not move this shot's points
      const aim = aimQuery(params, balls, stroke.phi), hb = aim.hit == null ? undefined : balls.find(b => b.id === aim.hit);
      // aimFull: the aim line runs within R of that ball's centre (a half-ball hit or fuller), so a cue ball with little
      // side cannot squirt or swerve round it: hitting another ball first means it went over (profile: the jump feat)
      const ux = Math.cos(stroke.phi), uy = Math.sin(stroke.phi);
      const aimFull = !!hb && Math.abs((hb.y - c.y)*ux - (hb.x - c.x)*uy) <= params.R;
      played = { tag: shotTag, seat: match.turn, earning: progress ? progress.earning() : [false, false], a: stroke.a, b: stroke.b, elevationDeg: elevationDegOf(stroke.theta), slot, aimHit: aim.hit, aimFull, over: false, done: false, cue: { x: c.x, y: c.y, z: c.z }, phi: stroke.phi, V, start: [c.x, c.y] };
      pending = lastCall = buildCall(game(), match, balls, aim, picks, pushArmed, table.pockets);
      sim.load(params, table, balls);
      playhead = 0; const r = sim.strike({ phi: stroke.phi, theta: stroke.theta, a: stroke.a, b: stroke.b, V });
      lastStrike = { V, launch: r.launch, miscue: r.miscue, squirtDeg: r.squirtDeg, cue: build.name, slot };
      if (!match.brk && stroke.pull > MIN_PULL) lastPull = stroke.pull;
      mode = 'run'; stroke.pull = 0; offAtStrike = new Set(balls.filter(b => !b.on).map(b => b.id));
      stroke.a = 0; stroke.b = 0;   // spin is set per shot: the next one starts from a centre hit
      return true;
    },
    tick,
    /** @param {number} s time scale, 1 = real time */
    setTimeScale(s) { scale = s; },
    /** Step back one shot or restart. */
    undo() {
      const s = history.at(-1); if (!s || !canUndo()) return false;
      const tag = tags.get(s), after = snapshot(); future.push(after); history.pop(); api.restore(s);
      // Undoing a restart or advancing to the next rack restores the original ruling.
      if (tag != null) {
        match = { ...match, msg: 'Shot undone.' };
        tags.set(after, tag); progress?.undo(tag); dropLocked();
      }
      const mark = rackMarks.get(s); if (mark != null && progress) { rackMarks.set(after, progress.rackBase()); progress.setRackBase(mark); }
      return true;
    },
    /** Replay the step undo took back (the recorded result, not a new simulation). */
    redo() {
      const s = future.at(-1); if (!s || mode === 'run') return false;
      const tag = tags.get(s), before = snapshot(); history.push(before); future.pop(); api.restore(s);
      if (tag != null) { tags.set(before, tag); progress?.redo(tag); }
      const mark = rackMarks.get(s); if (mark != null && progress) { rackMarks.set(before, progress.rackBase()); progress.setRackBase(mark); }
      return true;
    },
    /** @param {Snapshot} s */
    restore(s) {
      furnish(s); own = s.own ? { ...s.own } : null;
      balls = s.balls.map(cloneBall); match = structuredClone(s.match); mode = 'aim'; live = null; pending = null;
      potted = (s.potted ?? []).map(p => ({ ...p })); prunePots();
      picks = { ball: null, pocket: null }; pushArmed = false;
      equip(); aimAtNext();
    },

    // ---- match
    /**
     * Start a game, match or drill (or restart this one); undo brings the previous table back.
     * @param {GameKey} g @param {number} [goal] points to win, in 14.1
     * @param {{ race?: number, drill?: import('../contracts').DrillKey, day?: string, size?: TableSize }} [more] racks to win the match (0: open play; default the game's own), which drill,
     *   the table's size (default the player's own; the table of the day is always on the house table), and which table of the day (YYYY-MM-DD; default today). A first try left part way is taken up where it was
     */
    newGame(g, goal, more = {}) {
      if (mode === 'run') return;
      const previousLesson = lesson(), isDaily = g === 'drill' && more.drill === 'daily', day = isDaily ? more.day ?? daily?.today() : undefined;
      if (day != null && counting() && dayOn() === day) { match = { ...match, msg: 'Your first try counts, so it cannot be restarted.' }; return; }
      const kept = day == null ? null : daily?.attempt(day);
      const size = isDaily ? HOUSE.size : more.size ?? (own ?? base).size ?? HOUSE.size, on = withTableSize(params, size);
      // before anything changes: a day or a size that is not one throws here
      const out = kept ? { state: kept.match, balls: kept.balls } : newGame(g, { params: on, rng }, buildTable(on, POCKETS[(isDaily ? HOUSE : own ?? { pockets: pocketKey }).pockets]), { goal, race: more.race, drill: more.drill, day, names: match.players.map(p => p.name) });
      remember(); potted = kept?.potted ?? []; useHouse(isDaily);
      if (size !== base.size) furnish({ pockets: pocketKey, cloth: base.cloth, size });
      // A lesson opens with a level cue, a centre tip and no power, and so does the game after it: Cue angle ends
      // with the cue raised, and Call opened that way.
      if (previousLesson || (more.drill && isLesson(more.drill))) Object.assign(stroke, { theta: 0, a: 0, b: 0, pull: 0 });
      take(out); markRack();
      // The lesson card closes outside the table snapshot. Restore the preceding
      // game on Undo instead of a lesson with no instructions or controls.
      if (previousLesson && !lesson()) history = history.filter(s => !s.match.drill || !isLesson(s.match.drill.key));
      mode = 'aim'; stroke.phi = 0; stroke.pull = 0; equip(); aimAtNext();
    },
    /** Start this match (or drill) again from 0–0, keeping its game, goal, race and day. */
    restart() { api.newGame(match.game, match.goal, { race: match.race, drill: match.drill?.key, day: match.drill?.day }); },
    /** After a rack: the next one; after the match: a rematch; after a drill: the same drill again. */
    nextRack() { if (match.winner == null || mode === 'run') return; remember(); potted = []; take(nextRack(match, ctx(), table)); markRack(); stroke.phi = 0; stroke.pull = 0; aimAtNext(); },
    /** The text to share for a day's first result, today's unless another day is given; null before there is one. @param {string} [day] */
    shareDaily(day) { return daily?.share(day ?? daily.today()) ?? null; },
    /** @param {ChoiceId} id */
    choose(id) { if (mode === 'run') return; take(applyChoice(match, balls, id, ctx())); aimAtNext(); },

    // ---- equipment
    /** On the table of the day this and `setPockets` are kept for the game after it. @param {ClothKey} key */
    setCloth(key) { if (own) { own.cloth = key; return CLOTHS[key]; } base = withCloth(base, key); equip(); return CLOTHS[key]; },
    /**
     * Put a cue in one of a seat's four slots (it must be a cue for that slot); the shooter's hand follows at once.
     * @param {import('../contracts').Seat} seat @param {CueSlot} s @param {string} id @returns {CueBuild}
     */
    setCueSlot(seat, s, id) {
      const next = withSlot(loadouts[seat], s, id), b = buildIn(next, s);
      if (progress && !isUnlocked(b, progress.xp())) throw new Error(`${b.name} unlocks at ${b.unlockXp} XP`);
      loadouts[seat] = next; equip(); progress?.saveLoadouts(loadouts); return b;
    },
    /** Both seats' cues at once (a saved rack); throws, changing neither, if a cue is unknown or still locked. @param {readonly [CueLoadout, CueLoadout]} l */
    setLoadouts(l) {
      const next = checkLoadouts(l), xp = progress?.xp();
      if (xp != null && !next.every(r => loadoutUnlocked(r, xp))) throw new Error('a cue in that rack is still locked');
      loadouts = next; equip(); progress?.saveLoadouts(loadouts);
    },
    /** The cue rack for the settings: slots, the cues each may hold, and every cue's metrics and scores. */
    cueRack,
    /** @param {PocketKey} key */
    setPockets(key) { if (mode === 'run') return; if (own) { own.pockets = key; return; } pocketKey = key; table = buildTable(params, POCKETS[key]); },
  };
  return api;
}

/**
 * Both seats' racks, every slot checked (an unknown cue, or one in a slot it is not for, throws before anything changes).
 * @param {readonly [CueLoadout, CueLoadout]} l @returns {[CueLoadout, CueLoadout]}
 */
function checkLoadouts(l) {
  const [a, b] = [0, 1].map(seat => SLOTS.reduce((acc, s) => withSlot(acc, s, l[seat]?.[s]), DEFAULT_LOADOUTS[seat]));
  return [a, b];
}

/**
 * One cue as the rack shows it: what it is made of, what the strike makes of it, and its scores.
 * @typedef {{ build: CueBuild, parts: string, basis: string, metrics: import('./cues.js').CueMetrics, scores: import('./cues.js').CueScores, rating: Partial<Record<CueSlot, number>> }} CueSheet
 */
/** @type {Map<string, CueSheet>} */
const sheets = new Map();
/** The rack, the same for every controller (computed once per cue). */
function cueRack() {
  /** @param {string} id @returns {CueSheet} */
  const sheet = id => {
    let s = sheets.get(id); if (s) return s;
    const build = CUE_BUILDS[id]; if (!build) throw new Error(`unknown cue ${id}`);
    const metrics = cueMetrics(build), scores = cueScores(metrics);
    s = { build, parts: cueParts(build), basis: CUES[build.shaft].basis, metrics, scores, rating: Object.fromEntries(build.slots.map(k => [k, SLOT_RATING[k](scores)])) };
    sheets.set(id, s); return s;
  };
  return { slots: SLOTS, names: SLOT_NAMES, jumpElevation: JUMP_ELEVATION, options: (/** @type {CueSlot} */ slot) => cuesFor(slot).map(c => c.id), sheet };
}

/** @typedef {ReturnType<typeof createController>} Controller */
