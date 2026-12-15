// The view: reads a controller Model each frame and writes the DOM. Imports no app, rules or
// physics code at runtime (types only); everything it shows arrives in the Model.

import { Mapping, SETS, B, lamps, line, arc, roundCorners } from './scene.js';
import { buildStatic } from './table.js';
import { makeBallView, renderBall } from './balls.js';
import { addTrace, buildCue, buildOverlay, clearTrace, renderOverlay, renderPod } from './overlay.js';
import { renderBoard, renderElevation, renderPower, renderTip, setStatus } from './hud.js';
import { createTrays } from './tray.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').GameDef} GameDef */
/** @typedef {import('./balls.js').BallView} BallView */
/** @typedef {import('./overlay.js').Overlay} Overlay */
/** @typedef {import('../contracts').ToolState} ToolState */


/** Turn the table on its side only when that makes it at least this much wider. */
const ROTATE_GAIN = 1.15;
/** Rack outline corner radius, in ball radii: a little rounding, like a worn wooden rack frame. */
const RACK_CORNER = 0.6;
/** Tray room in pixels: gap to the table, the name line, a gully's wall (on top of one ball's width), and slots per tray. */
const TRAY_GAP = 6, TRAY_LABEL = 17, TRAY_WALL = 4, TRAY_SLOTS = 15;

/** @param {{ table: HTMLElement, wrap: HTMLElement, trays?: HTMLElement | null }} els */
export function createView(els) {
  const root = els.table;
  const trays = els.trays ? createTrays(els.trays) : null;
  /** @type {import('./tray.js').TrayLayout | null} */ let trayLayout = null;
  const opts = { guide: true, trace: false, set: /** @type {keyof typeof SETS} */ ('aramith'), rail: 'walnut', metal: 'bronze' };
  /** @type {Mapping | null} */ let M = null;
  /** @type {Map<number, BallView>} */ let views = new Map();
  /** @type {Overlay | null} */ let ov = null;
  let LAMPS = /** @type {ReturnType<typeof lamps>} */ ([]);
  /** @type {HTMLElement[]} */ let rackLines = [];
  /** @type {HTMLElement[]} */ let rackArcs = [];
  /** @type {GameDef['rackOutline'] | undefined | null} */ let rackDrawn = null;
  let builtFor = '', boardKey = '', shownMsg = /** @type {string | null} */ (null), shownStrike = /** @type {object | null} */ (null);
  /** @type {ToolState} */ let tool = { tool: 'aim', fine: false };

  // the table fits the centre column in both directions, turned on its side when that makes it clearly bigger
  // (an upright phone, a tall narrow window): the head string then runs along the bottom, as if standing at the head end
  let box = { w: els.wrap.clientWidth, h: els.wrap.clientHeight };
  /** Fitted table width (its long side) and whether it is turned. @param {Model} m @returns {{ w: number, rot: boolean }} */
  // With trays, a flat table leaves room for them below it and a turned one for one down each side.
  const fit = m => {
    const P = m.params, Lb = P.L + 2*B, Wb = P.W + 2*B, aspect = Lb/Wb, h = box.h || Infinity;
    const below = trays ? TRAY_GAP + TRAY_LABEL + TRAY_WALL : 0, perLong = trays ? 2*P.R/Lb : 0;   // tray height: fixed part, and per pixel of table length
    const flat = Math.min(box.w, (h - below)/(1/aspect + perLong));
    const side = trays ? 2*(TRAY_GAP + TRAY_WALL) : 0, perK = trays ? 4*P.R : 0;
    const turned = box.h ? Math.min(box.h, (box.w - side)/(Wb + perK)*Lb) : 0;
    return turned > ROTATE_GAIN*flat ? { w: Math.floor(turned), rot: true } : { w: Math.floor(flat), rot: false };
  };
  let rot = false;
  /** What a full rebuild depends on: size, turn, table cut, ball set and the ids on the table. @param {Model} m */
  const buildKey = m => { const f = fit(m); return [f.w, f.rot, m.table.cfg.name, opts.set, m.balls.map(b => b.id).join()].join('|'); };

  /** @param {Model} m */
  function build(m) {
    const P = m.params, f = fit(m), k = f.w / (P.L + 2*B);
    M = new Mapping(P, k); LAMPS = lamps(P);
    root.innerHTML = '';
    const Wt = (P.L + 2*B)*k, Ht = (P.W + 2*B)*k;
    root.style.width = Wt + 'px'; root.style.height = Ht + 'px';
    // trays: flat, under the table, the table and trays centred together; turned, down both sides of the table
    const rT = Math.min(M.r, ((f.rot ? Wt - TRAY_LABEL : Wt/2 - 4))/(2*TRAY_SLOTS)), thick = 2*rT + TRAY_WALL;
    const extra = f.rot ? 0 : TRAY_GAP + TRAY_LABEL + thick;
    root.style.translate = extra ? `0 ${-extra/2}px` : '';
    if (f.rot) {
      const left = (box.w - Ht)/2, top = (box.h - Wt)/2;
      trayLayout = { vertical: true, len: Wt - TRAY_LABEL, r: rT, at: [{ x: left - TRAY_GAP - thick, y: top }, { x: left + Ht + TRAY_GAP, y: top }] };
    } else {
      const left = (box.w - Wt)/2, y = (box.h - Ht - extra)/2 + Ht + TRAY_GAP;
      trayLayout = { vertical: false, len: Wt/2 - 4, r: rT, at: [{ x: left, y }, { x: left + Wt/2 + 4, y }] };
    }
    rot = f.rot; root.toggleAttribute('data-rot', rot);
    // turned: a quarter turn anticlockwise about the top left, moved back into view and centred in the column
    root.style.position = rot ? 'absolute' : ''; root.style.transformOrigin = rot ? '0 0' : '';
    root.style.transform = rot ? `translateY(${Wt}px) rotate(-90deg)` : '';
    root.style.left = rot ? (box.w - Ht)/2 + 'px' : ''; root.style.top = rot ? (box.h - Wt)/2 + 'px' : '';
    root.style.setProperty('--r', M.r + 'px'); root.style.setProperty('--b', B*k + 'px');
    root.dataset.rail = opts.rail; root.dataset.metal = opts.metal;
    const { amb, lampGroups, rackLines: rl, rackArcs: ra } = buildStatic(root, M, m.table, LAMPS);
    rackLines = rl; rackArcs = ra; rackDrawn = null;
    const SET = SETS[opts.set];
    const Mb = M;
    views = new Map(m.balls.map(b => [b.id, makeBallView(b.id, Mb, SET, amb, lampGroups)]));   // shadows join the light map before the overlay
    ov = buildOverlay(root, M, m, lampGroups);
    for (const v of views.values()) root.appendChild(v.ball);
    buildCue(ov, root);
    builtFor = buildKey(m);
    for (const b of m.balls) { const v = views.get(b.id); if (v) renderBall(v, b, M, m.table, LAMPS, 0, true); }
  }

  return {
    /** @param {Model} m @param {GameDef} game @param {{ V: number, launch: number, fraction: number }} power */
    render(m, game, power) {
      if (buildKey(m) !== builtFor) build(m);
      const Mp = /** @type {Mapping} */ (M), o = /** @type {Overlay} */ (ov);
      if (game.rackOutline !== rackDrawn) {   // the game's rack outline, once per game and per build
        rackDrawn = game.rackOutline; const poly = game.rackOutline?.(m.params);
        const rp = poly ? roundCorners(poly, RACK_CORNER*m.params.R) : null;
        rackLines.forEach((e, i) => { const g = rp?.edges[i]; e.style.display = g ? '' : 'none'; if (g) line(Mp, e, g[0], g[1], g[2], g[3]); });
        rackArcs.forEach((e, i) => { const a = rp?.arcs[i]; e.style.display = a ? '' : 'none'; if (a) arc(Mp, e, a); });
      }
      for (const b of m.balls) { const v = views.get(b.id); if (v) renderBall(v, b, Mp, m.table, LAMPS, m.simDt, false); }
      if (trays && trayLayout) trays.render(m, SETS[opts.set], trayLayout);
      if (opts.trace && m.cuePath.length) addTrace(o, Mp, m.cuePath);
      renderOverlay(o, Mp, m, LAMPS, { guide: opts.guide });
      renderPod(o, Mp, m, tool, power, root);   // the pod reads the table size only while it shows: a read each frame forced a layout
      // status: the strike readout when a shot starts, the referee's message otherwise
      if (m.lastStrike && m.lastStrike !== shownStrike && m.mode === 'run') {
        shownStrike = m.lastStrike; const s = m.lastStrike;
        setStatus(s.miscue ? 'Miscue: the tip slid off. Keep the tip offset inside the dashed ring.' : `Cue ${s.V.toFixed(1)} m/s, ball leaves at ${s.launch.toFixed(2)} m/s, squirt ${s.squirtDeg.toFixed(2)}°.`);
      } else if (m.mode !== 'run' && m.match.msg !== shownMsg) { shownMsg = m.match.msg; setStatus(m.match.msg); }
      const key = JSON.stringify([m.match, m.picks, m.pushArmed, m.mode === 'run', m.canUndo, m.canRedo, m.pockets, m.params.cloth, m.params.cue, m.callType, m.aim.hit, m.legal]);
      if (key !== boardKey) { boardKey = key; renderBoard(m, game); }
      renderPower(power);
      renderTip(m.stroke.a, m.stroke.b, m.params.miscue);
      renderElevation(m.stroke.theta*180/Math.PI);
    },
    /** Client coordinates to world metres. @param {number} cx @param {number} cy @returns {[number, number]} */
    toWorld(cx, cy) {
      const rc = root.getBoundingClientRect(), Mp = /** @type {Mapping} */ (M);
      // turned: a table pixel (px, py) shows at (py, width - px) from the turned box's top left
      return rot ? Mp.toWorld(root.offsetWidth - (cy - rc.top), cx - rc.left) : Mp.toWorld(cx - rc.left, cy - rc.top);
    },
    /** Whether the table is drawn turned on its side. */
    rotated() { return rot; },
    /** What a drag on the table does now: the table's cursor, the pod and the legend follow it. @param {ToolState} t */
    setTool(t) {
      tool = t; root.dataset.tool = t.tool; root.dataset.fine = String(t.fine);
      document.querySelectorAll('#legend [data-k]').forEach(e => { const k = /** @type {HTMLElement} */ (e).dataset.k; e.classList.toggle('on', k === t.tool || (k === 'fine' && t.fine)); });
    },
    /** Print modifier names the way this platform labels its keys. @param {boolean} mac */
    setKeyNames(mac) {
      const names = mac ? { alt: '⌥ Option', stroke: '⌘ Cmd', shift: '⇧ Shift' } : { alt: 'Alt', stroke: 'Ctrl', shift: 'Shift' };
      document.querySelectorAll('[data-key]').forEach(e => { const k = /** @type {HTMLElement} */ (e).dataset.key; if (k === 'alt' || k === 'stroke' || k === 'shift') e.textContent = names[k]; });
    },
    /** Whether the table is mostly on screen; shot keys are ignored while the reader is down in the write-up. */
    tableOnScreen() { const r = root.getBoundingClientRect(); return r.bottom > r.height/2 && r.top < innerHeight - r.height/2; },
    /** @param {string} msg */
    status(msg) { setStatus(msg); },
    /** @param {boolean} on */ setGuide(on) { opts.guide = on; },
    /** @param {boolean} on */ setTrace(on) { opts.trace = on; if (!on && ov) clearTrace(ov); },
    clearTrace() { if (ov) clearTrace(ov); },
    /** @param {keyof typeof SETS} s */ setBallSet(s) { opts.set = s; },
    /** @param {boolean} on */ setSpots(on) { root.classList.toggle('nospots', !on); },
    /** @param {string} r */ setRail(r) { opts.rail = r; root.dataset.rail = r; },
    /** @param {string} m */ setMetal(m) { opts.metal = m; root.dataset.metal = m; },
    /** Re-measure the centre column; the next render rebuilds when the fitted size moved by more than 2 px. */
    resize() { const w = els.wrap.clientWidth, h = els.wrap.clientHeight; if (Math.abs(w - box.w) > 2 || Math.abs(h - box.h) > 2) box = { w, h }; },
  };
}
/** @typedef {ReturnType<typeof createView>} View */
