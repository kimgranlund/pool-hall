// The photo layout (the balls read from a photo of a real table) while the player checks it: which balls need a look
// and why, moving and relabelling them, and the confirmed layout. It keeps its own balls and never touches the match
// (src/app/CONTEXT.md).

import { DEFAULT_PARAMS, buildTable, withTableSize } from '../physics/index.js';

/** @typedef {import('../contracts').PhotoLayout} PhotoLayout */
/** @typedef {import('../contracts').CheckedLayout} CheckedLayout */
/** @typedef {{ x: number, y: number }} Point */
/** Why a ball needs a look. same: another ball has its number; overlap: it lies inside another ball; place: it was read
 *  off the slate and has been moved onto it; unsure: the reader was not sure, or its number was given to another ball. */
/** @typedef {'same' | 'overlap' | 'place' | 'unsure'} Doubt */
/** @typedef {{ id: number, x: number, y: number, doubt: 'place' | 'unsure' | null }} Held */
/** @typedef {{ id: number, x: number, y: number, doubt: Doubt | null }} LayoutBall */
/**
 * What the page draws. size: the table's; selected: an index into `balls`, or null; missing: the numbers not on the table, in order;
 * confirmed: the layout as confirmed, or null again after any change.
 * @typedef {{ size: import('../contracts').TableSize, balls: LayoutBall[], selected: number | null, missing: number[], doubts: number, canUndo: boolean, confirmed: CheckedLayout | null }} LayoutModel
 */

const { R } = DEFAULT_PARAMS;
/** @typedef {{ params: import('../contracts').Params, table: import('../contracts').Table }} Bed */
/** The table a layout of this size is drawn on and held to: the game's own, with regulation pockets. @param {import('../contracts').TableSize} size @returns {Bed} */
export const bedOf = size => { const params = withTableSize(DEFAULT_PARAMS, size); return { params, table: buildTable(params) }; };
/** A made-up reading that stands in for a photo (#photo). It has one of each kind of doubt
 *  a reader leaves: the 5 twice, a 14 it was not sure of and two balls read inside each other.
 *  @type {PhotoLayout} */
export const EXAMPLE_LAYOUT = { size: '9ft', balls: [
  { id: 0, x: 0.62, y: 0.71, sure: 0.99 }, { id: 8, x: 1.93, y: 0.62, sure: 0.98 }, { id: 5, x: 1.21, y: 0.33, sure: 0.95 },
  { id: 5, x: 2.14, y: 1.02, sure: 0.86 }, { id: 2, x: 2.36, y: 0.17, sure: 0.97 }, { id: 14, x: 1.58, y: 0.94, sure: 0.55 },
  { id: 11, x: 1.70, y: 0.40, sure: 0.93 }, { id: 9, x: 1.73, y: 0.41, sure: 0.92 }, { id: 12, x: 0.94, y: 1.24, sure: 0.96 },
] };
/** The size a press on it goes on to. @type {Readonly<Record<import('../contracts').TableSize, import('../contracts').TableSize>>} */
const NEXT_SIZE = { '9ft': '8ft', '8ft': '7ft', '7ft': '9ft' };
/** A reading below this confidence is shown for a look. Chosen, not measured. */
export const SURE = 0.8;
/** A correction this small on opening is not worth asking about: a quarter of a ball's width (src/app/CONTEXT.md). */
export const NEAR = R/2;
/** Balls set apart are left this far from touching, as a rack's are, m. */
const GAP = 1e-4;
const HISTORY = 100;

/** @param {Point} a @param {Point} b */
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** @param {number} v @param {number} lo @param {number} hi */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Whether a ball can rest here: on the bed, or hanging in a pocket's mouth clear of the jaws and short of the slate's edge. @param {Point} at @param {Bed} bed */
export function rests({ x, y }, { params: P, table: t }) {
  if (x >= R && x <= P.L - R && y >= R && y <= P.W - R) return !fallen(x, y, t);
  const inMouth = t.pockets.some(p => Math.abs((x - p.mx)*p.ay - (y - p.my)*p.ax) < p.half && (x - p.mx)*p.ax + (y - p.my)*p.ay > -2*R);
  return inMouth && !fallen(x, y, t) && t.points.every(p => Math.hypot(p.x - x, p.y - y) >= p.r + R)
    && t.segs.every(s => { const u = clamp((x - s.ax)*s.tx + (y - s.ay)*s.ty, 0, s.len); return Math.hypot(s.ax + u*s.tx - x, s.ay + u*s.ty - y) >= R; });
}
/** Past a pocket's slate edge. @param {number} x @param {number} y @param {import('../contracts').Table} t */
const fallen = (x, y, t) => t.pockets.some(p => (x - p.mx)*p.ax + (y - p.my)*p.ay >= p.shelf && Math.abs((x - p.mx)*p.ay - (y - p.my)*p.ax) < p.half + R);

/** The place itself when a ball can rest there, else the nearest place on the bed. @param {Point} at @param {Bed} bed @returns {Point} */
const onSlate = (at, bed) => rests(at, bed) ? { x: at.x, y: at.y } : { x: clamp(at.x, R, bed.params.L - R), y: clamp(at.y, R, bed.params.W - R) };

/**
 * The nearest place to `at` where a ball rests clear of all the others: `at` itself, or beside one of them (tried
 * straight out from it and every 2 degrees round it); null when there is no room beside any.
 * @param {Point} at @param {readonly Point[]} others @param {Bed} bed @returns {Point | null}
 */
function clearOf(at, others, bed) {
  const free = (/** @type {Point} */ p) => rests(p, bed) && others.every(o => dist(o, p) >= 2*R);
  const on = onSlate(at, bed); if (free(on)) return on;
  /** @type {Point | null} */ let best = null;
  for (const o of others) for (let k = 0; k <= 180; k++) {
    const a = k ? k*Math.PI/90 : Math.atan2(on.y - o.y, on.x - o.x);
    const p = onSlate({ x: o.x + (2*R + GAP)*Math.cos(a), y: o.y + (2*R + GAP)*Math.sin(a) }, bed);
    if ((!best || dist(p, on) < dist(best, on)) && free(p)) best = p;
  }
  return best;
}

/** The layout check: one photo's balls, corrected by hand until `confirm` accepts them. @param {PhotoLayout} read @returns {LayoutCheck} */
export function createLayoutCheck(read) {
  if (!read.balls.length || !read.balls.every(b => Number.isInteger(b.id) && b.id >= 0 && b.id <= 15 && Number.isFinite(b.x) && Number.isFinite(b.y) && b.sure >= 0 && b.sure <= 1)) throw new Error('This photo gave no layout that can be read.');

  /** Balls put on a bed, each where it says or as near as it can rest. @param {readonly Held[]} at @param {Bed} on @returns {Held[]} */
  const lay = (at, on) => {
    /** @type {Held[]} */ const out = [];
    for (const b of at) {
      const spot = onSlate(b, on), free = clearOf(b, out, on) ?? spot;
      const near = dist(b, free) <= NEAR ? free : spot;   // too far a push is left overlapping, so it is flagged
      out.push({ id: b.id, x: near.x, y: near.y, doubt: dist(b, spot) > NEAR ? 'place' : b.doubt });
    }
    return out;
  };
  const firstBed = bedOf(read.size), first = lay(read.balls.map(({ id, x, y, sure }) => ({ id, x, y, doubt: sure < SURE ? 'unsure' : null })), firstBed);
  let bed = firstBed, balls = first;
  /** The balls as they lay before the size was changed, and on which bed: trying one size after another starts from these, so nothing drifts. @type {{ balls: Held[], bed: Bed, now: Held[] } | null} */ let sized = null;
  /** @type {number | null} */ let selected = null;
  /** @type {CheckedLayout | null} */ let confirmed = null;
  /** @type {{ balls: Held[], selected: number | null, bed: Bed }[]} */ const history = [];

  // `balls` is replaced, never changed in place, so an undo step is only a reference
  const remember = () => { history.push({ balls, selected, bed }); if (history.length > HISTORY) history.shift(); confirmed = null; };
  /** @param {number} i @param {Partial<Held>} change */
  const put = (i, change) => { confirmed = null; balls = balls.map((b, k) => k === i ? { ...b, ...change } : b); };
  /** @param {number} i @returns {Doubt | null} */
  const doubt = i => {
    const b = balls[i], others = balls.filter((_, k) => k !== i);
    return others.some(o => o.id === b.id) ? 'same' : others.some(o => dist(o, b) < 2*R) ? 'overlap' : b.doubt;
  };
  const missing = () => Array.from({ length: 16 }, (_, id) => id).filter(id => !balls.some(b => b.id === id));
  /** @param {number} i @param {Point} at */
  const room = (i, at) => clearOf(at, balls.filter((_, k) => k !== i), bed);
  const next = () => {
    const from = selected ?? -1, n = balls.length;
    for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (doubt(i)) { selected = i; return true; } }
    return false;
  };

  return {
    get bed() { return bed; },
    model: () => {
      const shown = balls.map(({ id, x, y }, i) => ({ id, x, y, doubt: doubt(i) }));
      return { size: bed.params.size, balls: shown, selected, missing: missing(), doubts: shown.filter(b => b.doubt).length, canUndo: history.length > 0, confirmed };
    },
    select(i) { selected = i != null && balls[i] ? i : null; },
    next,
    begin() { if (selected != null) remember(); },
    move(x, y) { if (selected != null && Number.isFinite(x) && Number.isFinite(y)) { const to = room(selected, { x, y }); if (to) put(selected, { ...to, doubt: null }); } },
    label(id) {
      const i = selected; if (i == null || !Number.isInteger(id) || id < 0 || id > 15) return;
      const old = balls[i].id, other = balls.findIndex((b, k) => k !== i && b.id === id);
      if (id === old) return;
      remember();
      put(i, { id, doubt: null });
      if (other >= 0) put(other, { id: old, doubt: 'unsure' });
    },
    size(to = NEXT_SIZE[bed.params.size]) {
      if (to === bed.params.size) return;
      const from = sized?.now === balls ? sized : { balls, bed }, on = to === from.bed.params.size ? from.bed : bedOf(to), k = on.params.L/from.bed.params.L;
      remember(); bed = on; balls = on === from.bed ? from.balls : lay(from.balls.map(b => ({ ...b, x: b.x*k, y: b.y*k })), on); sized = { ...from, now: balls };
    },
    approve() {
      const i = selected; if (i == null || !doubt(i) || doubt(i) === 'same') return;   // a number used twice needs a new number
      const to = room(i, balls[i]); if (to) { remember(); put(i, { ...to, doubt: null }); }
    },
    add() {
      const [id] = missing(), at = clearOf({ x: bed.params.L/2, y: bed.params.W/2 }, balls, bed);
      if (id === undefined || !at) return;
      remember(); balls = [...balls, { id, ...at, doubt: null }]; selected = balls.length - 1;
    },
    remove() {
      const i = selected; if (i == null) return;
      remember(); balls = balls.filter((_, k) => k !== i); selected = null;
    },
    undo() { const was = history.pop(); if (was) { ({ balls, selected, bed } = was); confirmed = null; } },
    reset() { if (balls !== first) { remember(); balls = first; bed = firstBed; selected = null; } },
    confirm() {
      if (!balls.some(b => b.id !== 0) || balls.some((_, i) => doubt(i))) { next(); return null; }
      confirmed = { checked: true, size: bed.params.size, balls: balls.map(({ id, x, y }) => ({ id, x, y })) };
      selected = null;
      return structuredClone(confirmed);
    },
  };
}

/**
 * @typedef {object} LayoutCheck
 * @property {Bed} bed  the table to draw it on, another object once the size is changed
 * @property {() => LayoutModel} model
 * @property {(i: number | null) => void} select
 * @property {() => boolean} next  select the next ball that needs a look; false when none does
 * @property {() => void} begin    an undo step before a drag or a nudge of the selected ball
 * @property {(x: number, y: number) => void} move  the selected ball, kept on the slate and clear of the others
 * @property {(id: number) => void} label  the selected ball's number; a ball that already has it takes the old one
 * @property {(to?: import('../contracts').TableSize) => void} size  the table is this long, or the next size: every ball keeps its place in the photo, so it moves with the bed
 * @property {() => void} approve  the selected ball is right as shown; one that overlaps is set beside its neighbour
 * @property {() => void} add      put the lowest missing number near the middle and select it
 * @property {() => void} remove   take the selected ball off
 * @property {() => void} undo
 * @property {() => void} reset    back to what the photo gave
 * @property {() => CheckedLayout | null} confirm  null while a ball needs a look (and selects it) or no object ball is on
 */
