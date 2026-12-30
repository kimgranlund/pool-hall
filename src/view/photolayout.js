// The photo layout check: the balls read from a photo, drawn on a table of the game's own look inside a dialog, with
// marks on the ball picked and on those that need a look. Drawn when something changes, never per frame.

import { B, Mapping, SETS, colorOf, el, keyLight, lamps } from './scene.js';
import { buildStatic } from './table.js';
import { makeBallView, renderBall } from './balls.js';

/** @typedef {import('../app/photolayout.js').LayoutModel} LayoutModel */
/** @typedef {import('../app/photolayout.js').Doubt} Doubt */
/** @typedef {{ params: import('../contracts').Params, table: import('../contracts').Table }} LayoutTable */
/** @typedef {{ set: keyof typeof SETS, rail: string, metal: string }} Finish */

/** @type {Readonly<Record<Doubt, string>>} */
const DOUBT_TEXT = {
  same: 'Another ball has this number. Pick the right one.',
  overlap: 'It overlaps another ball. Drag it clear, or choose It’s right to part them.',
  place: 'The photo put it off the table. Drag it into place.',
  unsure: 'The photo was not clear here. Check its number and place.',
};
/** Numbers read upright on the table as it lies on screen: flat, or a quarter turn anticlockwise. */
const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1], TURNED = [0, 1, 0, -1, 0, 0, 0, 0, 1];
const nameOf = (/** @type {number} */ id) => id ? `Ball ${id}` : 'Cue ball';
const count = (/** @type {number} */ n) => `${n} ball${n === 1 ? '' : 's'}`;

/** What to say about the layout as it stands. @param {LayoutModel} m */
export function layoutText(m) {
  const b = m.selected == null ? null : m.balls[m.selected];
  if (b) return `${nameOf(b.id)}. ${b.doubt ? DOUBT_TEXT[b.doubt] : 'Drag to move it, or pick another number.'}`;
  if (m.confirmed) return `Layout confirmed: ${count(m.balls.length)}.`;
  if (!m.balls.some(o => o.id)) return 'Add at least one ball to shoot at.';
  if (m.doubts) return `${count(m.doubts)} need${m.doubts === 1 ? 's' : ''} a look.`;
  return m.missing.includes(0) ? 'No cue ball on the table. Add it, or confirm to play with ball in hand.' : 'Compare the table with the photo, then confirm.';
}

/** @param {() => Finish} finish the game's own ball set, rails and castings */
export function createLayoutView(finish) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const root = $('#layouttable'), stage = $('#layoutstage'), numbers = $('#layoutnumbers');
  /** @type {Mapping | null} */ let M = null;
  /** @type {LayoutTable | null} */ let on = null;
  let rot = false, drawn = '';
  /** @type {ReturnType<typeof makeBallView>[]} */ let views = [];
  /** @type {HTMLElement} */ let casts;
  /** One per place in the list, kept while the dialog is open so keyboard focus stays on the ball. @type {HTMLElement[]} */ const marks = [];

  /** @param {Finish} f */
  function build(f) {
    const { params: P, table } = /** @type {LayoutTable} */ (on), long = P.L + 2*B, wide = P.W + 2*B;
    const w = stage.clientWidth, h = stage.clientHeight, flat = Math.min(w/long, h/wide), turned = Math.min(w/wide, h/long);
    rot = turned > flat; const k = Math.max(flat, turned);
    M = new Mapping(P, k);
    root.replaceChildren(); views = [];
    root.style.cssText = `width:${long*k}px;height:${wide*k}px;--r:${M.r}px;--b:${B*k}px`;
    root.style.left = (w - (rot ? wide : long)*k)/2 + 'px'; root.style.top = (h - (rot ? long : wide)*k)/2 + 'px';
    root.style.transform = rot ? `translateY(${long*k}px) rotate(-90deg)` : '';
    root.dataset.rail = f.rail; root.dataset.metal = f.metal; root.toggleAttribute('data-plain', true);   // no light pass here
    ({ casts } = buildStatic(root, M, table, lamps(P), keyLight(P, rot)));
    root.append(...marks);
  }

  return {
    /** Set the table the next render draws on. @param {LayoutTable} t */
    use(t) { on = t; drawn = ''; },
    /** @param {LayoutModel} m */
    render(m) {
      if (!on || !stage.clientWidth) return;
      const f = finish(), key = [stage.clientWidth, stage.clientHeight, f.set, f.rail, f.metal].join();
      if (key !== drawn) { drawn = key; build(f); }
      const map = /** @type {Mapping} */ (M), { params: P, table } = on, SET = SETS[f.set];
      m.balls.forEach((b, i) => {
        if (views[i]?.id !== b.id) {
          const v = makeBallView(b.id, map, SET, casts);
          if (views[i]) { views[i].ball.replaceWith(v.ball); views[i].cast?.remove(); } else root.append(v.ball);
          views[i] = v;
        }
        const Q = /** @type {import('../contracts').Mat3} */ (rot ? TURNED : FLAT);
        renderBall(views[i], { id: b.id, x: b.x, y: b.y, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, Q, on: true, pocket: null }, map, table, lamps(P), 0, false, keyLight(P, rot));
        const e = marks[i] ??= el('layoutmark', root, 'button');
        e.setAttribute('type', 'button'); e.dataset.i = String(i); e.dataset.doubt = b.doubt ?? '';
        e.setAttribute('aria-pressed', String(i === m.selected));
        e.setAttribute('aria-label', nameOf(b.id) + (b.doubt ? ', needs a look' : ''));
        e.style.transform = `translate(${map.X(b.x)}px,${map.Y(b.y)}px)`;
      });
      for (const v of views.splice(m.balls.length)) { v.ball.remove(); v.cast?.remove(); }
      for (const e of marks.splice(m.balls.length)) e.remove();

      const b = m.selected == null ? null : m.balls[m.selected], text = layoutText(m);
      if ($('#layoutsay').textContent !== text) $('#layoutsay').textContent = text;
      if (!numbers.childElementCount) for (let id = 0; id < 16; id++) {
        const n = el('ui-button', numbers, 'button'); n.dataset.variant = 'secondary'; n.dataset.id = String(id); n.setAttribute('type', 'button');
        n.setAttribute('aria-label', nameOf(id)); el('disc', n, 'i'); n.append(id ? String(id) : 'Cue');
      }
      for (const n of /** @type {NodeListOf<HTMLButtonElement>} */ (numbers.querySelectorAll('button'))) {
        const id = Number(n.dataset.id), c = id ? colorOf(SET, id) : SET.ivory;
        /** @type {HTMLElement} */ (n.firstElementChild).style.background = id > 8 ? `linear-gradient(${SET.ivory} 22%,${c} 22% 78%,${SET.ivory} 78%)` : c;
        n.disabled = !b; n.setAttribute('aria-pressed', String(b?.id === id));
      }
      $('.layoutpanel').toggleAttribute('data-picked', !!b);
      const off = m.missing.map(id => id || 'cue ball').join(', ');
      $('#layoutmissing').textContent = off ? `Not on the table: ${off}.` : 'All 16 balls are on the table.';
      const set = (/** @type {string} */ id, /** @type {boolean} */ ok) => { /** @type {HTMLButtonElement} */ ($(id)).disabled = !ok; };
      set('#layoutok', !!b?.doubt && b.doubt !== 'same'); set('#layoutremove', !!b); set('#layoutadd', m.missing.length > 0); set('#layoutundo', m.canUndo); set('#layoutreset', m.canUndo);
      for (const n of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('#layoutnudge [data-arrow]'))) n.disabled = !b;
      $('#layoutconfirm').textContent = m.doubts ? `Check next (${m.doubts})` : m.confirmed ? 'Confirmed' : 'Confirm layout';
      set('#layoutconfirm', !m.confirmed && m.balls.some(o => o.id));
    },
    /** Client coordinates to world metres. @param {number} cx @param {number} cy @returns {[number, number]} */
    toWorld(cx, cy) {
      const r = root.getBoundingClientRect(), map = /** @type {Mapping} */ (M);
      return rot ? map.toWorld(root.offsetWidth - (cy - r.top), cx - r.left) : map.toWorld(cx - r.left, cy - r.top);
    },
    /** Pixels per metre, for a finger's reach. */
    scale: () => M?.k ?? 1,
    rotated: () => rot,
  };
}
/** @typedef {ReturnType<typeof createLayoutView>} LayoutView */
