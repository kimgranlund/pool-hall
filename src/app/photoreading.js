// Reading one photo, from the file to a layout to check: which step it is at, what it asks the player and why it failed.
// The words are here once, so that the photo dialog and the phone's photo page say the same. It draws nothing.

/** @typedef {import('../contracts').PhotoMarks} PhotoMarks */
/** @typedef {import('../contracts').PhotoBall} PhotoBall */
/** @typedef {import('../contracts').PhotoLayout} PhotoLayout */
/** @typedef {import('../contracts').TableSize} TableSize */
/** @typedef {import('./photoread.js').Photo<Blob> & { canvas: HTMLCanvasElement, gray: () => Uint8Array }} Picture  src/input/photopicture.js makes it */
/** @typedef {import('./photoread.js').Ask<Blob>} AskPhoto */
/** @typedef {{ layout: PhotoLayout, pose: number[], fit: import('./photo-worker.js').Fit, marks: PhotoMarks, picture: Picture }} ReadPhoto */
/**
 * state: choose a photo, busy, size (which size is the table?), more (balls the photo does not show?) or failed.
 * chosen: a photo was opened before; retry: the same one can be tried again; since: when the wait began, ms; seen: the
 * balls as first placed, before their numbers are read.
 * @typedef {{ state: 'choose' | 'busy' | 'size' | 'more' | 'failed', text: string, chosen: boolean, retry: boolean, since: number, seen: readonly PhotoBall[] }} ReadingModel
 */
/**
 * claude: how to ask, or null where this page cannot; open, read and solve: src/input/photopicture.js and photoread.js;
 * done: a layout to check, and whether the player has a ball to add that the photo does not show.
 * @typedef {object} ReadingPorts
 * @property {Promise<((signal: AbortSignal) => AskPhoto) | null>} claude
 * @property {(file: Blob) => Promise<Picture>} open
 * @property {(photo: Picture, ask: AskPhoto, step: (s: 'places' | 'closer' | 'names', found?: PhotoMarks) => void) => Promise<PhotoMarks>} read
 * @property {(job: import('./photoread.js').PhotoJob) => Promise<import('./photoread.js').PhotoReply>} solve
 * @property {import('./photosteps.js').Steps} steps
 * @property {typeof import('./photosteps.js').scores} scores
 * @property {(r: ReadPhoto, more: boolean) => void} done
 * @property {() => void} changed
 */

const START = 'Choose a photo of a 7, 8 or 9 ft table with the balls at rest. Get at least four pockets, the rails and all the balls in it. The photo goes to Claude, made by Anthropic, which reads it in about 40 seconds. In the Claude app that is your own account, which may ask you first. Pool Hall does not keep the photo.';
const STEPS = {
  open: 'Opening the photo.', places: 'Finding the table and the balls.',
  closer: 'The table is small in this photo. Looking closer.', names: 'Checking the number of each ball.', solve: 'Working out where the balls lie.',
};
const SIZE = 'Which size is this table? The photo does not show it for certain, and every shot depends on it. Most bar tables are 7 ft and most home tables 8 ft.';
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
  limit_visitor: 'You have used up today’s photos and questions. They are back at midnight UTC.', limit_day: 'Photo reading has reached its limit for today. It is back at midnight UTC.',
  limit_month: 'Photo reading has reached its limit for this month. It is back on the 1st.', busy: 'Claude is busy just now. Try again in a minute.',
};
const OTHER = 'Claude could not read the photo just now. Try again.';
/** Failures the same photo cannot get past. */
const FINAL = ['file', 'table', 'balls', 'pockets', 'fit', 'not_granted', 'session_expired', 'limit_visitor', 'limit_day', 'limit_month'];

/** @param {ReadingPorts} ports */
export function createPhotoReading({ claude: asked, open, read, solve, steps, scores, done, changed }) {
  /** @type {((signal: AbortSignal) => AskPhoto) | null} */ let claude = null;
  /** The reading under way; aborting it also marks it as no longer wanted. @type {AbortController | null} */ let run = null;
  /** @type {Picture | null} */ let picture = null;
  /** @type {PhotoMarks | null} */ let marks = null;
  /** A layout that waits for the player's word on the balls the photo does not show. @type {ReadPhoto | null} */ let waiting = null;
  /** Puts back the steps of the photo read before, for a reading that is given up. @type {(() => void) | null} */ let undo = null;
  const EMPTY = /** @type {ReadingModel} */ ({ state: 'choose', text: START, chosen: false, retry: false, since: 0, seen: [] });
  let now = EMPTY, early = false;

  /** @param {ReadingModel['state']} state @param {string} text @param {boolean} [retry] */
  const say = (state, text, retry = false) => {
    if (state !== 'more') waiting = null;
    now = { ...now, state, text, retry, chosen: !!picture || text !== START, since: state !== 'busy' ? 0 : now.since || performance.now(), seen: state === 'choose' || state === 'failed' ? [] : now.seen };
    changed();
  };
  const finish = (/** @type {ReadPhoto} */ r, /** @type {boolean} */ more) => { undo = null; done(r, more); };
  const stop = () => { run?.abort(); run = null; };
  /** One reading from start to end. `work` gives a layout or throws. @param {(signal: AbortSignal) => Promise<ReadPhoto | 'unsized'>} work */
  const go = async work => {
    stop(); const mine = run = new AbortController();
    try {
      const r = await work(mine.signal); if (mine.signal.aborted) return;
      if (r === 'unsized') say('size', SIZE);
      else if (r.fit.rough || r.fit.hidden > EDGE) { say('more', r.fit.rough ? ROUGH : HIDDEN); waiting = r; }
      else finish(r, false);
    } catch (e) {
      if (mine.signal.aborted) return;
      const code = String(/** @type {any} */ (e)?.code ?? '');
      if (!FAILED[code]) console.warn('photo:', e);
      say('failed', FAILED[code] ?? OTHER, !FINAL.includes(code));
    } finally { if (run === mine) run = null; }
  };
  /** @param {PhotoMarks} m @param {Picture} p @param {TableSize | null} size by the player's word @returns {Promise<ReadPhoto | 'unsized'>} */
  const place = async (m, p, size) => {
    say('busy', STEPS.solve); steps.start('sights', 'camera', 'size', 'places');
    const r = await solve({ marks: m, gray: p.gray(), size });
    if ('error' in r) throw new Error(r.error);
    if ('refused' in r) throw Object.assign(new Error('refused'), { code: r.refused });
    steps.done(scores.solved(r.fit));
    return r.fit.sized === 'guessed' ? 'unsized' : { ...r, marks: m, picture: p };
  };
  /** Where the balls lie by the first look alone, to show while their numbers are read. The full answer decides, so a failure here says nothing.
   *  @param {PhotoMarks} m @param {Picture} p @param {AbortSignal} signal */
  const glimpse = async (m, p, signal) => {
    const r = await solve({ marks: m, gray: p.gray(), size: '9ft' }).catch(() => null);
    if (r && 'layout' in r && !signal.aborted && now.state === 'busy') { now = { ...now, seen: r.layout.balls }; changed(); }
  };
  /** @param {Picture} p */
  const start = p => go(async signal => {
    if (!claude) throw new Error('This page cannot ask Claude.');
    marks = await read(p, claude(signal), (s, found) => {
      if (signal.aborted) return;
      say('busy', STEPS[s]);
      if (found) { steps.done({ table: scores.table(found), balls: scores.sure(found) }); steps.start('numbers'); if (early) void glimpse(found, p, signal); }
      else { steps.done({ open: scores.open(p) }); steps.start('table', 'balls'); }
    });
    signal.throwIfAborted(); steps.done({ numbers: scores.sure(marks) });
    return place(marks, p, null);
  });
  void asked.then(c => { claude = c; });

  return {
    /** @returns {ReadingModel} */ model: () => now,
    /** A new visit: nothing chosen yet. @param {boolean} [glimpsed] place the balls from the first look too (`seen`) */
    begin(glimpsed = false) { early = glimpsed; undo = steps.hold(); picture = marks = null; now = EMPTY; changed(); },
    /** @param {Blob} file */
    async choose(file) {
      stop(); picture = marks = null; now = EMPTY; say('busy', STEPS.open); steps.start('open');
      const opening = run = new AbortController();
      const p = await open(file).catch(() => null); if (opening.signal.aborted) return;
      if (!p) { say('failed', FAILED.file); return; }
      picture = p; await start(p);
    },
    retry() { if (picture) void start(picture); },
    /** The table's size, by the player's word: the same marks are placed again, and Claude is not asked again. @param {TableSize} size */
    size(size) { const m = marks, p = picture; if (m && p) void go(() => place(m, p, size)); },
    /** The player's word on balls the photo does not show. @param {boolean} more */
    answer(more) { if (waiting) finish(waiting, more); },
    /** Stop the reading under way and choose again. False when there is none. */
    cancel() { if (!run) return false; stop(); picture = null; say('choose', START); return true; },
    /** Given up, or done with. */
    end() { stop(); undo?.(); undo = null; picture = marks = waiting = null; now = EMPTY; },
  };
}
/** @typedef {ReturnType<typeof createPhotoReading>} PhotoReading */
