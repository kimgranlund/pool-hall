// Overlays drawn over the cloth: cue and its lamp shadows, aim guide and ghost ball, call ring,
// pocket call marks, head string, cue-ball trace and the pod: the mini controls beside the cue
// ball while a modifier key is held.

import { el, line } from './scene.js';
import { powerText } from './hud.js';

/** @typedef {import('./scene.js').Mapping} Mapping */
/** @typedef {import('./scene.js').Lamp} Lamp */
/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').ToolState} ToolState */

const TRACE_DOTS = 700;
/** Length of the object ball's guide line, m. */
const OBJ_LINE = 0.5;
/** Throw below this, radians (0.1°), draws only one object-ball line. */
const THROW_SHOWN = 0.1*Math.PI/180;
/** Aim preview: a path is drawn as straight dashed segments after dropping samples within this many px of the line. */
const PREVIEW_TOL_PX = 1.2;
/** Most segments drawn per path; the pool is built once. */
const PREVIEW_SEGS = 120;
/** Most segments per path of the pro's shot; a shot to rest needs a few dozen. */
const PRO_SEGS = 60;
/** Most pots drawn after the pro's shot: the 2nd, 3rd and 4th. */
const PRO_NEXT = 3;
/** Cue length, m (58 in). */
const CUE_LEN = 1.47;

/** Ramer–Douglas–Peucker in screen px: the corners of a path, so a straight run is one segment.
 *  @param {[number, number][]} p @param {number} tol @returns {[number, number][]} */
export function simplifyPath(p, tol) {
  if (p.length < 3) return p.slice();
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const stack = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = /** @type {[number, number]} */ (stack.pop()), [ax, ay] = p[a], [bx, by] = p[b], L = Math.hypot(bx - ax, by - ay);
    let far = -1, dmax = tol;
    for (let i = a + 1; i < b; i++) {
      const d = L > 0 ? Math.abs((bx - ax)*(ay - p[i][1]) - (ax - p[i][0])*(by - ay))/L : Math.hypot(p[i][0] - ax, p[i][1] - ay);
      if (d > dmax) { dmax = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** @param {{ cue: HTMLElement[], obj: HTMLElement[] }} pools @param {Mapping} M @param {import('../contracts').PreviewPaths | null} pv */
function drawPaths(pools, M, pv) {
  for (const [key, pts] of /** @type {const} */ ([['cue', pv?.cue], ['obj', pv?.obj]])) {
    const pool = pools[key];
    const s = pts ? simplifyPath(pts.map(([x, y]) => /** @type {[number, number]} */ ([M.X(x), M.Y(y)])), PREVIEW_TOL_PX) : [];
    const n = Math.min(pool.length, Math.max(0, s.length - 1));
    for (let i = 0; i < pool.length; i++) {
      const e = pool[i];
      if (i >= n) { if (e.style.display !== 'none') e.style.display = 'none'; continue; }
      const [sx, sy] = s[i], [ex, ey] = s[i + 1];
      e.style.display = ''; e.style.width = Math.hypot(ex - sx, ey - sy) + 'px';
      e.style.transform = `translate3d(${sx}px,${sy}px,0) rotate(${Math.atan2(ey - sy, ex - sx)}rad)`;
    }
  }
}

/** Elements for the pots planned after the pro's shot: every line first, so the marks lie over them. A mark's outer
 * element is placed, its inner one turned upright. @param {(cls: string, n: number) => HTMLElement[]} hidden */
function nextMarks(hidden) {
  const lines = Array.from({ length: PRO_NEXT }, () => ({ cue: hidden('proline next', 1), obj: hidden('proline obj next', 2) })), nums = hidden('pronum', PRO_NEXT);
  nums.forEach((e, i) => { e.appendChild(document.createElement('b')).textContent = ['2nd', '3rd', '4th'][i]; });
  return lines.map((l, i) => ({ ...l, num: nums[i] }));
}

/**
 * The pro's shot (Ask a pro): both paths, a ring where the pro aims and, with ball in hand, one where the cue ball goes;
 * then, fainter, the pots planned after it, each marked 2nd, 3rd or 4th where the cue ball is to lie for it.
 * Drawn once per answer. @param {Overlay} o @param {Mapping} M @param {import('../app/ai/advisor.js').Advice | null} a
 */
function drawAdvice(o, M, a) {
  if (o.pro.shown === a) return;
  o.pro.shown = a;
  drawPaths(o.pro, M, a?.paths ?? null);
  for (const [e, x, y] of /** @type {[HTMLElement, number | undefined, number | undefined][]} */ ([[o.pro.aim, a?.ghost.x, a?.ghost.y], [o.pro.place, a?.place?.[0], a?.place?.[1]]])) {
    e.style.display = x == null ? 'none' : '';
    if (x != null && y != null) e.style.transform = `translate3d(${M.X(x) - M.r}px,${M.Y(y) - M.r}px,0)`;
  }
  o.pro.next.forEach((e, i) => {
    const n = a?.next?.[i];
    e.num.style.display = n ? '' : 'none';
    if (n) e.num.style.transform = `translate3d(${M.X(n.from[0])}px,${M.Y(n.from[1])}px,0) translate(-50%,-50%)`;
    drawPaths(e, M, n ? { cue: [n.from, n.ghost], obj: n.way, objId: n.ball, V: 0 } : null);
  });
}

/**
 * @param {HTMLElement} root @param {Mapping} M @param {Model} m @param {HTMLElement[]} lampGroups
 * @param {{ xmin: number, xmax: number, ymin: number, ymax: number, show: number } | null} [onScreen] full bleed: the world x and y
 *   ranges on screen, and the px of each pocket's mark kept inside them
 * @param {(text: string) => string} [pocketText]
 */
export function buildOverlay(root, M, m, lampGroups, onScreen = null, pocketText = text => text) {
  const ov = el('overlay', root);
  const headLine = el('headline', ov);
  headLine.style.cssText = `left:${M.X(m.params.L/4)}px;top:${M.Y(m.params.W)}px;height:${m.params.W*M.k}px`;
  const drillRing = el('drillring', ov); drillRing.style.display = 'none';
  const guideLine = el('guide', ov), objLine0 = el('guide obj nothrow', ov), objLine = el('guide obj', ov), ghost = el('ghost', ov), callRing = el('callring', ov);
  const pmarks = m.table.pockets.map(p => {
    const e = el('pmark ui-marker', root), d = 2*p.r*M.k*1.05; e.title = pocketText(p.name); e.dataset.pocket = String(p.i);
    // a pocket cut by the screen edge keeps `show` px of its mark on screen to press, moved in only as far as that needs
    const inset = onScreen ? (onScreen.show - d/2)/M.k : 0;
    /** @param {number} v @param {number} lo @param {number} hi */ const keep = (v, lo, hi) => Math.min(hi - inset, Math.max(lo + inset, v));
    const x = onScreen ? keep(p.x, onScreen.xmin, onScreen.xmax) : p.x, y = onScreen ? keep(p.y, onScreen.ymin, onScreen.ymax) : p.y;
    e.style.cssText = `left:${M.X(x) - d/2}px;top:${M.Y(y) - d/2}px;width:${d}px;height:${d}px`;
    return e;
  });
  // aim preview paths sit under the guide: insert before it
  /** @param {string} col */
  const segs = col => Array.from({ length: PREVIEW_SEGS }, () => { const e = el('guide ppath', ov); ov.insertBefore(e, guideLine);
    e.style.cssText = `display:none;opacity:.55;background:repeating-linear-gradient(90deg,${col} 0 3px,transparent 3px 7px)`; return e; });
  const preview = { cue: segs('rgba(255,255,255,.8)'), obj: segs('rgba(255,236,170,.85)') };
  // the pro's shot goes over the player's own lines, so the two can be lined up
  /** @param {string} cls @param {number} n */
  const hidden = (cls, n) => Array.from({ length: n }, () => { const e = el(cls, ov); e.style.display = 'none'; return e; });
  const pro = { cue: hidden('proline', PRO_SEGS), obj: hidden('proline obj', PRO_SEGS), aim: hidden('proring', 1)[0], place: hidden('proring place', 1)[0],
    next: nextMarks(hidden),
    shown: /** @type {import('../app/ai/advisor.js').Advice | null} */ (null) };
  const traceDots = Array.from({ length: TRACE_DOTS }, () => { const d = el('trace', ov); d.style.display = 'none'; return d; });
  return { root, ov, preview, pro, drillRing, drillKey: '', headLine, guideLine, objLine, objLine0, ghost, callRing, pmarks, traceDots, traceIdx: 0, cueShadows: /** @type {HTMLElement[]} */ ([]), cueEl: /** @type {HTMLElement | null} */ (null), pod: /** @type {Pod | null} */ (null), lampGroups };
}
/** @typedef {ReturnType<typeof buildOverlay>} Overlay */

/** @typedef {{ box: HTMLElement, dot: HTMLElement, side: HTMLElement, sideV: HTMLElement, pw: HTMLElement, pwV: HTMLElement }} Pod */

/** Cue, its shadows and the pod go above the balls; call after the ball elements. @param {Overlay} o @param {HTMLElement} root */
export function buildCue(o, root) {
  o.cueShadows = o.lampGroups.map(g => el('cueshadow', g));
  o.cueEl = el('cue', root);
  const box = el('pod', root);
  const face = el('face', box); el('lim', face); const dot = el('sd', face);
  const side = el('side', box); el('sb', side); el('cl', side); const sideV = el('v', side, 'span');
  const pw = el('pw', box); el('fill', pw); const pwV = el('v', pw, 'span');
  el('fine', box, 'span').textContent = '×0.1';
  o.pod = { box, dot, side, sideV, pw, pwV };
}

/** @param {Overlay} o @param {Mapping} M @param {{x: number, y: number}[]} pts */
export function addTrace(o, M, pts) {
  for (const p of pts) {
    const d = o.traceDots[o.traceIdx++ % o.traceDots.length];
    d.style.display = ''; d.style.transform = `translate3d(${M.X(p.x) - 1.5}px,${M.Y(p.y) - 1.5}px,0)`;
  }
}
/** @param {Overlay} o */
export function clearTrace(o) { o.traceDots.forEach(d => d.style.display = 'none'); o.traceIdx = 0; }

/** The equipped cue can change with the seat, cue angle or a restored position.
 *  @param {HTMLElement} table @param {Model} model */
export function paintEquipment(table, model) {
  const data = table.dataset;
  const { shaft, tip } = model.cueBuild;
  if (data.cuePaint !== shaft) data.cuePaint = shaft;
  if (data.tipPaint !== tip) data.tipPaint = tip;
  if (data.clothPaint !== model.params.cloth) data.clothPaint = model.params.cloth;
}

/**
 * @param {Overlay} o @param {Mapping} M @param {Model} m @param {Lamp[]} LAMPS @param {{ guide: boolean }} opts
 */
export function renderOverlay(o, M, m, LAMPS, opts) {
  paintEquipment(o.root, m);
  const live = m.mode !== 'run', ct = m.callType, st = m.match;
  // One-pocket offers the two foot corners until the breaker chooses one.
  const dp = st.drill?.pocket ?? null;
  o.pmarks.forEach((e, i) => {
    const offered = st.choice?.options.some(option => option.id === `pocket:${i}`);
    const marked = dp === i || !!offered;
    e.style.display = live && (ct !== 'none' || marked) ? '' : 'none';
    e.classList.toggle('on', m.picks.pocket === i || marked);
  });
  // a drill's ring, where the cue ball should stop: placed once per layout
  const t = st.drill?.target ?? null, tk = t ? `${t.x},${t.y},${t.r},${M.k}` : '';
  if (tk !== o.drillKey) {
    o.drillKey = tk; o.drillRing.style.display = t ? '' : 'none';
    if (t) { const d = 2*t.r*M.k; Object.assign(o.drillRing.style, { width: d + 'px', height: d + 'px', transform: `translate3d(${M.X(t.x) - d/2}px,${M.Y(t.y) - d/2}px,0)` }); }
  }
  const calledId = m.picks.ball ?? (ct === 'ball' ? m.aim.hit : null);
  const cb = live && ct !== 'none' ? m.balls.find(b => b.id === calledId && b.on) : undefined;
  o.callRing.style.display = cb ? '' : 'none';
  if (cb) o.callRing.style.transform = `translate3d(${M.X(cb.x)}px,${M.Y(cb.y)}px,0)`;   // centred by its CSS margin
  o.headLine.style.display = live && (st.inHand === 'kitchen' || st.inHand === 'kitchen-rerack') ? '' : 'none';
  // cue
  const c = m.balls.find(b => b.id === 0), cueEl = /** @type {HTMLElement} */ (o.cueEl);
  const show = live && !!c && c.on && st.winner == null;
  cueEl.style.display = show ? '' : 'none'; o.cueShadows.forEach(s => s.style.display = show ? '' : 'none');
  o.guideLine.style.display = o.objLine.style.display = o.ghost.style.display = show && opts.guide ? '' : 'none';
  if (!show || !opts.guide) o.objLine0.style.display = 'none';
  drawPaths(o.preview, M, show ? m.preview ?? null : null);
  drawAdvice(o, M, show ? m.advice?.advice ?? null : null);
  if (!show || !c) return;
  const k = M.k, dx = Math.cos(m.stroke.phi), dy = Math.sin(m.stroke.phi);
  const th = m.stroke.theta, len = CUE_LEN*Math.cos(th);   // drawn from above: the cue's footprint
  // the tip sits at the contact point the physics strikes (tipContact), drawn back by the backstroke
  const gap = 0.006 + m.stroke.pull*0.5;   // drawn cue backstroke: half the pull, so it moves back as far as the pointer (PULL_GAIN 2)
  const tx = c.x + m.tip[0] - dx*gap, ty = c.y + m.tip[1] - dy*gap;
  const sa = Math.atan2(dy, -dx);  // screen angle pointing back along the cue (screen y is flipped)
  const h = 0.03*k;
  cueEl.style.width = len*k + 'px'; cueEl.style.height = h + 'px';
  cueEl.style.transform = `translate3d(${M.X(tx)}px,${M.Y(ty) - h/2}px,0) rotate(${sa}rad)`;
  // each lamp's shadow is the cue's tip-to-butt line projected onto the cloth from that lamp: the tip, at
  // ball height, casts next to itself, and the shadow fans away from the lamp as the butt rises. Above
  // SHADOW_TOP of the lamp height the shadow would run off to infinity (and a real shade spreads it to
  // nothing long before), so the cast part stops there and fades out.
  const zTip = M.P.R, rise = CUE_LEN*Math.sin(th), SHADOW_TOP = 0.7;
  LAMPS.forEach((l, i) => {
    const zTop = SHADOW_TOP*l.H, part = rise > 0 ? Math.min(1, (zTop - zTip)/rise) : 1;
    /** @param {number} x @param {number} y @param {number} z @returns {[number, number]} */
    const cast = (x, y, z) => { const f = l.H/(l.H - z); return [l.x + (x - l.x)*f, l.y + (y - l.y)*f]; };
    const [ax, ay] = cast(tx, ty, zTip), [bx, by] = cast(tx - dx*len*part, ty - dy*len*part, zTip + rise*part);
    const sx = M.X(bx) - M.X(ax), sy = M.Y(by) - M.Y(ay);
    const s = o.cueShadows[i]; s.style.width = Math.hypot(sx, sy) + 'px'; s.style.height = h*2.4 + 'px';
    s.style.transform = `translate3d(${M.X(ax)}px,${M.Y(ay) - h*1.2}px,0) rotate(${Math.atan2(sy, sx)}rad)`;
    s.classList.toggle('cut', part < 1);
  });
  if (!opts.guide) return;
  // first contact along the aim line (aimQuery, the same answer the stroke will use)
  const { ghost: g, hit } = m.aim, hb = hit != null ? m.balls.find(b => b.id === hit) : undefined;
  line(M, o.guideLine, c.x, c.y, g.x, g.y);
  o.ghost.style.transform = `translate3d(${M.X(g.x) - M.r}px,${M.Y(g.y) - M.r}px,0)`;
  o.ghost.classList.toggle('bad', !!hb && st.winner == null && !m.legal.includes(hb.id) && !(m.pushArmed && st.pushAvail));
  // the object ball's path: the line of centres (where it would go with no throw), and the direction the
  // physics actually sends it at the guide's power. Throw only shows when the two differ visibly.
  o.objLine.style.display = o.objLine0.style.display = 'none';
  if (hb) {
    const nx = hb.x - g.x, ny = hb.y - g.y, n = Math.hypot(nx, ny), [ux, uy] = m.contact ? m.contact.objDir : [nx/n, ny/n];
    o.objLine.style.display = ''; line(M, o.objLine, hb.x, hb.y, hb.x + ux*OBJ_LINE, hb.y + uy*OBJ_LINE);
    if (m.contact && Math.abs(Math.atan2(nx*uy - ny*ux, nx*ux + ny*uy)) > THROW_SHOWN) { o.objLine0.style.display = ''; line(M, o.objLine0, hb.x, hb.y, hb.x + nx/n*OBJ_LINE, hb.y + ny/n*OBJ_LINE); }
  }
}

/**
 * The pod: spin face and cue angle (Cmd+Shift or V), power (Cmd/Ctrl), a fine badge (Shift). It sits square
 * to the aim on whichever side overhangs the table least, so it never covers the aim line or the cue.
 * @param {Overlay} o @param {Mapping} M @param {Model} m @param {ToolState} t
 * @param {{ V: number, launch: number, fraction: number }} power @param {HTMLElement} table  the table element; its size is read only while the pod shows
 */
export function renderPod(o, M, m, t, power, table) {
  const pod = o.pod; if (!pod) return;
  const c = m.balls.find(b => b.id === 0);
  const show = m.mode !== 'run' && !!c && c.on && (t.tool === 'spin' || t.tool === 'angle' || t.tool === 'power' || t.fine);
  const disp = show ? '' : 'none'; if (pod.box.style.display !== disp) pod.box.style.display = disp;
  if (!show || !c) return;
  const tableW = table.clientWidth, tableH = table.clientHeight;
  const r = M.r, adj = t.tool === 'spin' || t.tool === 'angle';
  const w = adj ? 17.4*r : t.tool === 'power' ? 2*r : 3*r, h = adj ? 9.6*r : t.tool === 'power' ? 8*r : 1.6*r;   // matches the pod CSS: face 8r and its angle rim, side 7r
  const cx = M.X(c.x), cy = M.Y(c.y), ux = Math.cos(m.stroke.phi), uy = -Math.sin(m.stroke.phi);   // aim in screen axes
  const gap = 2.2*r + Math.max(w, h)/2;
  let best = { x: 0, y: 0, cost: Infinity };
  for (const [nx, ny] of [[-uy, ux], [uy, -ux], [-ux*0.7 - uy*0.7, -uy*0.7 + ux*0.7], [-ux*0.7 + uy*0.7, -uy*0.7 - ux*0.7]]) {
    const x = cx + nx*gap - w/2, y = cy + ny*gap - h/2;
    const cost = Math.max(0, -x) + Math.max(0, x + w - tableW) + Math.max(0, -y) + Math.max(0, y + h - tableH);
    if (cost < best.cost - 0.5) best = { x, y, cost };
  }
  pod.box.style.cssText = `left:${best.x}px;top:${best.y}px;width:${w}px;height:${h}px`;
  if (adj) {
    const { a, b, theta } = m.stroke, deg = theta*180/Math.PI;
    pod.dot.style.left = (50 + a*50) + '%'; pod.dot.style.top = (50 - b*50) + '%';
    pod.dot.classList.toggle('bad', Math.hypot(a, b) > m.params.miscue);
    pod.box.style.setProperty('--th', deg.toFixed(2) + 'deg');   // the side view and the face's rim both read it
    pod.box.style.setProperty('--j0', m.jumpZone[0] + 'deg'); pod.box.style.setProperty('--j1', m.jumpZone[1] + 'deg');   // the jump zone on the rim (cssText above resets the box's style each frame)
    const jump = m.cueSlot === 'jump'; if (pod.box.dataset.jump !== String(jump)) pod.box.dataset.jump = String(jump);
    pod.sideV.textContent = deg.toFixed(deg < 10 && deg % 1 ? 1 : 0) + '°';   // no word here: the side box is 7 radii wide and " jump" spills off a phone's pod; the colour and the rim band say it
  }
  // on the turned table y = 0 is the right edge of the screen: near it the speed goes on the other side of the bar
  const flip = t.tool === 'power' && c.y < 0.4; if (pod.box.hasAttribute('data-flip') !== flip) pod.box.toggleAttribute('data-flip', flip);
  if (t.tool === 'power') { pod.pw.style.setProperty('--f', String(Math.min(1, power.fraction))); pod.pwV.textContent = powerText(power); }
}
