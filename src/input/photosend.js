// Sending a photo: choose one, wait while Claude reads it, and go on to the check, or hear what to do instead. The dialog
// covers the game, whose match waits untouched behind it (main.js runs no frame of it while this is open).

import { openPicture } from './photopicture.js';

/** @typedef {import('../contracts').PhotoMarks} PhotoMarks */
/** @typedef {import('../contracts').PhotoLayout} PhotoLayout */
/** @typedef {import('./photopicture.js').Picture} Picture */
/** @typedef {import('../app/photoread.js').Ask<Blob>} AskPhoto */
/** @typedef {{ layout: PhotoLayout, pose: number[], fit: import('../app/photo-worker.js').Fit, marks: PhotoMarks, picture: Picture }} ReadPhoto */
/**
 * claude: how to ask, or null where this page cannot; read and solve: src/app/photoread.js; opening: before the dialog
 * covers the match; done: a layout to check, and whether the player has a ball to add that the photo does not show; steps and scores: src/app/photosteps.js.
 * @typedef {object} SendPorts
 * @property {Promise<((signal: AbortSignal) => AskPhoto) | null>} claude
 * @property {(photo: Picture, ask: AskPhoto, step: (s: 'places' | 'closer' | 'names', found?: PhotoMarks) => void) => Promise<PhotoMarks>} read
 * @property {(job: import('../app/photoread.js').PhotoJob) => Promise<import('../app/photoread.js').PhotoReply>} solve
 * @property {import('../app/photosteps.js').Steps} steps
 * @property {typeof import('../app/photosteps.js').scores} scores
 * @property {() => void} opening
 * @property {(r: ReadPhoto, more: boolean) => void} done
 */

const START = 'Choose a photo of a 9 ft table with the balls at rest. Get at least four pockets, the rails and all the balls in it. Claude reads it on your own Claude account, in about 40 seconds, and may ask you first. Pool Hall does not keep the photo.';
const STEPS = {
  open: 'Opening the photo.', places: 'Finding the table and the balls.',
  closer: 'The table is small in this photo. Looking closer.', names: 'Checking the number of each ball.', solve: 'Working out where the balls lie.',
};
const SMALLER = 'This looks like a table smaller than 9 ft. Pool Hall only has a 9 ft table, so a shot here is longer than on yours. Go on as if it were 9 ft, or choose another photo.';
const HIDDEN = 'Part of the table is not in this photo. Are there any balls there?';
const ROUGH = 'The rails are hard to make out in this photo, so the balls may be out of place. You can drag them right on the next screen. Are there any balls the photo does not show?';
/** A smaller share of the table than this outside the photo is no more than the pose's own error. */
const EDGE = 0.01;
/** By a reader's, solver's or claude.ai's code. @type {Readonly<Record<string, string>>} */
const FAILED = {
  file: 'This file cannot be opened as a picture. Choose a JPEG or PNG photo.',
  table: 'There is no pool table to read in this photo. Choose one that shows the whole table.',
  balls: 'There are no balls to read on this table. Choose a photo that shows them all.',
  pockets: 'Too few pockets are in this photo to work out where the balls lie. Choose one with at least four pockets.',
  fit: 'This photo does not show the rails well enough to work out where the balls lie. Take it from higher up or nearer, with all the rails in it.',
  answer: 'The answer about this photo made no sense. Try again.',
  not_granted: 'Claude was not allowed to read the photo. Reload the page to be asked again.',
  rate_limited: 'Your Claude account has reached its usage limit. Try again later.',
  session_expired: 'Your Claude sign-in has ended. Sign in again, then reload the page.',
};
const OTHER = 'Claude could not read the photo just now. Try again.';
/** Failures the same photo cannot get past. */
const FINAL = ['file', 'table', 'balls', 'pockets', 'fit', 'not_granted', 'session_expired'];

/** @param {SendPorts} ports */
export function bindPhotoSend(ports) {
  const { steps, scores } = ports;
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const dlg = /** @type {HTMLDialogElement} */ ($('#photosend')), file = /** @type {HTMLInputElement} */ ($('#photofile')), btn = $('#photobtn'), time = $('#phototime');
  /** @type {((signal: AbortSignal) => AskPhoto) | null} */ let claude = null;
  /** The reading under way; aborting it also marks it as no longer wanted. @type {AbortController | null} */ let run = null;
  /** @type {Picture | null} */ let picture = null;
  /** @type {PhotoMarks | null} */ let marks = null;
  /** A layout that waits for the player's word on the balls the photo does not show. @type {ReadPhoto | null} */ let waiting = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */ let clock;

  /** @param {string} text @param {{ busy?: boolean, retry?: boolean, nine?: boolean, more?: boolean }} [now] more: ask whether there are balls the photo does not show */
  const say = (text, { busy = false, retry = false, nine = false, more = false } = {}) => {
    $('#photosay').textContent = text; dlg.toggleAttribute('data-busy', busy);
    $('#photopick').hidden = busy || more; $('#photoall').hidden = $('#photosome').hidden = !more; if (!more) waiting = null; $('#photopick').textContent = picture || text !== START ? 'Choose another photo' : 'Choose a photo';
    $('#photoretry').hidden = !retry; $('#photonine').hidden = !nine; $('#photopick').dataset.variant = nine ? 'secondary' : 'primary'; $('#photostop').textContent = busy ? 'Cancel' : 'Close';
    if (busy === time.hidden) {
      time.hidden = !busy; clearInterval(clock);
      const from = performance.now(), tick = () => { const s = Math.round((performance.now() - from)/1000); time.textContent = `${s} second${s === 1 ? '' : 's'}`; };
      if (busy) { tick(); clock = setInterval(tick, 1000); $('#photostop').focus(); }
    }
  };
  /** Puts back the steps of the photo read before, for a reading that is given up. @type {(() => void) | null} */ let undo = null;
  const open = (/** @type {ReadPhoto} */ r, /** @type {boolean} */ more) => { undo = null; dlg.close(); ports.done(r, more); };
  const stop = () => { run?.abort(); run = null; };
  /** One reading from start to end. `work` gives a layout or throws. @param {(signal: AbortSignal) => Promise<ReadPhoto | 'smaller'>} work */
  const go = async work => {
    stop(); const mine = run = new AbortController();
    try {
      const r = await work(mine.signal); if (mine.signal.aborted) return;
      if (r === 'smaller') say(SMALLER, { nine: true });
      else if (r.fit.rough || r.fit.hidden > EDGE) { say(r.fit.rough ? ROUGH : HIDDEN, { more: true }); waiting = r; $('#photoall').focus(); }
      else open(r, false);
    } catch (e) {
      if (mine.signal.aborted) return;
      const code = String(/** @type {any} */ (e)?.code ?? '');
      if (!FAILED[code]) console.warn('photo:', e);
      say(FAILED[code] ?? OTHER, { retry: !FINAL.includes(code) });
    } finally { if (run === mine) run = null; }
  };
  /** @param {PhotoMarks} m @param {Picture} p @param {boolean} nine @returns {Promise<ReadPhoto | 'smaller'>} */
  const place = async (m, p, nine) => {
    say(STEPS.solve, { busy: true }); steps.start('sights', 'camera', 'size', 'places');
    const r = await ports.solve({ marks: m, gray: p.gray(), nine });
    if ('error' in r) throw new Error(r.error);
    if ('refused' in r) throw Object.assign(new Error('refused'), { code: r.refused });
    steps.done(scores.solved(r.fit));
    return r.layout.size === '9ft' ? { ...r, marks: m, picture: p } : 'smaller';
  };
  /** @param {Picture} p */
  const read = p => go(async signal => {
    if (!claude) throw new Error('This page cannot ask Claude.');
    const ask = claude(signal);
    marks = await ports.read(p, ask, (s, found) => {
      if (signal.aborted) return;
      say(STEPS[s], { busy: true });
      if (found) { steps.done({ table: scores.table(found), balls: scores.sure(found) }); steps.start('numbers'); }
      else { steps.done({ open: scores.open(p) }); steps.start('table', 'balls'); }
    });
    signal.throwIfAborted(); steps.done({ numbers: scores.sure(marks) });
    return place(marks, p, false);
  });

  btn.addEventListener('click', () => { ports.opening(); undo = steps.hold(); picture = marks = null; say(START); dlg.showModal(); });
  $('#photopick').addEventListener('click', () => file.click());
  const chosen = async (/** @type {File} */ f) => {
    stop(); picture = marks = null; say(STEPS.open, { busy: true }); steps.start('open');
    const opening = run = new AbortController();
    const p = await openPicture(f).catch(() => null); if (opening.signal.aborted) return;
    if (!p) { say(FAILED.file); return; }
    picture = p; await read(p);
  };
  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f && dlg.open) void chosen(f); });   // emptied, so that the same file can be chosen again
  $('#photoretry').addEventListener('click', () => { if (picture) void read(picture); });
  $('#photonine').addEventListener('click', () => { const m = marks, p = picture; if (m && p) void go(() => place(m, p, true)); });
  for (const [id, more] of /** @type {const} */ ([['#photoall', false], ['#photosome', true]])) $(id).addEventListener('click', () => { if (waiting) open(waiting, more); });
  $('#photostop').addEventListener('click', () => { if (run) { stop(); picture = null; say(START); $('#photopick').focus(); } else dlg.close(); });
  dlg.addEventListener('close', () => { stop(); undo?.(); undo = null; picture = marks = waiting = null; dlg.removeAttribute('data-busy'); time.hidden = true; clearInterval(clock); });
  void ports.claude.then(c => { claude = c; btn.hidden = !c; });

  return { isOpen: () => dlg.open };
}
