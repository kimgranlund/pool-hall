// Sending a photo: choose one, wait while Claude reads it, and go on to the check, or hear what to do instead. The dialog
// covers the game, whose match waits untouched behind it (main.js runs no frame of it while this is open).

import { openPicture } from './photopicture.js';

/** @typedef {import('../contracts').PhotoMarks} PhotoMarks */
/** @typedef {import('../contracts').PhotoLayout} PhotoLayout */
/** @typedef {import('./photopicture.js').Picture} Picture */
/** @typedef {import('../app/photoread.js').Ask<Blob>} AskPhoto */
/** @typedef {{ layout: PhotoLayout, pose: number[], marks: PhotoMarks, picture: Picture }} ReadPhoto */
/**
 * claude: how to ask, or null where this page cannot; read and solve: src/app/photoread.js; opening: before the dialog
 * covers the match; done: a layout to check.
 * @typedef {object} SendPorts
 * @property {Promise<((signal: AbortSignal) => AskPhoto) | null>} claude
 * @property {(photo: Picture, ask: AskPhoto, step: (s: 'places' | 'closer' | 'names') => void) => Promise<PhotoMarks>} read
 * @property {(job: import('../app/photoread.js').PhotoJob) => Promise<import('../app/photoread.js').PhotoReply>} solve
 * @property {() => void} opening
 * @property {(r: ReadPhoto) => void} done
 */

const START = 'Choose a photo of a 9 ft table with the balls at rest. Get at least four pockets, the rails and all the balls in it. Claude reads it on your own Claude account and may ask you first. Pool Hall does not keep the photo.';
const STEPS = {
  open: 'Opening the photo.', places: 'Finding the table and the balls. Reading a photo takes about 40 seconds.',
  closer: 'The table is small in this photo. Looking closer.', names: 'Checking the number of each ball.', solve: 'Working out where the balls lie.',
};
const SMALLER = 'This looks like a table smaller than 9 ft. Pool Hall only has a 9 ft table, so the shots would not match yours. Choose another photo, or go on if the table is a 9 ft one.';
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
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const dlg = /** @type {HTMLDialogElement} */ ($('#photosend')), file = /** @type {HTMLInputElement} */ ($('#photofile')), btn = $('#photobtn'), time = $('#phototime');
  /** @type {((signal: AbortSignal) => AskPhoto) | null} */ let claude = null;
  /** The reading under way; aborting it also marks it as no longer wanted. @type {AbortController | null} */ let run = null;
  /** @type {Picture | null} */ let picture = null;
  /** @type {PhotoMarks | null} */ let marks = null;
  /** @type {ReturnType<typeof setInterval> | undefined} */ let clock;

  /** @param {string} text @param {{ busy?: boolean, retry?: boolean, nine?: boolean }} [now] */
  const say = (text, { busy = false, retry = false, nine = false } = {}) => {
    $('#photosay').textContent = text; dlg.toggleAttribute('data-busy', busy);
    $('#photopick').hidden = busy; $('#photopick').textContent = picture || text !== START ? 'Choose another photo' : 'Choose a photo';
    $('#photoretry').hidden = !retry; $('#photonine').hidden = !nine; $('#photostop').textContent = busy ? 'Cancel' : 'Close';
    if (busy === time.hidden) {
      time.hidden = !busy; clearInterval(clock);
      const from = performance.now(), tick = () => { time.textContent = `${Math.round((performance.now() - from)/1000)} s`; };
      if (busy) { tick(); clock = setInterval(tick, 1000); $('#photostop').focus(); }
    }
  };
  const stop = () => { run?.abort(); run = null; };
  /** One reading from start to end. `work` gives a layout or throws. @param {(signal: AbortSignal) => Promise<ReadPhoto | 'smaller'>} work */
  const go = async work => {
    stop(); const mine = run = new AbortController();
    try {
      const r = await work(mine.signal); if (mine.signal.aborted) return;
      if (r === 'smaller') say(SMALLER, { nine: true });
      else { dlg.close(); ports.done(r); }
    } catch (e) {
      if (mine.signal.aborted) return;
      const code = String(/** @type {any} */ (e)?.code ?? '');
      if (!FAILED[code]) console.warn('photo:', e);
      say(FAILED[code] ?? OTHER, { retry: !FINAL.includes(code) });
    } finally { if (run === mine) run = null; }
  };
  /** @param {PhotoMarks} m @param {Picture} p @param {boolean} nine @returns {Promise<ReadPhoto | 'smaller'>} */
  const place = async (m, p, nine) => {
    say(STEPS.solve, { busy: true });
    const r = await ports.solve({ marks: m, gray: p.gray(), nine });
    if ('error' in r) throw new Error(r.error);
    if ('refused' in r) throw Object.assign(new Error('refused'), { code: r.refused });
    return r.layout.size === '9ft' ? { ...r, marks: m, picture: p } : 'smaller';
  };
  /** @param {Picture} p */
  const read = p => go(async signal => {
    if (!claude) throw new Error('This page cannot ask Claude.');
    const ask = claude(signal);
    marks = await ports.read(p, ask, s => { if (!signal.aborted) say(STEPS[s], { busy: true }); });
    signal.throwIfAborted();
    return place(marks, p, false);
  });

  btn.addEventListener('click', () => { ports.opening(); picture = marks = null; say(START); dlg.showModal(); });
  $('#photopick').addEventListener('click', () => file.click());
  const chosen = async (/** @type {File} */ f) => {
    stop(); picture = marks = null; say(STEPS.open, { busy: true });
    const opening = run = new AbortController();
    const p = await openPicture(f).catch(() => null); if (opening.signal.aborted) return;
    if (!p) { say(FAILED.file); return; }
    picture = p; await read(p);
  };
  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f && dlg.open) void chosen(f); });   // emptied, so that the same file can be chosen again
  $('#photoretry').addEventListener('click', () => { if (picture) void read(picture); });
  $('#photonine').addEventListener('click', () => { const m = marks, p = picture; if (m && p) void go(() => place(m, p, true)); });
  $('#photostop').addEventListener('click', () => { if (run) { stop(); picture = null; say(START); $('#photopick').focus(); } else dlg.close(); });
  dlg.addEventListener('close', () => { stop(); picture = marks = null; time.hidden = true; clearInterval(clock); });
  void ports.claude.then(c => { claude = c; btn.hidden = !c; });

  return { isOpen: () => dlg.open };
}
