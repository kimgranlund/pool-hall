// The photo layout check: the balls read from a photo, drawn on a table of the game's own look inside a dialog, with
// marks on the ball picked and on those that need a look. Drawn when something changes, never per frame.

import { SETS, colorOf, el, endsOf } from './scene.js';
import { createShot } from './photoshot.js';
import { createStillTable } from './stilltable.js';

/** @typedef {import('../app/photolayout.js').LayoutModel} LayoutModel */
/** @typedef {import('../app/photolayout.js').Doubt} Doubt */

/** @type {Readonly<Record<Doubt, string>>} */
const DOUBT_TEXT = {
  same: 'Another ball has this number. Pick the right one.',
  overlap: 'It overlaps another ball. Drag it clear, or choose It’s right to part them.',
  place: 'The photo put it off the table. Drag it into place.',
  unsure: 'The photo was not clear here. Check its number and place.',
};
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

/** @param {() => import('./stilltable.js').Finish} finish the game's own ball set, rails and castings */
export function createLayoutView(finish) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const root = $('#layouttable'), numbers = $('#layoutnumbers'), still = createStillTable(root, $('#layoutstage'), finish), shot = createShot($('#layoutphoto'));
  /** One per place in the list, kept while the dialog is open so keyboard focus stays on the ball. @type {HTMLElement[]} */ const marks = [];

  return {
    /** The table to draw, and the photo it was read from. Both lie the same way round, so that they can be compared.
     *  @param {import('./stilltable.js').Bed} bed @param {import('./photoshot.js').Shot | null} photo */
    use(bed, photo) {
      const { L, W } = bed.params, a = photo?.place({ x: 0, y: W/2 }), b = photo?.place({ x: L, y: W/2 }), up = a && b ? a.y - b.y > b.x - a.x : undefined;
      still.use(bed, up); shot.use(photo); $('.layoutpage').dataset.photo = up == null ? '' : up ? 'beside' : 'over';
    },
    enlarge: shot.enlarge, forget: () => shot.use(null), toWorld: still.toWorld, scale: still.scale, rotated: still.rotated,
    /** @param {LayoutModel} m */
    render(m) {
      const at = still.fit(); if (!at) return;
      const { map } = at, SET = SETS[finish().set];
      if (at.fresh) root.append(...marks);
      still.balls(m.balls); shot.render(m);
      m.balls.forEach((b, i) => {
        const e = marks[i] ??= el('layoutmark', root, 'button');
        e.setAttribute('type', 'button'); e.dataset.i = String(i); e.dataset.doubt = b.doubt ?? '';
        e.setAttribute('aria-pressed', String(i === m.selected));
        e.setAttribute('aria-label', nameOf(b.id) + (b.doubt ? ', needs a look' : ''));
        e.style.transform = `translate(${map.X(b.x)}px,${map.Y(b.y)}px)`;
      });
      for (const e of marks.splice(m.balls.length)) e.remove();

      const b = m.selected == null ? null : m.balls[m.selected], text = layoutText(m);
      if ($('#layoutsay').textContent !== text) $('#layoutsay').textContent = text;
      if (!numbers.childElementCount) for (let id = 0; id < 16; id++) {
        const n = el('ui-button', numbers, 'button'); n.dataset.variant = 'secondary'; n.dataset.id = String(id); n.setAttribute('type', 'button');
        n.setAttribute('aria-label', nameOf(id)); el('disc', n, 'i'); n.append(id ? String(id) : 'Cue');
      }
      for (const n of /** @type {NodeListOf<HTMLButtonElement>} */ (numbers.querySelectorAll('button'))) {
        const id = Number(n.dataset.id), c = id ? colorOf(SET, id) : SET.ivory;
        /** @type {HTMLElement} */ (n.firstElementChild).style.background = id > 8 ? `linear-gradient(${endsOf(SET)} 22%,${c} 22% 78%,${endsOf(SET)} 78%)` : c;
        n.disabled = !b; n.setAttribute('aria-pressed', String(b?.id === id));
      }
      $('.layoutpanel').toggleAttribute('data-picked', !!b);
      const off = m.missing.map(id => id || 'cue ball').join(', ');
      $('#layoutsize').textContent = `${m.size.replace('ft', ' ft')} table`;
      $('#layoutmissing').textContent = off ? `Not on the table: ${off}.` : 'All 16 balls are on the table.';
      const set = (/** @type {string} */ id, /** @type {boolean} */ ok) => { /** @type {HTMLButtonElement} */ ($(id)).disabled = !ok; };
      set('#layoutok', !!b?.doubt && b.doubt !== 'same'); set('#layoutremove', !!b); set('#layoutadd', m.missing.length > 0); set('#layoutundo', m.canUndo); set('#layoutreset', m.canUndo);
      for (const n of /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll('#layoutnudge [data-arrow]'))) n.disabled = !b;
      $('#layoutconfirm').textContent = m.doubts ? `Check next (${m.doubts})` : m.confirmed ? 'See the plays' : 'Confirm layout';
      set('#layoutconfirm', m.balls.some(o => o.id));
    },
  };
}
/** @typedef {ReturnType<typeof createLayoutView>} LayoutView */
