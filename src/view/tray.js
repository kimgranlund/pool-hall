// Potted-ball trays under the table, one per player: a sloped gully on each side. A ball the player pots
// rolls in from the middle and comes to rest against the one before it, so the first ball potted sits at
// the far end. Each ball keeps the orientation it dropped with and turns as it rolls (no slip: angle =
// distance / R). Only the Model's `trays` decides what is in a tray: a ball spotted again or undone leaves it.

import { makeBallView, poseBall } from './balls.js';
import { el } from './scene.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('./scene.js').Mapping} Mapping */
/** @typedef {import('./scene.js').BallSet} BallSet */
/** @typedef {import('./balls.js').BallView} BallView */

/** Gully slope; a ball rolling without slip on it speeds up at 5/7 g sin(slope). */
const SLOPE = 5*Math.PI/180;
const ACCEL = 5/7*9.81*Math.sin(SLOPE);
/** Speed a ball enters with off the pocket's return run (m/s), the restitution of a ball meeting the one ahead, and rest. */
const V_IN = 0.5, E_STACK = 0.2, V_REST = 0.03;
/** Seconds after the drop before the ball shows in the tray: the table's sink animation plays first. */
const DELAY = 0.25;
/**
 * Where the trays go, in pixels relative to the trays layer: horizontal under the table (the far ends are the
 * outer ends) or vertical beside a turned table (the far end is the bottom). `at` is each tray's top left.
 * @typedef {{ vertical: boolean, len: number, r: number, at: [{ x: number, y: number }, { x: number, y: number }] }} TrayLayout
 */

/**
 * @typedef {object} TrayBall
 * @property {BallView} v
 * @property {number} s      centre's distance from the tray's far end (m, tray scale)
 * @property {number} vel    speed toward the far end (m/s); negative after a bounce
 * @property {number} wait   seconds before it enters
 * @property {number[]} Q    orientation, row-major body to world
 */

/** A rotation about world +y by `a` applied to Q (rolling along world x). @param {number[]} Q @param {number} a */
function rollY(Q, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c*Q[0] + s*Q[6], c*Q[1] + s*Q[7], c*Q[2] + s*Q[8], Q[3], Q[4], Q[5], -s*Q[0] + c*Q[6], -s*Q[1] + c*Q[7], -s*Q[2] + c*Q[8]];
}
/** A rotation about world +x by `a` applied to Q (rolling along world y). @param {number[]} Q @param {number} a */
function rollX(Q, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [Q[0], Q[1], Q[2], c*Q[3] - s*Q[6], c*Q[4] - s*Q[7], c*Q[5] - s*Q[8], s*Q[3] + c*Q[6], s*Q[4] + c*Q[7], s*Q[5] + c*Q[8]];
}

/** @param {HTMLElement} root the trays layer, laid over the table's box */
export function createTrays(root) {
  const seats = [0, 1].map(seat => {
    const tray = el('tray', root); tray.dataset.seat = String(seat);
    const who = el('who', tray, 'span'), gully = el('gully', tray);
    gully.setAttribute('aria-hidden', 'true');
    return { tray, who, gully, /** @type {Map<number, TrayBall>} */ balls: new Map(), label: '' };
  });
  /** @type {{ key: string, R: number, k: number, len: number, vertical: boolean, set: BallSet | null }} */
  let geo = { key: '', R: 0, k: 0, len: 0, vertical: false, set: null };
  let last = 0, fresh = true;
  const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;   // one query object, read each frame
  const reduced = () => !!motionQuery?.matches;
  const hidden = /** @type {HTMLElement} */ (document.createElement('div'));   // shadow groups the tray balls never show

  /** @param {TrayBall} t @param {number} seat */
  const place = (t, seat) => {
    const r = geo.R*geo.k, p = t.s*geo.k - r, L = geo.len*geo.k;   // p: the ball's edge nearest the far end, from the far end
    t.v.ball.style.transform = geo.vertical ? `translate3d(0,${L - p - 2*r}px,0)` : `translate3d(${seat === 0 ? p : L - p - 2*r}px,0,0)`;
    poseBall(t.v, t.Q, r);
  };

  return {
    /** @param {Model} m @param {BallSet} SET @param {TrayLayout} lay */
    render(m, SET, lay) {
      const R = m.params.R, rPx = lay.r;
      const key = [rPx, lay.len, lay.vertical, lay.at[0].x, lay.at[0].y, lay.at[1].x, lay.at[1].y, SET === geo.set].join();
      if (key !== geo.key) {   // size, place or ball set changed: rebuild every tray ball at rest in its slot
        geo = { key, R, k: rPx/R, len: (lay.len - 4)/(rPx/R), vertical: lay.vertical, set: SET };   // inside the gully's 2 px wall
        root.style.setProperty('--r', rPx + 'px'); root.toggleAttribute('data-vertical', lay.vertical);
        seats.forEach((st, seat) => {
          st.tray.style.left = lay.at[seat].x + 'px'; st.tray.style.top = lay.at[seat].y + 'px';
          st.gully.style.width = lay.vertical ? '' : lay.len + 'px'; st.gully.style.height = lay.vertical ? lay.len + 'px' : '';
          st.gully.innerHTML = ''; st.balls.clear();
        });
        fresh = true;   // balls already in a tray show at rest, not rolling in again
      }
      const now = performance.now()/1000, dt = last ? Math.min(0.05, now - last) : 0; last = now;
      const snap = reduced() || fresh; fresh = false;
      seats.forEach((st, seat) => {
        const ids = m.trays[seat];
        for (const [id, t] of st.balls) if (!ids.includes(id)) { t.v.ball.remove(); st.balls.delete(id); }
        ids.forEach((id, i) => {
          if (st.balls.has(id)) return;
          const b = m.balls.find(x => x.id === id), mapping = /** @type {Mapping} */ (/** @type {unknown} */ ({ r: rPx }));   // makeBallView reads only the radius
          const v = makeBallView(id, mapping, SET, hidden, [hidden, hidden, hidden]);
          v.shd.style.setProperty('--lx', '40%'); v.shd.style.setProperty('--ly', '32%'); v.shd.style.setProperty('--dim', '0.08');
          v.spc.style.background = `radial-gradient(circle ${(rPx*0.22).toFixed(1)}px at 38% 30%, rgba(255,255,250,.85), transparent)`;
          delete v.ball.dataset.id; v.ball.dataset.tray = String(id);   // `.ball[data-id]` stays the table's ball
          st.gully.appendChild(v.ball);
          /** @type {TrayBall} */ const t = { v, s: snap ? R + i*2*R : geo.len - R, vel: snap ? 0 : V_IN, wait: snap ? 0 : DELAY, Q: b ? [...b.Q] : [1, 0, 0, 0, 1, 0, 0, 0, 1] };
          st.balls.set(id, t); v.ball.style.visibility = t.wait > 0 ? 'hidden' : '';
          place(t, seat);
        });
        // roll: each ball runs down to its slot, or to the ball ahead of it, whichever is further out
        let ahead = -Infinity;
        ids.forEach((id, i) => {
          const t = /** @type {TrayBall} */ (st.balls.get(id));
          const stop = Math.max(R + i*2*R, ahead + 2*R);
          if (t.wait > 0) { t.wait -= dt; if (t.wait <= 0) t.v.ball.style.visibility = ''; return; }   // not in the gully yet
          if (snap) { t.s = stop; t.vel = 0; place(t, seat); ahead = t.s; return; }
          if (t.s > stop + 1e-6 || t.vel !== 0) {
            t.vel += ACCEL*dt;
            let ds = t.vel*dt;
            if (t.s - ds <= stop) { ds = t.s - stop; t.vel = t.vel > V_REST/E_STACK ? -E_STACK*t.vel : 0; }
            t.s -= ds;
            // toward the far end: down the screen (world -y) beside a turned table, else world -x on the left and +x on the right
            t.Q = geo.vertical ? rollX(t.Q, ds/R) : rollY(t.Q, (seat === 0 ? -ds : ds)/R);
            place(t, seat);
          }
          ahead = t.s;
        });
        const name = m.match.players[seat].name, label = `${name} potted: ${ids.length ? ids.join(', ') : 'none'}`;
        if (label !== st.label) { st.label = label; st.tray.setAttribute('aria-label', label); st.who.textContent = name; }
        st.tray.classList.toggle('turn', m.match.turn === seat && m.match.winner == null);
        const solo = seat === 1 && m.match.drill != null;   // a drill has one player, so one tray
        if (st.tray.hidden !== solo) st.tray.hidden = solo;
      });
    },
  };
}
