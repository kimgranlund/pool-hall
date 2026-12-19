// The first-run onboarding's screens: the welcome (or the resume line), the lesson's spotlight and callout, the lit
// key strip under the table, and the setup shelf of games. Writes text, attributes and styles only; input wires every
// button (each carries data-ob, data-game, data-opp or data-len). Spec: the onboarding Claude Doc (Kim, 2026-12-18),
// concepts B (spotlight) with D (lit key strip) for the lessons and G (shelf of games) for the setup.

import { SETS, colorOf } from './scene.js';

/** @typedef {import('../app/controller.js').Model} Model */
/** @typedef {import('../contracts').LessonKey} LessonKey */
/** @typedef {import('../contracts').GameKey} GameKey */
/** @typedef {import('./scene.js').Mapping} Mapping */

/**
 * Which screen the flow shows; null shows none. Who opens which, and when, is input's and main's (the spec's Entry).
 * @typedef {'welcome' | 'resume' | 'lesson' | 'setup' | null} Screen
 */
/** The input the player holds, which picks the callout's rows and the strip's caps. @typedef {'desk' | 'keys' | 'touch'} LessonDevice */
/**
 * One way to act on a lesson's step. keys print as key caps, joined by " + " when `chord` (held together), else by a
 * space (either one); gesture is words for a drag or tap, after the keys. what says what it does.
 * @typedef {{ keys?: readonly string[], chord?: boolean, gesture?: string, what: string }} LessonRow
 */
/** A cap of the key strip: a key (or a gesture on touch), its label, and the lessons it is lit in. @typedef {{ cap: string, gesture?: boolean, label: string, lessons: readonly LessonKey[] }} StripCap */
/**
 * The inputs the callout lists and the strip shows, for one device. Input builds this from src/input/bindings.js, so
 * the view holds no copy of a binding; until it is given one the callout shows its sentence alone and the strip hides.
 * @typedef {{ rows: Readonly<Record<LessonKey, readonly LessonRow[]>>, strip: readonly StripCap[] }} LessonHints
 */
/** @typedef {'human' | 'club' | 'strong' | 'pro'} Opponent */
/**
 * What the setup shelf shows picked. game: a game key or `drill:<key>` (as the Settings game menu writes it);
 * length: racks to win (0 is open play) or, for 14.1, points.
 * @typedef {{ game: Exclude<GameKey, 'drill'> | `drill:${'stop' | 'cut' | 'lineup'}`, opponent: Opponent, length: number }} SetupPick
 */

/** The setup screen's default (spec, story 7): a short, winnable match. */
export const SETUP_DEFAULT = /** @type {SetupPick} */ (Object.freeze({ game: 'nine', opponent: 'club', length: 3 }));

/**
 * Each lesson's title and one sentence, the same on every device: the ways to do it are the rows under it. The voice
 * is the brand's (docs/brand.md, Voice): quiet, exact, dry. A Record over LessonKey, so a new lesson without copy
 * fails the type check. `control` names the shot control the lesson lights, if any.
 * @type {Readonly<Record<LessonKey, { name: string, line: string, control?: 'power' | 'pad' | 'angle' }>>}
 */
export const LESSON_COPY = Object.freeze({
  'lesson-aim': { name: 'Aim', line: 'Turn the cue until the line meets the pocket.' },
  'lesson-shoot': { name: 'Shoot', line: 'Load some power and shoot. Halfway is plenty.', control: 'power' },
  'lesson-power': { name: 'Power', line: 'Softer. Stop the cue ball in the ring.', control: 'power' },
  'lesson-draw': { name: 'Spin', line: 'Hit low on the cue ball. Pot the 1 and draw back into the ring.', control: 'pad' },
  'lesson-angle': { name: 'Cue angle', line: 'Raise the butt of the cue until the jump cue comes up.', control: 'angle' },
  'lesson-call': { name: 'Ball in hand and call', line: 'Place the cue ball, call a ball and a pocket, then pot it.' },
});
const ORDER = /** @type {LessonKey[]} */ (Object.keys(LESSON_COPY));

/** The welcome's device line. */
const DEVICE_LINE = { desk: 'You’re on a mouse and keyboard.', keys: 'You’re on a keyboard.', touch: 'You’re on a touch screen.' };
/** The racks drawn on the game tiles: a few balls of each game's rack, as the game racks them. */
const RACKS = /** @type {Record<string, number[]>} */ ({ eight: [1, 9, 8, 10, 2], nine: [1, 2, 9, 3, 4], ten: [1, 2, 10, 3, 4], straight: [5, 12, 3, 14, 7], onepocket: [6, 13, 4, 11, 2], bank: [7, 15, 1, 9, 3] });

/** The lit circle: its hole is HOLE px across at scale 1 (index.html, .obspot), and never smaller than that. */
const HOLE = 32;
/** Room round the balls and marks in the circle, in ball radii. */
const SPOT_PAD = 4;
/** Below this table width on screen, the callout spans the table at its top or bottom instead of sitting in a corner. */
const CALL_NARROW = 520;
/** The callout's width in a corner, px, and at most this share of the table's width. */
const CALL_W = 300, CALL_SHARE = 0.42;
/** The callout's inset from the table's edge, px. */
const CALL_INSET = 10;

const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
const kbd = (/** @type {string} */ k) => `<kbd data-cap="${esc(k)}">${esc(k)}</kbd>`;
/** A row's input as markup: caps, then the gesture. @param {LessonRow} r */
export const rowInput = r => {
  const keys = (r.keys ?? []).map(kbd).join(r.chord ? ' + ' : ' ');
  return keys && r.gesture ? `${keys} + ${esc(r.gesture)}` : keys || esc(r.gesture ?? '');
};
/** The length as the stepper prints it. @param {SetupPick} s */
export const lengthText = s => s.game === 'straight' ? `${s.length} points` : s.length === 0 ? 'Open play' : `Race to ${s.length}`;

/** @param {Element | null} e @param {string} v */ const putText = (e, v) => { if (e && e.textContent !== v) e.textContent = v; };
/** @param {Element | null} e @param {string} v */ const putHtml = (e, v) => { if (e && e.innerHTML !== v) e.innerHTML = v; };
/** @param {Element | null} e @param {string} k @param {string | null} v */
const putAttr = (e, k, v) => { if (!e) return; if (v == null) { if (e.hasAttribute(k)) e.removeAttribute(k); } else if (e.getAttribute(k) !== v) e.setAttribute(k, v); };

/**
 * The onboarding part of the view. `attach` runs in every table build (the build empties the table); `render` runs
 * every frame and writes only what changed.
 * @param {{ game: HTMLElement | null, wrap: HTMLElement }} els
 */
export function createOnboardingView(els) {
  const doc = document, $ = (/** @type {string} */ s) => doc.querySelector(s);
  const welcome = /** @type {HTMLElement | null} */ ($('#obwelcome')), call = /** @type {HTMLElement | null} */ ($('#obcall'));
  const strip = /** @type {HTMLElement | null} */ ($('#obstrip')), setup = /** @type {HTMLElement | null} */ ($('#obsetup'));
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
  /** @type {Screen} */ let screen = null;
  /** @type {LessonDevice} */ let device = coarse ? 'touch' : 'desk';
  /** @type {((d: LessonDevice) => LessonHints) | null} */ let hintSource = null;
  /** @type {LessonHints | null} */ let hints = null;
  /** @type {SetupPick} */ let pick = { ...SETUP_DEFAULT };
  /** the lit circle and its veil, rebuilt with the table */
  /** @type {HTMLElement | null} */ let spot = null;
  /** @type {Mapping | null} */ let M = null;
  let rot = false, table = /** @type {HTMLElement | null} */ (null);
  /** the caps held down now: a rebuild of the strip or the callout's rows presses them again */
  const held = /** @type {Set<string>} */ (new Set());
  let spotKey = '', callKey = '', bodyKey = '', stripKey = '', screenShown = /** @type {Screen | 'init'} */ ('init'), racksDrawn = false;

  /** Press the held caps in a host, after its markup was rebuilt. @param {Element | null} host */
  function pressHeld(host) {
    if (host && held.size) host.querySelectorAll('[data-cap]').forEach(e => { if (held.has(e.getAttribute('data-cap') ?? '')) e.classList.add('hit'); });
  }

  /** @param {Screen} s */
  function show(s) {
    if (s === screenShown) return;
    screenShown = s;
    if (welcome) welcome.hidden = s !== 'welcome' && s !== 'resume';
    if (setup) setup.hidden = s !== 'setup';
    if (call) call.hidden = s !== 'lesson';
    if (strip) strip.hidden = s !== 'lesson' || !hints;
    if (spot) spot.parentElement?.toggleAttribute('hidden', s !== 'lesson');
    putAttr(els.game, 'data-onboard', s);
    if (s !== 'lesson') { putAttr(els.game, 'data-lesson', null); putAttr(els.game, 'data-light', null); }
    callKey = bodyKey = stripKey = spotKey = '';
    // focus the first thing to do (spec, stories 1 and 7): Show me on the welcome, Start on the setup
    const first = s === 'welcome' || s === 'resume' ? welcome?.querySelector('[data-ob=begin]') : s === 'setup' ? setup?.querySelector('[data-ob=start]') : null;
    if (first instanceof HTMLElement) requestAnimationFrame(() => first.focus({ preventScroll: true }));
  }

  /** The welcome or resume card's words. @param {Model} m */
  function renderWelcome(m) {
    if (!welcome) return;
    const resume = screen === 'resume', step = m.onboarding?.step ?? null;
    putText(welcome.querySelector('#obwtitle'), resume ? 'Welcome back.' : 'Pool Hall');
    putAttr(welcome.querySelector('.lockup'), 'hidden', resume ? '' : null);
    putAttr(welcome.querySelector('#obwtitle'), 'class', resume ? '' : 'vh');
    putText(welcome.querySelector('#obwline'), resume && step ? `Carry on from ${LESSON_COPY[step].name}, or skip to a game.` : 'Six short shots, then a game.');
    putText(welcome.querySelector('[data-ob=begin]'), resume ? 'Carry on' : 'Show me');
    putText(welcome.querySelector('#obwdev'), DEVICE_LINE[device]);
    putAttr(welcome.querySelector('.obdev'), 'hidden', resume ? '' : null);
  }

  /** The callout's words and rows; and the shot control the lesson lights. @param {Model} m @param {LessonKey} key */
  function renderCall(m, key) {
    if (!call) return;
    // the lesson's own place, not the record's step: the record moves on at the pass, while this lesson still shows Done
    const c = LESSON_COPY[key], ob = m.onboarding, i = ORDER.indexOf(key), of = ob?.of ?? ORDER.length;
    const passed = m.match.winner === 0, rows = hints?.rows[key] ?? [];
    const body = JSON.stringify([key, i, of, passed, !!ob?.showMe, device, rows]);
    if (body === bodyKey) return;
    bodyKey = body;
    putText(call.querySelector('.obstep'), `${i + 1} of ${of}`);
    putText(call.querySelector('.obname'), c.name);
    putAttr(call, 'data-passed', passed ? '' : null);
    putText(call.querySelector('.obline'), passed ? 'Done.' : c.line);
    putHtml(call.querySelector('.obrows'), passed ? '' : rows.map(r => `<li><span>${rowInput(r)}</span><span>${esc(r.what)}</span></li>`).join(''));
    pressHeld(call.querySelector('.obrows'));
    putAttr(call.querySelector('[data-ob=showme]'), 'hidden', ob?.showMe && !passed ? null : '');
    putAttr(els.game, 'data-lesson', key);
    putAttr(els.game, 'data-light', c.control ?? null);
  }

  /** The key strip: every cap of the lessons, this lesson's lit. Placed with the score line, which it stands in for. @param {LessonKey} key */
  function renderStrip(key) {
    if (!strip) return;
    const k = JSON.stringify([key, device, hints?.strip ?? null]);
    if (k === stripKey) return;
    stripKey = k;
    strip.hidden = !hints;
    putAttr(strip, 'data-device', device);
    putHtml(strip, (hints?.strip ?? []).map(s => `<span class="cap${s.lessons.includes(key) ? ' lit' : ''}" data-cap="${esc(s.cap)}">${s.gesture ? `<span class="ges">${esc(s.cap)}</span>` : `<kbd>${esc(s.cap)}</kbd>`}<small>${esc(s.label)}</small></span>`).join(''));
    pressHeld(strip);
  }

  /**
   * The lit circle round what the lesson is about: the balls on the table, the ring and the marked pocket. It follows
   * the balls until they stop, so a long or missed shot never runs into the dark (spec, concept B's weakness). Moves by
   * transform only; written when it moves by half a pixel or more. @param {Model} m
   */
  function renderSpot(m) {
    if (!spot || !M) return;
    const P = m.params, d = m.match.drill, pts = /** @type {[number, number, number][]} */ ([]);
    for (const b of m.balls) if (b.on) pts.push([b.x, b.y, P.R]);
    if (d?.target) pts.push([d.target.x, d.target.y, d.target.r]);
    const pk = d?.pocket != null ? m.table.pockets[d.pocket] : null;
    if (pk) pts.push([pk.x, pk.y, pk.r]);
    if (!pts.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y, r] of pts) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
    const cx = (x0 + x1)/2, cy = (y0 + y1)/2;
    let rad = 0; for (const [x, y, r] of pts) rad = Math.max(rad, Math.hypot(x - cx, y - cy) + r);
    const px = M.X(cx), py = M.Y(cy), rpx = Math.max(HOLE/2, (rad + SPOT_PAD*P.R)*M.k);
    const k = `${Math.round(px*2)},${Math.round(py*2)},${Math.round(rpx*2)}`;
    if (k === spotKey) return;
    spotKey = k;
    spot.style.transform = `translate(${px}px,${py}px) scale(${rpx/(HOLE/2)})`;
  }

  /**
   * The callout sits in the table's corner farthest from the circle, or across the table's top or bottom edge on a
   * narrow table. Placed when the lesson, the build or the screen changes, never per frame (one layout read then).
   * @param {Model} m @param {LessonKey} key
   */
  function placeCall(m, key) {
    if (!call || !table || !M) return;
    const k = `${key}|${table.style.width}|${table.style.height}|${rot}|${device}`;
    if (k === callKey) return;
    callKey = k;
    const tr = table.getBoundingClientRect(), wr = els.wrap.getBoundingClientRect();
    // where the circle starts, on screen: a turned table shows table pixel (px, py) at (py, width - px)
    const d = m.match.drill, P = m.params, cue = m.balls.find(b => b.id === 0);
    const wx = d?.target?.x ?? cue?.x ?? P.L/2, wy = d?.target?.y ?? cue?.y ?? P.W/2;
    const tx = M.X(wx), ty = M.Y(wy), sx = rot ? ty : tx, sy = rot ? table.offsetWidth - tx : ty;
    const left = tr.left - wr.left, top = tr.top - wr.top, low = sy > tr.height/2, right = sx > tr.width/2;
    const narrow = tr.width < CALL_NARROW, cs = call.style;
    call.toggleAttribute('data-narrow', narrow);
    if (narrow) {
      cs.width = tr.width - 2*CALL_INSET + 'px'; cs.left = left + CALL_INSET + 'px';
      cs.top = low ? top + CALL_INSET + 'px' : ''; cs.bottom = low ? '' : wr.height - (top + tr.height) + CALL_INSET + 'px';
    } else {
      const w = Math.min(CALL_W, tr.width*CALL_SHARE);
      cs.width = w + 'px'; cs.left = (right ? left + CALL_INSET : left + tr.width - w - CALL_INSET) + 'px';
      cs.top = low ? top + CALL_INSET + 'px' : ''; cs.bottom = low ? '' : wr.height - (top + tr.height) + CALL_INSET + 'px';
    }
  }

  /** The setup shelf: the pick pressed, the rows a drill has no use for hidden, the length printed. */
  function renderSetup() {
    if (!setup) return;
    if (!racksDrawn) {   // the racks on the tiles: balls are data, so they take the ball set's colours (docs/brand.md)
      racksDrawn = true;
      setup.querySelectorAll('.tile .rack').forEach(e => {
        const g = /** @type {HTMLElement} */ (e).closest('[data-game]')?.getAttribute('data-game') ?? '', set = SETS.aramith;
        for (const id of RACKS[g] ?? []) {
          const d = doc.createElement('i'); d.className = id > 8 ? 'dot stripe' : 'dot';
          d.style.setProperty('--dot', colorOf(set, id)); d.style.setProperty('--iv', set.ivory); e.appendChild(d);
        }
      });
    }
    const drill = pick.game.startsWith('drill:');
    setup.querySelectorAll('[data-game]').forEach(e => putAttr(e, 'aria-pressed', String(e.getAttribute('data-game') === pick.game)));
    setup.querySelectorAll('[data-opp]').forEach(e => putAttr(e, 'aria-pressed', String(e.getAttribute('data-opp') === pick.opponent)));
    putAttr(setup.querySelector('#obopp'), 'hidden', drill ? '' : null);
    putAttr(setup.querySelector('#oblen'), 'hidden', drill ? '' : null);
    putText(setup.querySelector('#oblenv'), lengthText(pick));
  }

  return {
    /** The table was rebuilt: put the veil and its circle back on top of it. @param {HTMLElement} root @param {Mapping} mapping @param {boolean} turned */
    attach(root, mapping, turned) {
      table = root; M = mapping; rot = turned; spotKey = callKey = '';
      const veil = doc.createElement('div'); veil.className = 'obveil'; veil.setAttribute('aria-hidden', 'true');
      veil.hidden = screen !== 'lesson';
      spot = doc.createElement('i'); spot.className = 'obspot';
      // big enough that, centred anywhere on the table at scale 1, it still covers the whole table
      const span = 2*Math.hypot(root.offsetWidth || parseFloat(root.style.width), root.offsetHeight || parseFloat(root.style.height));
      spot.style.width = spot.style.height = span + 'px'; spot.style.margin = `${-span/2}px 0 0 ${-span/2}px`;
      veil.appendChild(spot); root.appendChild(veil);
    },
    /** @param {Model} m */
    render(m) {
      show(screen);
      if (screen === 'welcome' || screen === 'resume') renderWelcome(m);
      else if (screen === 'setup') renderSetup();
      else if (screen === 'lesson') {
        const key = m.match.drill?.key;
        if (!key || !(key in LESSON_COPY)) return;
        const lk = /** @type {LessonKey} */ (key);
        renderCall(m, lk); renderStrip(lk); renderSpot(m); placeCall(m, lk);
        // the callout steps aside while the balls run, and comes back when they stop
        putAttr(call, 'data-run', m.mode === 'run' ? '' : null);
      }
    },
    /** Show a screen of the flow, or none. @param {Screen} s */
    show(s) { screen = s; },
    /** The screen shown. @returns {Screen} */
    screen() { return screen; },
    /** The input the hints are for: from the pointer at first, then whatever the player last used. @param {LessonDevice} d */
    setDevice(d) { if (d !== device) { device = d; hints = hintSource?.(d) ?? null; bodyKey = stripKey = callKey = ''; } },
    /** @returns {LessonDevice} */
    device() { return device; },
    /** Where the callout's rows and the strip's caps come from (input, from bindings.js). @param {(d: LessonDevice) => LessonHints} f */
    setHints(f) { hintSource = f; hints = f(device); bodyKey = stripKey = ''; },
    /** A key went down or up: its cap in the strip and the callout presses down. @param {string} cap @param {boolean} down */
    key(cap, down) {
      if (down) held.add(cap); else held.delete(cap);
      for (const host of [strip, call]) host?.querySelectorAll(`[data-cap="${CSS.escape(cap)}"]`).forEach(e => e.classList.toggle('hit', down));
    },
    /** Every key came up (the window lost focus, so no keyup will come): no cap stays pressed. */
    release() {
      held.clear();
      for (const host of [strip, call]) host?.querySelectorAll('.hit').forEach(e => e.classList.remove('hit'));
    },
    /** What the setup shelf shows picked. @param {SetupPick} p */
    setPick(p) { pick = { ...p }; },
    /** @returns {SetupPick} */
    pick() { return { ...pick }; },
  };
}
/** @typedef {ReturnType<typeof createOnboardingView>} OnboardingView */
