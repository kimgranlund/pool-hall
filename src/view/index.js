// The view: reads a controller Model each frame and writes the DOM. Imports no app, rules or
// physics code at runtime (types only); everything it shows arrives in the Model.

import { Mapping, SETS, B, CUSH, keyLight, lamps, line, arc, el, roundCorners, turnedPockets } from './scene.js';
import { buildStatic } from './table.js';
import { makeBallView, renderBall } from './balls.js';
import { createLightPass, plainCue } from './light.js';
import { createRingGlass } from './ringglass.js';
import { hitOf, renderRingMiddle } from './ringmiddle.js';
import { addTrace, buildCue, buildOverlay, clearTrace, renderOverlay, renderPod } from './overlay.js';
import { adviceText, installIcons, renderBoard, renderElevation, renderPotted, renderPower, renderTip, setKeyCaps, setStatus as writeStatus } from './hud.js';
import { createTrays } from './tray.js';
import { callLessonHint, createOnboardingView } from './onboarding.js';
import { renderRecord } from './record.js';
import { createLayoutView } from './photolayout.js';
import { createPhotoPageView } from './photopage.js';
import { createPlaysView } from './plays.js';
import { createPracticeView } from './practice.js';
import { createStepsView } from './steps.js';
import { createAgentView } from './agent.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').GameDef} GameDef */
/** @typedef {import('./balls.js').BallView} BallView */
/** @typedef {import('./overlay.js').Overlay} Overlay */
/** @typedef {import('../contracts').ToolState} ToolState */


/** Turn the table on its side only when that makes it at least this much longer on screen: 15% in the three-column
 *  layout, 5% in the single-column one (a narrow tablet held upright). On a phone held upright (the single column, at
 *  most PHONE_COLUMN px wide; the widest phone, a Pro Max, has a 424 px column) the table stands upright unless that makes it more than 15% shorter: a flat table there
 *  leaves most of the tall column empty. Inside the Claude app's viewer a Pro Max's column is about 424 x 444 px under
 *  the viewer's top bar, where the turned table is 6% shorter than a flat one (Kim, 2026-12-16: "Orientation on iPhone
 *  pro max should be vertical"). On a phone 390 px wide or wider (a column of at least IPHONE_COLUMN px) it stands
 *  upright down to 40% shorter: in the viewer a 393 px iPhone's column is about 377 x 284 px, where the turned table is
 *  36% shorter (Kim, 2026-12-24, shown both). The viewer heights are inferred from a Pro Max screenshot (issue 42).
 *  Narrower phones keep the 15% rule: a 16:9 one (360 x 640) still lies flat. */
const ROTATE_GAIN = 1.15, ROTATE_GAIN_UPRIGHT = 1.05, ROTATE_GAIN_PHONE = 0.85, ROTATE_GAIN_IPHONE = 0.6;
const PHONE_COLUMN = 480, IPHONE_COLUMN = 370;
/** The single-column layout: the same media query as styles/game.css's "upright phones and narrow tablets" rule. */
const UPRIGHT = '(orientation:portrait) and (max-width:900px)';
/** A phone on its side: styles/game.css's short landscape layout (the toolbar beside the table) on a touch screen. A short
 *  desktop window is not one: it keeps the full gap under the table. */
const SHORT = '(max-height:520px) and (orientation:landscape) and (pointer:coarse)';
/** Rack outline corner radius, in ball radii: a little rounding, like a worn wooden rack frame. */
const RACK_CORNER = 0.6;
/** Tray room in pixels: gap to the table, the name line, a gully's wall (on top of one ball's width), and slots per tray.
 *  The gap is 24 px (Kim, 2026-12-15: "the text is still too close to the table" at 16 px), 6 px on a phone on its side,
 *  where every pixel goes to the table, and 16 px on an upright phone, where the turned table is narrow and the score
 *  line under it needs the height. */
const TRAY_GAP = 24, TRAY_GAP_SHORT = 6, TRAY_GAP_UPRIGHT = 16, TRAY_WALL = 4, TRAY_SLOTS = 15;
/** The score line's height, which is the trays' name row and its 3 px gap: --score-h in styles/game.css, 28 px, and 17 px
 *  (the row's height before, as the table needs every pixel) on a phone or a short window on its side (SMALL_SCORE, the
 *  same media query as the CSS). The score line
 *  is set larger, in the brand's type (Kim, 2026-12-16: "this text should be bigger and use the design"). */
const SCORE_H = 28, SCORE_H_SMALL = 17;
const SMALL_SCORE = '(max-width:600px), (max-height:520px) and (orientation:landscape)';
/** Each tray starts this far in from its edge of the score row (the table's width, or SCORE_ROW) so its first ball lines up with the player's name, past the 7 px
 *  turn dot and its 6 px of space (a 6 px gap, or 4 px plus a 2 px margin on a phone; less the gully's 2 px wall); the
 *  same on both sides (Kim, 2026-12-15). */
const TRAY_INSET = 11;
/** The narrowest the score line and trays get: a turned table on a phone can be under 250 px wide, which cut a 9-ball
 *  8-ball match's details short ("Stripes · 2 fouls"), so the row runs past the table's edges, centred on it, up to the column's width.
 *  A drill's longer details ("0 of 10 · best streak 0") still need more than 320 px and are cut with an ellipsis. */
const SCORE_ROW = 320;
/** The full-bleed layout (docs/mobile-full-bleed.md): in player mode on an upright touch phone, the turned table fills the
 *  viewport, cut at the back of the side cushions (or at the back of the end cushions when the screen is too short for that).
 *  On short phones the whole width with the wood fits when the aspect ratio is at most (L+2*CUSH)/(W+2*B).
 *  Keep the crop tied to the cushions so changing the outer trim cannot move a ball in full bleed. */
const BLEED = '(orientation:portrait) and (pointer:coarse)', BLEED_ASPECT = 1.6;
/** In the full-bleed layout a pocket mark cut by the screen edge keeps at least this many px on screen to press (WCAG 2.5.8
 *  asks for 24): left where it is, a side pocket's mark shows a strip about 15 px wide, and a corner's about 23 px on a mini. */
const MARK_SHOW = 28;

/** @param {{ table: HTMLElement, wrap: HTMLElement, trays?: HTMLElement | null, score?: HTMLElement | null }} els */
export function createView(els) {
  installIcons(document);
  const root = els.table;
  /** @type {readonly number[]} */ let levels = [];
  let fineScale = 1;
  const raised = document.createElement('span');
  raised.className = 'cue-raised val';
  raised.hidden = true;
  raised.setAttribute('role', 'status');
  // Mark only the balls identified by this ruling. A new input dismisses the
  // mark even when the player leaves the referee message on screen.
  const clearReturned = () => {
    for (const e of root.querySelectorAll('[data-returned]')) e.removeAttribute('data-returned');
  };
  let returned = /** @type {number[] | undefined} */ (undefined);
  document.addEventListener('pointerdown', clearReturned, true);
  document.addEventListener('keydown', clearReturned, true);
  const trays = els.trays ? createTrays(els.trays) : null;
  // Keep the referee clear of wrapped player details and potted balls in full bleed.
  const status = document.getElementById('status');
  // The copy panel can wrap, and the referee can have a message separate
  // from the choice. Reserve their rendered heights only when they resize.
  const panel = document.querySelector('.right');
  const info = status?.parentElement;
  if (panel && info) new ResizeObserver(([entry]) => {
    info.style.setProperty('--replay-height', entry.borderBoxSize[0].blockSize + 'px');
  }).observe(panel, { box: 'border-box' });
  if (status) new ResizeObserver(([entry]) => {
    // A visually hidden live region can still have a minimum line height.
    const { inlineSize, blockSize } = entry.borderBoxSize[0];
    els.wrap.style.setProperty('--ruling-height', inlineSize > 1 ? blockSize + 'px' : '0px');
  }).observe(status, { box: 'border-box' });
  if (els.score && status) new ResizeObserver(([entry]) => {
    status.style.setProperty('--score-height', entry.contentRect.height + 'px');
  }).observe(els.score);
  /** @type {import('./tray.js').TrayLayout | null} */ let trayLayout = null;
  const opts = { guide: true, trace: false, set: /** @type {keyof typeof SETS} */ ('aramith'), rail: 'walnut', metal: 'bronze' };
  // The finish picker crops a static corner from the actual table renderer.
  // Build only while Equipment is visible, and only when its size or cut changes.
  const sample = document.getElementById('finish-table');
  let cornerScale = 0;
  /** @type {Pick<Model,'params' | 'table'> | null} */ let cornerModel = null;
  function drawCorner() {
    if (!sample || !cornerScale || !cornerModel) return;
    const { params, table } = cornerModel, k = cornerScale;
    const map = new Mapping(params, k);
    sample.replaceChildren();
    sample.style.width = (params.L + 2*B)*k + 'px';
    sample.style.height = (params.W + 2*B)*k + 'px';
    sample.style.setProperty('--r', map.r + 'px');
    sample.style.setProperty('--b', B*k + 'px');
    sample.dataset.rail = opts.rail; sample.dataset.metal = opts.metal;
    buildStatic(sample, map, table, lamps(params));
  }
  if (sample?.parentElement) new ResizeObserver(([entry]) => {
    cornerScale = entry.contentRect.height * 4;
    drawCorner();
  }).observe(sample.parentElement);
  /** @type {Mapping | null} */ let M = null;
  /** @type {Map<number, BallView>} */ let views = new Map();
  /** @type {Overlay | null} */ let ov = null;
  let LAMPS = /** @type {ReturnType<typeof lamps>} */ ([]);
  /** @type {import('./scene.js').KeyLight | undefined} */ let light;
  const pass = createLightPass();
  /** @type {HTMLElement | null} */ let barShadow = null;
  /** @type {HTMLElement[]} */ let rackLines = [];
  /** @type {HTMLElement[]} */ let rackArcs = [];
  /** @type {GameDef['rackOutline'] | undefined | null} */ let rackDrawn = null;
  let potKey = '', boardKey = '', shownMsg = /** @type {string | null} */ (null), shownStrike = /** @type {object | null} */ (null), shownSlot = '', slotTurn = '', shownUnlock = 0;
  /** @type {ToolState} */ let tool = { tool: 'aim', fine: false };

  // the table fits the centre column in both directions, turned on its side when that makes it clearly bigger
  // (an upright phone, a tall narrow window): the head string then runs along the bottom, as if standing at the head end
  // the column's size, rounded down: clientWidth and clientHeight round to the nearest pixel, so a 525.6 px column
  // read as 526 let the table and trays fill it to half a pixel past its edge
  const column = () => { const r = els.wrap.getBoundingClientRect(); return { w: Math.floor(r.width), h: Math.floor(r.height) }; };
  let box = column();
  const upright = typeof matchMedia === 'function' ? matchMedia(UPRIGHT) : null;
  const short = typeof matchMedia === 'function' ? matchMedia(SHORT) : null;
  const trayGap = () => short?.matches ? TRAY_GAP_SHORT : upright?.matches ? TRAY_GAP_UPRIGHT : TRAY_GAP;
  const smallScore = typeof matchMedia === 'function' ? matchMedia(SMALL_SCORE) : null;
  const trayLabel = () => smallScore?.matches ? SCORE_H_SMALL : SCORE_H;
  // the full-bleed layout reads the viewport, not the column: entering it removes the column's padding
  const bleedQ = typeof matchMedia === 'function' ? matchMedia(BLEED) : null;
  // allowed by the Settings choice (setBleed, src/input/panel.js; on by default) or ?bleed in the address
  let bleedFlag = typeof location === 'object' && new URLSearchParams(location.search).has('bleed');
  const game = /** @type {HTMLElement | null} */ (els.wrap.closest('.game'));
  const shell = game;   // the .game element, under a name the render step's game rules do not hide
  const glass = game && createRingGlass(root, game, els.wrap);
  const ob = createOnboardingView({ game, wrap: els.wrap });
  const strip = /** @type {HTMLElement | null} */ (document.querySelector('#obstrip'));
  const scrub = /** @type {HTMLInputElement | null} */ (document.querySelector('#scrub'));   // enabled during a replay
  /** @type {{ w: number, h: number } | null} */ let replayBox = null;
  let vp = { w: typeof innerWidth === 'number' ? innerWidth : 0, h: typeof innerHeight === 'number' ? innerHeight : 0 };
  const canBleed = () => bleedFlag && !!bleedQ?.matches && vp.w > 0 && vp.w <= PHONE_COLUMN && vp.h/vp.w >= BLEED_ASPECT;
  // a shot handed over from a photo has a bar over the table, so it keeps the standard layout; a practised one is on the ring
  const bleeding = () => canBleed() && (game?.hasAttribute('data-practice') || !game?.hasAttribute('data-photo') && document.documentElement.hasAttribute('data-player'));
  // in full bleed a size change waits while a pointer is down (iOS collapsing its toolbar mid-drag must not rebuild the table
  // under the finger). Pointers by id, forgotten when the window loses focus or is hidden, so a lost pointerup (a context
  // menu, a system gesture) cannot hold a rebuild for good
  const down = new Set();
  if (typeof addEventListener === 'function') {
    addEventListener('pointerdown', e => { down.add(e.pointerId); }, true);
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { down.delete(/** @type {PointerEvent} */ (e).pointerId); }, true);
    addEventListener('blur', () => down.clear());
    document.addEventListener('visibilitychange', () => down.clear());
    addEventListener('resize', () => { vp = { w: innerWidth, h: innerHeight }; });
  }
  /** The viewport meta: viewport-fit=cover only while in full bleed, so the other layouts keep Safari's safe-area margins. */
  const vpMeta = typeof document === 'object' ? document.querySelector('meta[name=viewport]') : null;
  const vpPlain = vpMeta?.getAttribute('content') ?? '';
  /** Fitted table width (its long side), whether it is turned, and whether it fills the viewport.
   *  @param {Model} m @returns {{ w: number, rot: boolean, bleed?: boolean, height?: number }} */
  // With trays, the table leaves room for them below it, flat or turned: their height is a fixed part plus at most
  // one ball's width, 2R in table units.
  const fit = m => {
    if (bleeding()) {   // px per metre that puts the cushion backs at the screen's sides, or at its ends on a short screen
      // Unrestricted placement reserves a row for Cancel below the table.
      const height = root.dataset.placing === 'anywhere' && box.h ? box.h : vp.h;
      const k = Math.min(vp.w/(m.params.W + 2*CUSH), height/(m.params.L + 2*CUSH));
      return { w: (m.params.L + 2*B)*k, rot: true, bleed: true, height };
    }
    const P = m.params, Lb = P.L + 2*B, Wb = P.W + 2*B, h = box.h || Infinity;
    const below = trays ? trayGap() + trayLabel() + TRAY_WALL : 0, ball = trays ? 2*P.R : 0;
    const flat = Math.min(box.w, (h - below)/(Wb + ball)*Lb);
    const turned = box.h ? Math.min(box.w/Wb*Lb, (box.h - below)/(Lb + ball)*Lb) : 0;
    const gain = !upright?.matches ? ROTATE_GAIN : box.w > PHONE_COLUMN ? ROTATE_GAIN_UPRIGHT
      : box.w >= IPHONE_COLUMN ? ROTATE_GAIN_IPHONE : ROTATE_GAIN_PHONE;
    // the replay controls are shorter, so the column grows: on an upright phone a replay keeps the table the way it lay,
    // until the column is measured again after it, instead of turning it and back
    if (scrub && !scrub.disabled) replayBox = box;
    const held = box === replayBox && !!upright?.matches && box.w <= PHONE_COLUMN && !builtBleed && builtVp === `${vp.w}x${vp.h}`;
    return (held ? rot : turned > gain*flat) ? { w: Math.floor(turned), rot: true } : { w: Math.floor(flat), rot: false };
  };
  let rot = false;
  /** @param {string} text */
  const pocketText = text => rot ? turnedPockets(text) : text;
  let lastStatus = '', lastQuiet = false;
  /** @type {Model['advice']} */ let shownAdvice;
  /** Whether the message says only whose break it is, which the dot by the name shows. @param {Model['match']} st */
  const opens = st => st.msg === `${st.players[st.turn].name} breaks.`;
  /** @param {string} msg @param {boolean} [quiet] spoken only: news the table already shows */
  function setStatus(msg, quiet = false) { lastStatus = msg; lastQuiet = quiet; writeStatus(pocketText(msg), quiet); }
  /** What a full rebuild depends on: the column (it places the trays and a turned table), size, turn, the table's bed and cut, ball set
   *  and the ids on the table. The size part waits while a pointer is down; the rest rebuilds at once. @param {Model} m */
  const sizeKey = (/** @type {Model} */ m) => { const f = fit(m); return [f.bleed ? `${vp.w}x${f.height}` : `${box.w}x${box.h}`, trayGap(), trayLabel(), f.w, f.rot, !!f.bleed].join('|'); };
  const contentKey = (/** @type {Model} */ m) => [m.params.size, m.table.cfg.name, opts.set, m.balls.map(b => b.id).join()].join('|');
  let builtSize = '', builtContent = '', builtBleed = false, builtVp = '';
  let tableBottom = 0, cueEdge = '';

  /** @param {Model} m */
  function build(m) {
    const P = m.params, f = fit(m), k = f.w / (P.L + 2*B), bleed = !!f.bleed;
    if (cornerModel?.table !== m.table) { cornerModel = { params: m.params, table: m.table }; drawCorner(); }
    M = new Mapping(P, k); LAMPS = lamps(P); light = keyLight(P, f.rot);
    root.innerHTML = '';
    const Wt = (P.L + 2*B)*k, Ht = (P.W + 2*B)*k;
    root.style.width = Wt + 'px'; root.style.height = Ht + 'px';
    // trays: under the table, flat or turned, one per player side by side across the score row (the table's width on
    // screen, or SCORE_ROW under a narrow turned table);
    // the table and the trays are centred together in the column
    const across = f.rot ? Ht : Wt, down = f.rot ? Wt : Ht;   // the table's width and height on screen
    const row = Math.min(box.w, Math.max(across, SCORE_ROW));   // the score line's and the trays' width, centred under the table
    const rT = Math.min(M.r, (row/2 - 4 - TRAY_INSET - TRAY_WALL)/(2*TRAY_SLOTS)), thick = 2*rT + TRAY_WALL;   // 15 balls fit inside the gully's walls
    const extra = trays ? trayGap() + trayLabel() + thick : 0;
    // full bleed: centred on the viewport (the column is the viewport then), no trays; otherwise centred in the column with the trays
    const left = bleed ? (vp.w - across)/2 : (box.w - across)/2, top = ((f.height ?? (box.h - extra)) - down)/2;
    tableBottom = top + down;
    const y = top + down + trayGap(), rowLeft = (box.w - row)/2;
    trayLayout = bleed ? null : { len: row/2 - 4 - TRAY_INSET, r: rT, at: [{ x: rowLeft + TRAY_INSET, y }, { x: rowLeft + row/2 + 4, y }] };
    // the score line runs along the trays' label row, across the table's width (or SCORE_ROW, under a narrow turned table)
    // (in full bleed styles/game.css places it at the top of the screen, shown with the controls)
    if (els.score) {
      const sc = els.score.style;
      if (bleed) { sc.left = sc.top = sc.width = ''; sc.display = ''; }
      else { sc.left = rowLeft + 'px'; sc.top = y + 'px'; sc.width = row + 'px'; sc.display = trays ? '' : 'none'; }
    }
    // a lesson's key strip stands in for the score line and trays, on their row (full bleed: styles/game.css pins it low)
    if (strip) { const st = strip.style; st.left = bleed ? '' : rowLeft + 'px'; st.top = bleed ? '' : y + 'px'; st.width = bleed ? '' : row + 'px'; }
    // the cushion noses on screen, for the chrome that lines up with them (the end card's show button, the score line, the toolbar)
    if (vpMeta && builtBleed !== bleed) vpMeta.setAttribute('content', bleed ? vpPlain + ', viewport-fit=cover' : vpPlain);
    builtBleed = bleed; builtVp = `${vp.w}x${vp.h}`;
    if (game) {
      game.toggleAttribute('data-bleed', bleed);
      game.style.setProperty('--nose-top', bleed ? top + B*k + 'px' : '');
      game.style.setProperty('--nose-bottom', bleed ? top + (P.L + B)*k + 'px' : '');
    }
    if (rot !== f.rot) {
      const oldStatus = pocketText(lastStatus);
      rot = f.rot;
      boardKey = '';
      if (oldStatus !== pocketText(lastStatus)) writeStatus(pocketText(lastStatus), lastQuiet);
    }
    root.toggleAttribute('data-rot', rot);
    // flat: the grid centres the table, moved up by half the trays' room; turned: a quarter turn anticlockwise about
    // the top left, moved back into view and placed at the same top
    root.style.translate = !rot && extra ? `0 ${-extra/2}px` : '';
    root.style.position = rot ? 'absolute' : ''; root.style.transformOrigin = rot ? '0 0' : '';
    root.style.transform = rot ? `translateY(${Wt}px) rotate(-90deg)` : '';
    root.style.left = rot ? left + 'px' : ''; root.style.top = rot ? top + 'px' : '';
    root.style.setProperty('--r', M.r + 'px'); root.style.setProperty('--b', B*k + 'px');
    root.dataset.rail = opts.rail; root.dataset.metal = opts.metal;
    const { casts, rackLines: rl, rackArcs: ra } = buildStatic(root, M, m.table, LAMPS, light);
    rackLines = rl; rackArcs = ra; rackDrawn = null;
    const SET = SETS[opts.set];
    const Mb = M;
    views = new Map(m.balls.map(b => [b.id, makeBallView(b.id, Mb, SET, pass ? null : casts)]));
    // on screen, world y runs from W/2 + half the screen's width (left edge) to W/2 - that (right edge), and world x from
    // L/2 + half its height (top) to L/2 - that (bottom)
    const hw = vp.w/2/k, hh = (f.height ?? vp.h)/2/k;
    ov = buildOverlay(root, M, m, bleed ? { xmin: P.L/2 - hh, xmax: P.L/2 + hh, ymin: P.W/2 - hw, ymax: P.W/2 + hw, show: MARK_SHOW } : null, pocketText);
    for (const v of views.values()) root.appendChild(v.ball);
    root.toggleAttribute('data-plain', !pass); barShadow = pass ? null : el('cueshadow', casts);
    if (pass) { root.append(pass.canvas); pass.fit(M, m.table, light); }   // over the balls, so they take shadows too
    root.append(raised);
    buildCue(ov, root);
    ob.attach(root, M, rot);   // the lesson's veil goes over everything on the table, the cue included
    builtSize = sizeKey(m); builtContent = contentKey(m);
    for (const b of m.balls) { const v = views.get(b.id); if (v) renderBall(v, b, M, m.table, LAMPS, 0, true, light); }
  }

  return {
    /** @param {Model} m @param {GameDef} game @param {{ V: number, launch: number, fraction: number }} power */
    render(m, game, power) {
      // leaving full bleed: the column was the viewport until now, so measure it again before fitting
      if (builtBleed && !bleeding()) box = column();
      if (contentKey(m) !== builtContent || (sizeKey(m) !== builtSize && !(builtBleed && bleeding() && down.size))) build(m);
      const Mp = /** @type {Mapping} */ (M), o = /** @type {Overlay} */ (ov);
      if (game.rackOutline !== rackDrawn) {   // the game's rack outline, once per game and per build
        rackDrawn = game.rackOutline; const poly = game.rackOutline?.(m.params);
        const rp = poly ? roundCorners(poly, RACK_CORNER*m.params.R) : null;
        rackLines.forEach((e, i) => { const g = rp?.edges[i]; e.style.display = g ? '' : 'none'; if (g) line(Mp, e, g[0], g[1], g[2], g[3]); });
        rackArcs.forEach((e, i) => { const a = rp?.arcs[i]; e.style.display = a ? '' : 'none'; if (a) arc(Mp, e, a); });
      }
      for (const b of m.balls) { const v = views.get(b.id); if (v) renderBall(v, b, Mp, m.table, LAMPS, m.simDt, false, light); }
      if (trays && trayLayout) trays.render(m, SETS[opts.set], trayLayout);
      if ((opts.trace || m.practice) && m.cuePath.length) addTrace(o, Mp, m.cuePath);
      renderOverlay(o, Mp, m, { guide: opts.guide });
      const opened = glass?.sync();
      if (pass) { if (pass.draw({ balls: m.balls, cue: o.cueLine }, opened)) glass?.shadows(pass.canvas); } else if (barShadow && light) plainCue(barShadow, Mp, light, o.cueLine);
      renderPod(o, Mp, m, tool, power, root);   // the pod reads the table size only while it shows: a read each frame forced a layout
      const spotted = m.mode === 'run' ? undefined : m.match.returned;
      if (returned !== spotted) {
        clearReturned();
        returned = spotted;
        for (const id of returned ?? []) root.querySelector('.ball[data-id="' + id + '"]')?.setAttribute('data-returned', '');
      }
      // status: the strike readout when a shot starts, the referee's message otherwise
      if (m.lastStrike && m.lastStrike !== shownStrike && m.mode === 'run') {
        shownMsg = null; shownStrike = m.lastStrike; const s = m.lastStrike;
        setStatus(s.miscue ? 'Miscue: the tip slid off. Keep the tip offset inside the dashed ring.' : `${s.cue}: cue ${s.V.toFixed(1)} m/s, ball leaves at ${s.launch.toFixed(2)} m/s, squirt ${s.squirtDeg.toFixed(2)}°.`, !s.miscue);
      } else if (m.mode !== 'run' && m.match.msg !== shownMsg) {
        shownMsg = m.match.msg; setStatus(m.match.msg, opens(m.match));
        // full bleed: a new referee message shows as a pill even with the controls hidden, until a tap or the next stroke
        if (shell && m.match.msg) shell.dataset.say = ''; else delete shell?.dataset.say;
      }
      // Ask a pro: say the shot as it arrives, and put the referee's message back when it goes (the first frame has none to put back)
      if (m.advice && m.advice !== shownAdvice) {
        const was = shownAdvice; shownAdvice = m.advice;
        const text = adviceText(m.advice, m.table);
        if (m.mode !== 'run' && (text || was)) { setStatus(text || m.match.msg, !text && opens(m.match)); shell?.toggleAttribute('data-say', !!text); }
      }
      if (m.mode === 'run' && shell?.hasAttribute('data-say')) delete shell.dataset.say;
      // raising the cue into a jump's range picks up the jump cue, and lowering it puts it back: say so
      // within one turn only: a switch that comes with a new turn or a referee message would hide that message
      const turnKey = `${m.match.turn}|${m.match.msg}`;
      if (m.cueSlot !== shownSlot) { const jump = m.cueSlot === 'jump' || shownSlot === 'jump'; shownSlot = m.cueSlot; if (jump && m.mode !== 'run' && turnKey === slotTurn) setStatus(`${m.cueBuild.name} in hand.`); }
      slotTurn = turnKey;
      // a cue unlocked by the shot just resolved: say so after the referee's message (issue #37)
      if (m.xp && m.xp.seq !== shownUnlock && m.mode !== 'run') { shownUnlock = m.xp.seq; if (m.xp.unlocked.length) setStatus(`${m.match.msg} Unlocked: ${m.xp.unlocked.join(', ')} (Settings, Cues).`.trim()); }
      const pending = ob.screen() === 'setup' ? ob.pick() : null;
      const key = JSON.stringify([m.match, m.picks, m.pushArmed, m.mode === 'run', m.canUndo, m.canRedo, m.pockets, m.params.size, m.params.cloth, m.cueBuild.id, m.callType, m.aim.hit, m.legal, m.daily, pending]);
      if (key !== boardKey) { boardKey = key; renderBoard(m, game, pocketText, pending); }
      const pk = opts.set + JSON.stringify(m.trays);   // the score line's potted dots (full bleed has no trays)
      if (pk !== potKey) { potKey = pk; renderPotted(m.trays, SETS[opts.set]); }
      renderPower(power, m, tool, fineScale);
      renderTip(m.stroke.a, m.stroke.b, m.params.miscue, levels);
      const degrees = m.stroke.theta*180/Math.PI;
      renderElevation(degrees, m.jumpZone, m.cueSlot === 'jump');
      // Work in the table's own coordinates. The same offset becomes horizontal on a turned phone.
      const cue = (degrees || builtBleed) && m.mode === 'aim' && m.match.winner == null && !m.match.choice
        ? m.balls.find(b => b.id === 0 && b.on) : null;
      // Reserve the same 24 px on either side of a resting ball as the spin
      // face. Use the turned table mapping, never a layout read during play.
      const fromTop = builtBleed && cue ? Math.round((m.params.L - cue.x)*Mp.k) : Infinity;
      const fromBottom = builtBleed && cue ? Math.round(cue.x*Mp.k) : Infinity;
      // Allow for a second button when both placement and calling are
      // available. Leave up to 9 px between the rows and contact label.
      const buttons = m.callType === 'ball' && m.match.inHand !== 'none' ? 2 : 1;
      const actions = 24 + buttons * (48 + 9) + 28 + 24;
      const edge = fromTop < 3*48 + 24 ? 'top' : fromBottom < actions ? 'bottom' : '';
      const clearance = edge ? Math.min(fromTop, fromBottom) + 24 + 'px' : '';
      if (shell && cueEdge !== edge + clearance) {
        cueEdge = edge + clearance;
        shell.style.setProperty('--cue-top', edge === 'top' ? clearance : '');
        shell.style.setProperty('--cue-bottom', edge === 'bottom' ? clearance : '');
      }
      if (raised.hidden === !!(cue && degrees)) raised.hidden = !(cue && degrees);
      if (cue && degrees) {
        const text = 'Cue ↑ ' + Number(degrees.toFixed(1)) + '°';
        if (raised.textContent !== text) raised.textContent = text;
        const gap = Mp.r + (rot ? 56 : 24);
        const y = Mp.Y(cue.y) + (cue.y > m.params.W/2 ? gap : -gap);
        const x = builtBleed ? Math.max(tableBottom - vp.h + 24, Math.min(tableBottom - 24, Mp.X(cue.x))) : Mp.X(cue.x);
        const transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${rot ? 90 : 0}deg)`;
        if (raised.style.transform !== transform) raised.style.transform = transform;
      }
      ob.render(m);
    },
    /** Player 1's record page, drawn on demand. */
    renderRecord,
    /** The photo layout check's table and panel, in the same finish as the game's. */
    layout: createLayoutView(() => opts),
    /** The plays screen over it. */
    plays: createPlaysView(() => opts),
    /** Guided practice of one of its shots on the full-bleed phone. */
    practice: createPracticeView(),
    /** Whether this screen fits the full-bleed layout and may use it; the match also needs player mode. */
    canBleed,
    /** The phone's photo page, in place of both. */
    agent: createAgentView(() => SETS[opts.set]),
    photoPage: createPhotoPageView(() => opts),
    /** The steps from a photo to those plays: while it is read, while they are compared, and under the answer. */
    steps: createStepsView(['#photosteps', '#playssteps', '#playshow ol', '#pagehow ol'].map(s => /** @type {HTMLElement} */ (document.querySelector(s)))),
    /** The first-run onboarding's screens: which shows, the device its hints are for, the hints, a key's cap (and letting go of every cap), the setup pick. */
    onboarding: {
      callLessonHint,
      /** @param {import('./onboarding.js').Screen} s */ show: s => ob.show(s),
      screen: () => ob.screen(),
      /** @param {import('./onboarding.js').LessonDevice} d */ setDevice: d => ob.setDevice(d),
      device: () => ob.device(),
      /** @param {(d: import('./onboarding.js').LessonDevice) => import('./onboarding.js').LessonHints} f */ setHints: f => ob.setHints(f),
      /** @param {string} cap @param {boolean} down */ key: (cap, down) => ob.key(cap, down),
      release: () => ob.release(),
      /** @param {import('./onboarding.js').SetupPick} p */ setPick: p => ob.setPick(p),
      setLengthStep: ob.setLengthStep,
      listLessons: ob.listLessons,
      skipHint: ob.skipHint,
      markStop: ob.markStop,
      pick: () => ob.pick(),
    },
    /** Client coordinates to world metres. @param {number} cx @param {number} cy @returns {[number, number]} */
    toWorld(cx, cy) {
      const rc = root.getBoundingClientRect(), Mp = /** @type {Mapping} */ (M);
      // turned: a table pixel (px, py) shows at (py, width - px) from the turned box's top left
      return rot ? Mp.toWorld(root.offsetWidth - (cy - rc.top), cx - rc.left) : Mp.toWorld(cx - rc.left, cy - rc.top);
    },
    /** What the ring's middle says. @param {HTMLElement} btn @param {import('../app/controller.js').Model} m @param {'pull' | 'load' | 'speed' | 'aim'} show
     *  @param {{ V: number, launch: number, fraction: number }} power @param {number} turn how far the arrows turned the aim, radians */
    ringMiddle(btn, m, show, power, turn) { renderRingMiddle(btn, { show, power, turn, hit: hitOf(m.aim, m.stroke.phi, m.params.R), want: m.practice?.want.fraction }, opts.set); },
    /** Whether the table is drawn turned on its side. */
    rotated() { return rot; },
    /** What a drag on the table does now: the table's cursor, the pod and the legend follow it. @param {ToolState} t */
    setTool(t) {
      tool = t; root.dataset.tool = t.tool; root.dataset.fine = String(t.fine);
      document.querySelectorAll('#legend [data-k]').forEach(e => { const k = /** @type {HTMLElement} */ (e).dataset.k; e.classList.toggle('on', k === t.tool || (k === 'fine' && t.fine)); });
    },
    /** How a letter key's cap reads on this keyboard (by its US position). @param {(k: string) => string} f */
    setKeyCaps(f) { setKeyCaps(f); boardKey = ''; },
    /** @param {readonly number[]} steps @param {number} fine */
    setShotSteps(steps, fine) { levels = steps; fineScale = fine; },
    /** Print modifier names the way this platform labels its keys. @param {boolean} mac */
    setKeyNames(mac) {
      const names = mac ? { stroke: '⌘ Cmd', shift: '⇧ Shift' } : { stroke: 'Ctrl', shift: 'Shift' };
      document.querySelectorAll('[data-key]').forEach(e => { const k = /** @type {HTMLElement} */ (e).dataset.key; if (k === 'stroke' || k === 'shift') e.textContent = names[k]; });
    },
    /** Whether the table is mostly on screen; shot keys are ignored while the reader is down in the write-up. */
    tableOnScreen() { const r = root.getBoundingClientRect(); return r.bottom > r.height/2 && r.top < innerHeight - r.height/2; },
    /** @param {string} msg */
    status(msg) {
      setStatus(msg);
      if (builtBleed && shell) shell.toggleAttribute('data-say', !!msg);
    },
    /** @param {boolean} on */ setGuide(on) { opts.guide = on; },
    /** @param {boolean} on */ setTrace(on) { opts.trace = on; if (!on && ov) clearTrace(ov); },
    clearTrace() { if (ov) clearTrace(ov); },
    /** @param {keyof typeof SETS} s */ setBallSet(s) { opts.set = s; },
    /** @param {boolean} on */ setSpots(on) { root.classList.toggle('nospots', !on); },
    /** @param {string} r */ setRail(r) { opts.rail = r; root.dataset.rail = r; if (sample) sample.dataset.rail = r; },
    /** @param {string} m */ setMetal(m) { opts.metal = m; root.dataset.metal = m; if (sample) sample.dataset.metal = m; },
    /** Allow the full-bleed phone layout; the next render enters it when the screen fits. @param {boolean} on */
    setBleed(on) { bleedFlag = on; },
    /** A pocket's name as the table lies on screen. @param {import('../contracts').Table} table @param {number} i */
    pocketName: (table, i) => pocketText(table.pockets[i].name),
    /** The pro's plays, each in the words shown on the table. @param {Extract<NonNullable<Model['advice']>, { phase: 'ready' }>} s @param {import('../contracts').Table} table */
    proWords: (s, table) => s.plays.map(p => ({ role: p.role, words: pocketText(adviceText({ ...s, advice: p }, table)) })),
    /** Whether the full-bleed layout is allowed (it applies only when the screen fits too). */
    bleedAllowed() { return bleedFlag; },
    /** Re-measure the centre column; the next render rebuilds when the fitted size moved by more than 2 px. */
    resize() {
      const c = column(); if (Math.abs(c.w - box.w) > 2 || Math.abs(c.h - box.h) > 2) box = c;
      vp = { w: innerWidth, h: innerHeight };
    },
  };
}
/** @typedef {ReturnType<typeof createView>} View */
