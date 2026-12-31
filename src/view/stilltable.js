// A still table: balls at rest on a table of the game's own look, inside a dialog. Fitted to its stage, turned on its side
// when that is bigger, and drawn when something changes, never per frame. The photo layout check draws on it.

import { B, Mapping, SETS, keyLight, lamps } from './scene.js';
import { buildStatic } from './table.js';
import { makeBallView, renderBall } from './balls.js';

/** @typedef {{ params: import('../contracts').Params, table: import('../contracts').Table }} Bed */
/** @typedef {{ set: keyof typeof SETS, rail: string, metal: string }} Finish */

/** Numbers read upright on the table as it lies on screen: flat, or a quarter turn anticlockwise. */
const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1], TURNED = [0, 1, 0, -1, 0, 0, 0, 0, 1];

/** A ball's turn on a table lying on its side, where its number starts out `TURNED`. @param {readonly number[]} Q */
const turnFirst = Q => [0, 3, 6].flatMap(r => [-Q[r + 1], Q[r], Q[r + 2]]);

/** @param {HTMLElement} root the table @param {HTMLElement} stage the room it has @param {() => Finish} finish the game's own ball set, rails and castings */
export function createStillTable(root, stage, finish) {
  /** @type {Mapping | null} */ let M = null;
  /** @type {Bed | null} */ let on = null;
  let rot = false, drawn = '';
  /** @type {boolean | undefined} */ let way;
  /** @type {ReturnType<typeof makeBallView>[]} */ let views = [];
  /** @type {HTMLElement} */ let casts;

  /** @param {Bed} bed @param {Finish} f */
  function build({ params: P, table }, f) {
    const long = P.L + 2*B, wide = P.W + 2*B;
    const w = stage.clientWidth, h = stage.clientHeight, flat = Math.min(w/long, h/wide), turned = Math.min(w/wide, h/long);
    rot = way ?? turned > flat; const k = rot ? turned : flat;
    M = new Mapping(P, k);
    root.replaceChildren(); views = [];
    root.style.cssText = `width:${long*k}px;height:${wide*k}px;--r:${M.r}px;--b:${B*k}px`;
    root.style.left = (w - (rot ? wide : long)*k)/2 + 'px'; root.style.top = (h - (rot ? long : wide)*k)/2 + 'px';
    root.style.transform = rot ? `translateY(${long*k}px) rotate(-90deg)` : '';
    root.dataset.rail = f.rail; root.dataset.metal = f.metal; root.toggleAttribute('data-plain', true);   // no light pass here
    ({ casts } = buildStatic(root, M, table, lamps(P), keyLight(P, rot)));
  }

  return {
    /** Set the table the next `fit` draws. @param {Bed} bed @param {boolean} [turned] on its side or not; without it, whichever is bigger */
    use(bed, turned) { on = bed; way = turned; drawn = ''; },
    /** Draw the empty table again when its room or finish changed. Null while it has no room; `fresh`: everything on it is gone. @returns {{ map: Mapping, fresh: boolean } | null} */
    fit() {
      if (!on || !stage.clientWidth) return null;
      const f = finish(), key = [stage.clientWidth, stage.clientHeight, f.set, f.rail, f.metal].join(), fresh = key !== drawn;
      if (fresh) { drawn = key; build(on, f); }
      return { map: /** @type {Mapping} */ (M), fresh };
    },
    /** Put these balls on it, after `fit`. @template {{ id: number, x: number, y: number }} T @param {readonly T[]} balls @param {(v: ReturnType<typeof makeBallView>, b: T) => void} [draw] in place of at rest */
    balls(balls, draw) {
      const map = /** @type {Mapping} */ (M), { params: P, table } = /** @type {Bed} */ (on), SET = SETS[finish().set];
      const Q = /** @type {import('../contracts').Mat3} */ (rot ? TURNED : FLAT);
      balls.forEach((b, i) => {
        if (views[i]?.id !== b.id) {
          const v = makeBallView(b.id, map, SET, casts);
          if (views[i]) { views[i].ball.replaceWith(v.ball); views[i].cast?.remove(); } else root.append(v.ball);
          views[i] = v;
        }
        if (draw) draw(views[i], b);
        else renderBall(views[i], { id: b.id, x: b.x, y: b.y, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, Q, on: true, pocket: null }, map, table, lamps(P), 0, false, keyLight(P, rot));
      });
      for (const v of views.splice(balls.length)) { v.ball.remove(); v.cast?.remove(); }
    },
    /** Put balls in play on it, after `fit`, as they lie, turn and drop. @param {readonly import('../contracts').BallState[]} balls @param {number} simDt seconds of play since the last draw */
    play(balls, simDt) {
      const map = /** @type {Mapping} */ (M), { params: P, table } = /** @type {Bed} */ (on);
      this.balls(balls, (v, b) => renderBall(v, { ...b, Q: /** @type {import('../contracts').Mat3} */ (rot ? turnFirst(b.Q) : b.Q) }, map, table, lamps(P), simDt, false, keyLight(P, rot)));
    },
    /** Client coordinates to world metres. @param {number} cx @param {number} cy @returns {[number, number]} */
    toWorld(cx, cy) {
      const r = root.getBoundingClientRect(), map = /** @type {Mapping} */ (M);
      return rot ? map.toWorld(root.offsetWidth - (cy - r.top), cx - r.left) : map.toWorld(cx - r.left, cy - r.top);
    },
    /** A pocket's name on the flat table. @param {number} i */
    pocket: i => on?.table.pockets[i].name ?? '',
    /** Pixels per metre. */
    scale: () => M?.k ?? 1,
    rotated: () => rot,
  };
}
