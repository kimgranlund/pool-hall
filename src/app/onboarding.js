// The first-run onboarding: which lesson the player is on, what they have passed, the misses on this step, and the
// record on the device (`poolhall.onboarding`) that says whether the flow ran, was skipped or finished, and where to
// resume. No DOM: the controller reports passes and misses here; the view reads `state()` through the model.
// Spec: the onboarding Claude Doc (Kim, 2026-12-18), linked from the onboarding pull requests.

import { cloneBall, createWorld, strike } from '../physics/index.js';
import { runShot } from '../physics/shot.js';
import { createController } from './controller.js';
import { LESSONS } from '../rules/index.js';
import { list, lit, nullable, obj } from './shape.js';

/** @typedef {import('../contracts').LessonKey} LessonKey */
/** @typedef {import('./progress.js').Store} Store */
/**
 * The saved record. started: the flow is open or was left part way, `step` is where it resumes; skipped: Skip was
 * pressed; done: the last lesson passed. `passed` keeps every lesson passed, in lesson order, so the Lessons page can
 * tick them whatever way the player went through.
 * @typedef {{ v: number, status: 'started' | 'skipped' | 'done', step: LessonKey | null, passed: LessonKey[] }} OnboardingRecord
 */
/**
 * What the view reads. status 'new': no record on the device. misses: failed strokes on this step this visit (not
 * saved, never shown as a count); showMe: misses reached SHOW_ME_AFTER, so the retry hint appears.
 * @typedef {{ status: 'new' | OnboardingRecord['status'], step: LessonKey | null, index: number, of: number, passed: readonly LessonKey[], misses: number, feedback: string, showMe: boolean, saved: boolean }} OnboardingState
 */

export const ONBOARDING_KEY = 'poolhall.onboarding';
export const ONBOARDING_VERSION = 1;
/** Misses on one step before the extra hint appears. */
export const SHOW_ME_AFTER = 3;

/** @param {unknown} k @returns {k is LessonKey} */
const isLessonKey = k => typeof k === 'string' && /** @type {readonly string[]} */ (LESSONS).includes(k);
/** @type {import('./shape.js').Is<OnboardingRecord>} */
const isRecord = obj(/** @satisfies {import('./shape.js').Fields<OnboardingRecord>} */ ({ v: lit(ONBOARDING_VERSION), status: lit('started', 'skipped', 'done'), step: nullable(isLessonKey), passed: list(isLessonKey) }));

/**
 * A saved record read back, or null when there is none or it cannot be used (another version, malformed): either way
 * the player is treated as new, and the flow shows again, which costs a returning player one Skip.
 * @param {string | null} text @returns {OnboardingRecord | null}
 */
export function parseOnboarding(text) {
  if (text == null) return null;
  /** @type {unknown} */ let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!isRecord(d)) return null;
  const { status, step, passed } = d;
  return { v: ONBOARDING_VERSION, status, step, passed: LESSONS.filter(k => passed.includes(k)) };
}

/**
 * What the page opens with. welcome: a first visit (no profile, no record) that is not a shot link or player mode;
 * resume: the flow was left part way, so a resume line offers Resume lesson or Choose a game; null: straight to the game.
 * A player with a profile but no record has played before this flow existed, so nothing opens by itself.
 * @param {{ record: OnboardingRecord | null, hasProfile: boolean, link: boolean }} o @returns {'welcome' | 'resume' | null}
 */
export function entry(o) {
  if (o.link) return null;
  if (!o.record) return o.hasProfile ? null : 'welcome';
  return o.record.status === 'started' && o.record.step != null ? 'resume' : null;
}

/**
 * The live onboarding. Every change is saved at once; storage that throws (a sandboxed frame, a full quota) keeps the
 * state for this visit and `saved` says so, and the flow shows again next visit (spec: as the tap hint does).
 * @param {{ storage?: Store | null, warn?: (msg: string) => void }} [opts]
 */
export function createOnboarding(opts = {}) {
  const store = opts.storage ?? null, warn = opts.warn ?? (m => console.warn(`onboarding: ${m}`));
  /** @type {OnboardingRecord | null} */ let record = null;
  let saved = !!store, misses = 0, feedback = '';
  if (store) {
    try { record = parseOnboarding(store.getItem(ONBOARDING_KEY)); } catch (e) { warn(`cannot read: ${e}`); saved = false; }
  }
  /** @type {OnboardingState | null} */ let cached = null;

  /** @param {OnboardingRecord} r */
  function put(r) {
    record = r; cached = null;
    if (!store) return;
    try { store.setItem(ONBOARDING_KEY, JSON.stringify(r)); saved = true; } catch (e) { warn(`cannot save: ${e}`); saved = false; }
  }
  const passedNow = () => record?.passed ?? [];
  /** @param {LessonKey | null} step @param {OnboardingRecord['status']} status */
  const go = (step, status) => { if (step !== record?.step) { misses = 0; feedback = ''; } put({ v: ONBOARDING_VERSION, status, step, passed: [...passedNow()] }); };

  return {
    /** @returns {OnboardingRecord | null} */
    record: () => record && structuredClone(record),
    /** Cached until something changes: the view reads it every frame. @returns {OnboardingState} */
    state() {
      if (!cached) {
        const step = record?.step ?? null;
        cached = { status: record?.status ?? 'new', step, index: step ? LESSONS.indexOf(step) : -1, of: LESSONS.length, passed: [...passedNow()], misses, feedback, showMe: misses >= SHOW_ME_AFTER, saved };
      }
      return cached;
    },
    /** Start lessons on the welcome: the first lesson. */
    begin() { go(LESSONS[0], 'started'); },
    /** Resume lesson after a resume line: the step saved, unchanged. */
    resume() { if (record?.step) go(record.step, 'started'); },
    /**
     * Open one lesson (the Lessons page in Settings); the lessons carry on from there. A flow already skipped or done
     * keeps that status, so leaving a replayed lesson part way does not bring the resume line back.
     * @param {LessonKey} key
     */
    open(key) { if (!isLessonKey(key)) throw new Error(`unknown lesson ${key}`); feedback = ''; go(key, record && record.status !== 'started' ? record.status : 'started'); },
    /** Skip, from the welcome or any step: the setup screen opens. A finished flow stays done. */
    skip() { if (record?.status !== 'done') go(null, 'skipped'); },
    /**
     * The controller reports a pass. The next lesson opens; after the last a started flow is done. A pass on a lesson that is
     * not the open step (a replay from the Lessons page after finishing) is recorded and moves nothing else.
     * @param {LessonKey} key
     */
    passed(key) {
      const passed = LESSONS.filter(k => k === key || passedNow().includes(k));
      if (!record || record.step !== key) { put({ v: ONBOARDING_VERSION, status: record?.status ?? 'started', step: record?.step ?? null, passed }); return; }
      const i = LESSONS.indexOf(key), next = i + 1 < LESSONS.length ? LESSONS[i + 1] : null;
      misses = 0; feedback = '';
      put({ v: ONBOARDING_VERSION, status: !next && record.status === 'started' ? 'done' : record.status, step: next, passed });
    },
    /** Keep the verdict for this attempt after the automatic reset clears the choice. @param {LessonKey} key @param {string} [message] */
    missed(key, message = '') { if (record?.step === key) { misses++; feedback = message; cached = null; } },
  };
}
/** @typedef {ReturnType<typeof createOnboarding>} Onboarding */

/**
 * Prepare an example on the standard lesson table. It has its own controller so a
 * demonstration cannot earn a pass, alter a call or move the player's cue ball.
 * @param {LessonKey} key
 */
export function lessonExample(key) {
  const c = createController({ seed: 1 });
  c.newGame('drill', undefined, { drill: key });
  const m = c.model();
  if (key === 'lesson-angle') c.setElevation(40);
  else if (key === 'lesson-power') { c.setAim(0); c.setPower(0.195); }
  else {
    const cue = m.balls[0], one = m.balls[1];
    // Aim through the ghost ball for the marked corner. Call the bottom right in the last lesson.
    const p = m.table.pockets[key === 'lesson-call' ? 1 : 3];
    const phi = Math.atan2(p.my - one.y, p.mx - one.x), d = 2*m.params.R;
    c.setAim(Math.atan2(one.y - cue.y - d*Math.sin(phi), one.x - cue.x - d*Math.cos(phi)));
    c.setPower(key === 'lesson-draw' ? 0.616 : 0.4);
    if (key === 'lesson-draw') c.setTip(0, -0.4);
    if (key === 'lesson-call') { c.callBallAt(one.x, one.y); c.callPocket(p.i); }
  }
  return c;
}

/** Record a short example once on demand, as when opening a shared shot.
 * @param {LessonKey} key */
export function recordExample(key) {
  const c = lessonExample(key);
  const model = c.model(), setup = { model, power: c.power() };
  if (key === 'lesson-aim' || key === 'lesson-angle') return { setup, shot: null };
  const { params, table } = model, balls = model.balls.map(cloneBall), V = setup.power.V;
  const { miscue } = strike(params, balls[0], { ...model.stroke, V });
  /** @type {import('../contracts').ShotChunk[]} */ const chunks = [];
  runShot(createWorld({ params, table, balls: balls.map(cloneBall) }), chunk => chunks.push(chunk));
  const end = chunks.at(-1)?.end;
  if (!end) throw new Error('Incomplete lesson example');
  return { setup, shot: { params, table, balls, chunks, end, strike: { V, miscue } } };
}
