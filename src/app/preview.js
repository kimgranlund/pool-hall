// Aim preview: the predicted paths of the cue ball and the first ball it hits, for the stroke as
// set now. A real simulation of the shot (throw, squirt, swerve, cushions), run on a preview worker
// whenever aim, spin, elevation or pull change, cut short to 'short' (0.8 s after first contact)
// or run to rest ('full').

import { advance, anyMoving, cloneBall, createWorld, strike, H } from '../physics/index.js';

/** @typedef {import('../contracts').Params} Params */
/** @typedef {import('../contracts').Table} Table */
/** @typedef {import('../contracts').BallState} BallState */
/** @typedef {import('../contracts').ShotInput} ShotInput */
/** @typedef {'off' | 'short' | 'full'} PreviewLength */
/** @typedef {{ cue: [number, number][], obj: [number, number][] | null, objId: number | null, V: number }} PreviewPaths */
/** @typedef {{ job: number, params: Params, table: Table, balls: BallState[], input: ShotInput, length: 'short' | 'full' }} PreviewRequest */
/** @typedef {{ job: number, paths: PreviewPaths } | { job: number, error: string }} PreviewReply */
/** @typedef {{ postMessage(m: PreviewRequest): void, terminate(): void, onmessage: ((e: MessageEvent<PreviewReply>) => void) | null, onerror: ((e: Event) => void) | null }} PreviewWorkerLike */
/** @typedef {ReturnType<typeof import('./controller.js').createController>} Controller */

/** Seconds of play shown after the first contact in 'short'. */
export const SHORT_AFTER = 0.8;
const EVERY = 20;               // substeps between path points: 10 ms of play
const MAX_FULL = 20, MAX_BEFORE = 6;

/**
 * Simulate the stroke and trace the cue ball and the first ball it hits.
 * @param {Params} params @param {Table} table @param {readonly BallState[]} balls @param {ShotInput} input @param {'short' | 'full'} length
 * @returns {PreviewPaths}
 */
export function previewPaths(params, table, balls, input, length) {
  const w = createWorld({ params, table, balls: balls.map(cloneBall) });
  const cue = w.balls.find(b => b.id === 0);
  if (!cue || !cue.on) return { cue: [], obj: null, objId: null, V: input.V };
  strike(params, cue, input);
  /** @type {[number, number][]} */ const cp = [[cue.x, cue.y]];
  /** @type {[number, number][] | null} */ let op = null;
  /** @type {BallState | null} */ let obj = null;
  // The event solver runs from point to point and stops exactly at the cue ball's first ball contact.
  const DT = EVERY*H, first = () => w.events.find(e => e.type === 'ball' && e.ids.includes(0));
  let t = 0, tContact = -1;
  while (anyMoving(w)) {
    const end = length === 'full' ? MAX_FULL : tContact >= 0 ? tContact + SHORT_AFTER : MAX_BEFORE;
    const h = Math.min((Math.floor(t/DT + 1e-9) + 1)*DT, end) - t;
    if (h <= 1e-12) break;
    t += advance(w, h, obj ? {} : { stop: () => !!first() });
    const e = obj ? null : first();
    if (e) { const id = e.ids[0] === 0 ? e.ids[1] : e.ids[0]; obj = /** @type {BallState} */ (w.balls.find(b => b.id === id)); op = [[obj.x, obj.y]]; tContact = t; cp.push([cue.x, cue.y]); continue; }
    if (cue.on) cp.push([cue.x, cue.y]);
    if (obj && op && obj.on) op.push([obj.x, obj.y]);
  }
  if (cue.on) cp.push([cue.x, cue.y]);
  if (obj && op && obj.on) op.push([obj.x, obj.y]);
  return { cue: cp, obj: op, objId: obj ? obj.id : null, V: input.V };
}

/**
 * Keeps a preview in step with the controller: call `update` once per frame.
 * @param {{ spawn?: () => PreviewWorkerLike | null }} [opts]
 */
export function createPreview(opts = {}) {
  /** @type {PreviewWorkerLike | null} */ let worker = null;
  try { worker = opts.spawn?.() ?? null; } catch { worker = null; }
  /** @type {PreviewLength} */ let length = 'short';
  /** @type {PreviewPaths | null} */ let paths = null;
  let job = 0, inFlight = false, sentKey = '', wantKey = '', pathsKey = '', lastV = 2.5, lastLocal = 0;
  /** @type {PreviewRequest | null} */ let want = null;

  const send = () => {
    if (!want || inFlight || wantKey === sentKey) return;
    sentKey = wantKey; const req = { ...want, job: ++job };
    if (worker) { inFlight = true; worker.postMessage(req); }
    else { paths = previewPaths(req.params, req.table, req.balls, req.input, req.length); pathsKey = sentKey; }
  };
  if (worker) {
    worker.onmessage = e => { inFlight = false; const r = e.data; if (r.job === job && 'paths' in r && sentKey === wantKey) { paths = r.paths; pathsKey = sentKey; } send(); };
    worker.onerror = e => { e.preventDefault?.(); worker = null; inFlight = false; };
  }

  return {
    /** @param {Controller} c @param {number} [now] ms, to pace the main-thread fallback */
    update(c, now = 0) {
      const m = c.model();
      if (m.lastStrike) lastV = m.lastStrike.V;
      if (length === 'off' || !(m.mode === 'aim' || m.mode === 'pull' || m.mode === 'adjust')) { paths = null; wantKey = sentKey = ''; want = null; return; }
      const pw = c.power().V, V = pw > 0 ? pw : lastV, s = m.stroke;
      const input = { phi: s.phi, theta: s.theta, a: s.a, b: s.b, V };
      const key = JSON.stringify([input, length, m.balls.map(b => [b.x, b.y, b.on]), m.pockets, m.params.size, m.params.cloth, m.cueBuild.id]);
      if (key === wantKey) return;
      wantKey = key; want = { job: 0, params: m.params, table: m.table, balls: m.balls.map(cloneBall), input, length };
      if (!worker && now - lastLocal < 100) return;   // on this thread: at most ten a second
      lastLocal = now; send();
    },
    /** @param {PreviewLength} l */
    setLength(l) { length = l; paths = null; wantKey = sentKey = ''; },
    length: () => length,
    /** The latest paths while aiming, or null (none yet, or not aiming). Right after the stroke changes they can be the previous stroke's for one worker round trip, so a drawing doesn't flicker; `current` says whether they are this stroke's. */
    paths: () => (wantKey && wantKey === sentKey ? paths : null),
    /** Whether `paths()` is for the stroke as set now. */
    current: () => !!wantKey && pathsKey === wantKey,
    kind: () => worker ? 'worker' : 'thread',
  };
}
