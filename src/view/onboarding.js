// The first-run onboarding's screens: the welcome (or the resume line), the lesson's spotlight and callout, the lit
// key strip under the table, and the setup shelf of games. Writes text, attributes and styles only; input wires every
// button (each carries data-ob, data-game, data-opp or data-len). Spec: the onboarding Claude Doc (Kim, 2026-12-18),
// concepts B (spotlight) with D (lit key strip) for the lessons and G (shelf of games) for the setup.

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
 * length: racks to win (0 is open play) or, for 14.1, points; size: the table's.
 * @typedef {{ game: Exclude<GameKey, 'drill'> | `drill:${'stop' | 'cut' | 'lineup' | 'daily'}`, opponent: Opponent, length: number, size: import('../contracts').TableSize }} SetupPick
 */

/** The setup screen's default (spec, story 7): a short, winnable match. */
export const SETUP_DEFAULT = /** @type {SetupPick} */ (Object.freeze({ game: 'nine', opponent: 'club', length: 3, size: '9ft' }));

/**
 * Each lesson's title and one sentence, the same on every device: the ways to do it are the rows under it. The voice
 * is the brand's (docs/brand.md, Voice): quiet, exact, dry. A Record over LessonKey, so a new lesson without copy
 * fails the type check. `control` names the shot control the lesson lights, if any.
 * @type {Readonly<Record<LessonKey, { name: string, line: string, retry: string, control?: 'power' | 'pad' | 'angle' }>>}
 */
export const LESSON_COPY = Object.freeze({
  'lesson-aim': { name: 'Aim', line: 'Aim the 1 at the marked corner. Hold your aim for half a second.', retry: 'No shot needed.' },
  'lesson-shoot': { name: 'Shoot', line: 'Aim the 1 at the marked corner again. Shoot at half power.', retry: 'Check the path of the 1 before you shoot.', control: 'power' },
  'lesson-power': { name: 'Power', line: 'Stop the cue ball inside the ring.', retry: 'Check where the cue ball stopped.', control: 'power' },
  'lesson-draw': { name: 'Spin', line: 'Hit the cue ball low. Pot the 1. Draw the cue ball back into the ring.', retry: 'Aim straight at the 1.', control: 'pad' },
  'lesson-angle': { name: 'Cue angle', line: 'Raise the cue into the jump zone. Try 40°. No shot needed.', retry: 'Use Raise to 40°.', control: 'angle' },
  'lesson-call': { name: 'Call', line: 'Call a ball and a pocket. Pot the called ball in that pocket.', retry: 'Try a straight shot.' },
});
const ORDER = /** @type {LessonKey[]} */ (Object.keys(LESSON_COPY));

/** The card and the accessible hint follow the lesson still on the table.
 * @param {LessonKey} key */
export function lessonResult(key) {
  const next = ORDER[ORDER.indexOf(key) + 1];
  if (key === 'lesson-angle') return 'Jump cue ready. The Call lesson starts next.';
  return LESSON_COPY[key].name + ' complete. ' + (next ? 'Next up is ' + LESSON_COPY[next].name + '.' : 'Choose a game.');
}

/** Only explicit picks count in Call. The view rotates the pocket name once.
 * @param {Model} m */
export function callLessonHint(m) {
  const { ball, pocket } = m.picks;
  if (pocket == null) return ball == null ? 'Use Next ball and Next pocket to call the shot.'
    : `Ball ${ball} selected. Choose Next pocket.`;
  const name = m.table.pockets[pocket].name;
  return ball == null ? `Pocket selected · ${name}. Choose Next ball.`
    : `Called shot · ${ball} in the ${name}. Check your aim, then shoot.`;
}

/** The welcome's device line. */
const DEVICE_LINE = { desk: 'Hints for mouse and keyboard', keys: 'Hints for keyboard only', touch: 'Hints for touch' };

/**
 * The full-screen row's note: how to get it later or, once on, how to leave. An iPhone, and a frame that forbids it,
 * give player mode without browser full screen, so say then why the bars are still there.
 * @param {LessonDevice} device @param {boolean} on player mode @param {boolean} real the browser is in full screen
 */
export function fullNote(device, on, real) {
  if (on && !real) return 'The game fills this window. The bars around it stay.';
  if (on) return 'Press again to leave.';
  return device === 'touch' ? 'Also in the toolbar while you play.' : 'Or press \\ while you play.';
}

/** The lit circle: its hole is HOLE px across at scale 1 (styles/game.css, .obspot), and never smaller than that. */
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
const kbd = (/** @type {string} */ k) => `<kbd class="ui-keycap" data-variant="lesson" data-cap="${esc(k)}">${esc(k)}</kbd>`;
/** A row's input as markup: caps, then the gesture. @param {LessonRow} r */
export const rowInput = r => {
  const keys = (r.keys ?? []).map(kbd).join(r.chord ? ' + ' : ' ');
  return keys && r.gesture ? `${keys} + ${esc(r.gesture)}` : keys || esc(r.gesture ?? '');
};
/** The length as the stepper prints it. @param {SetupPick} s */
export const lengthText = s => s.game === 'straight' ? `${s.length} points` : s.length === 0 ? 'Open play' : `Race to ${s.length}`;

/** What each table size is, where it is chosen. @type {Readonly<Record<import('../contracts').TableSize, string>>} */
export const SIZE_NOTE = Object.freeze({ '7ft': 'Bar table. The bed is 76 × 38 in.', '8ft': 'Home table. The bed is 88 × 44 in.', '9ft': 'Tournament table. The bed is 100 × 50 in.' });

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
  const strip = /** @type {HTMLElement | null} */ ($('#obstrip')), setup = /** @type {HTMLDialogElement | null} */ ($('#obsetup'));
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
  /** @type {Screen} */ let screen = null;
  /** @type {LessonDevice} */ let device = coarse ? 'touch' : 'desk';
  /** @type {((d: LessonDevice) => LessonHints) | null} */ let hintSource = null;
  /** @type {LessonHints | null} */ let hints = null;
  /** @type {SetupPick} */ let pick = { ...SETUP_DEFAULT };
  /** @type {((p: SetupPick, dir: 1 | -1) => number) | null} */ let lengthStep = null;
  /** @type {{x:number, y:number, until:number} | null} */ let lastStop = null;
  /** @type {HTMLElement | null} */ let marker = null;
  /** the lit circle and its veil, rebuilt with the table */
  /** @type {HTMLElement | null} */ let spot = null;
  /** @type {Mapping | null} */ let M = null;
  let rot = false, table = /** @type {HTMLElement | null} */ (null);
  /** the caps held down now: a rebuild of the strip or the callout's rows presses them again */
  const held = /** @type {Set<string>} */ (new Set());
  let spotKey = '', callKey = '', bodyKey = '', stripKey = '', screenShown = /** @type {Screen | 'init'} */ ('init');

  /** Press the held caps in a host, after its markup was rebuilt. @param {Element | null} host */
  function pressHeld(host) {
    if (host && held.size) host.querySelectorAll('[data-cap]').forEach(e => { if (held.has(e.getAttribute('data-cap') ?? '')) e.classList.add('hit'); });
  }

  /** @param {Screen} s */
  function show(s) {
    if (s === screenShown) return;
    // A partly scrolled entry card can still be tapped. Bring the lesson back into view.
    if (s === 'lesson' && (screenShown === 'welcome' || screenShown === 'resume')) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    screenShown = s;
    const entry = s === 'welcome' || s === 'resume';
    if (welcome) welcome.hidden = !entry;
    // The card shares the table frame. Leave the How to play link and the page below
    // available while the separate game controls cannot change the shot.
    putAttr(table, 'inert', entry ? '' : null);
    for (const node of doc.querySelectorAll('.game > :not(.center, .left, h1)'))
      putAttr(node, 'inert', entry ? '' : null);
    if (setup) {
      setup.hidden = s !== 'setup';
      if (s === 'setup') setup.showModal();
      else if (setup.open) setup.close();
    }
    if (call) call.hidden = s !== 'lesson';
    if (strip) strip.hidden = s !== 'lesson' || !hints;
    if (spot) spot.parentElement?.toggleAttribute('hidden', s !== 'lesson');
    putAttr(els.game, 'data-onboard', s);
    if (s !== 'lesson') {
      putAttr(els.game, 'data-lesson', null); putAttr(els.game, 'data-light', null);
      lastStop = null;
      marker?.remove(); marker = null;
    }
    callKey = bodyKey = stripKey = spotKey = '';
    // Start has native autofocus in the setup dialog.
    const first = entry ? welcome?.querySelector('[data-ob=begin]') : null;
    if (first instanceof HTMLElement) requestAnimationFrame(() => first.focus({ preventScroll: true }));
  }

  /** The welcome or resume card's words. @param {Model} m */
  function renderWelcome(m) {
    if (!welcome) return;
    const resume = screen === 'resume', step = m.onboarding?.step ?? null;
    putText(welcome.querySelector('#obwtitle'), resume ? 'Welcome back.' : 'Pool Hall');
    putAttr(welcome.querySelector('.lockup'), 'hidden', resume ? '' : null);
    putAttr(welcome.querySelector('#obwtitle'), 'class', resume ? '' : 'vh');
    const moving = m.mode === 'run';
    putAttr(welcome.querySelector('[data-ob=begin]'), 'aria-disabled', moving ? 'true' : null);
    putAttr(welcome.querySelector('[data-ob=skip]'), 'aria-disabled', moving ? 'true' : null);
    putText(welcome.querySelector('#obwline'), moving ? 'Wait for the balls to stop.' : resume && step ? `${LESSON_COPY[step].name} · Lesson ${ORDER.indexOf(step)+1} of ${ORDER.length}` : 'Learn the controls in six short lessons.');
    putText(welcome.querySelector('[data-ob=begin]'), resume ? 'Resume lesson' : 'Start lessons');
    putText(welcome.querySelector('#obwdev'), DEVICE_LINE[device]);
    putText(welcome.querySelector('#obfullnote'), fullNote(device, doc.documentElement.hasAttribute('data-player'), !!doc.fullscreenElement));
    putAttr(welcome.querySelector('.obdev'), 'hidden', resume ? '' : null);
  }

  /** The callout's words and rows; and the shot control the lesson lights. @param {Model} m @param {LessonKey} key */
  function renderCall(m, key) {
    if (!call) return;
    // the lesson's own place, not the record's step: the record moves on at the pass, while this lesson still shows Done
    const c = LESSON_COPY[key], ob = m.onboarding, i = ORDER.indexOf(key), of = ob?.of ?? ORDER.length;
    const passed = m.match.winner === 0, rows = hints?.rows[key] ?? [];
    if (key === 'lesson-call' && !passed && m.mode !== 'run') {
      const { ball, pocket } = m.picks;
      const name = pocket == null ? null : table?.querySelector(`.pmark[data-pocket="${pocket}"]`)?.getAttribute('title');
      const progress = ball != null && name ? `Called shot · ${ball} in the ${name}`
        : `Ball ${ball ?? '—'} · Pocket ${name ?? '—'}`;
      putText(call.querySelector('.obprogress'), progress);
      putAttr(call.querySelector('[data-ob=ball]'), 'aria-pressed', String(ball != null));
      putAttr(call.querySelector('[data-ob=pocket]'), 'aria-pressed', String(pocket != null));
    }
    const atZero = key === 'lesson-shoot' && m.mode === 'pull' && !m.stroke.pull;
    const feedback = ob?.step === key ? ob.feedback : '';
    // Spin already gives a specific direction for the miss or the amount of draw.
    const hint = ob?.showMe && !(key === 'lesson-draw' && feedback) ? c.retry : '';
    const retry = [feedback, hint].filter(Boolean).join(' ');
    const body = JSON.stringify([key, i, of, passed, retry, device, rows, atZero]);
    if (body === bodyKey) return;
    bodyKey = body;
    putText(call.querySelector('.obstep'), `${i + 1} of ${of}`);
    putText(call.querySelector('.obname'), c.name);
    putAttr(call, 'data-passed', passed ? '' : null);
    putText(call.querySelector('.obline'), passed ? lessonResult(key) : c.line);
    putText(call.querySelector('.obretry'), passed ? '' : retry);
    const shoot = !passed && key === 'lesson-shoot' && device !== 'keys';
    putText(call.querySelector('.obrelease'), shoot ? (atZero ? 'At zero, lift to cancel.' : 'Slide back to zero to cancel.') : '');
    putAttr(call.querySelector('[data-ob=showme]'), 'hidden', passed || !ob?.showMe ? '' : null);
    putAttr(call.querySelector('[data-ob=raise]'), 'hidden', passed || key !== 'lesson-angle' ? '' : null);
    putAttr(call.querySelector('.obcalls'), 'hidden', passed || key !== 'lesson-call' ? '' : null);
    putHtml(call.querySelector('.obrows'), passed ? '' : rows.map(r => `<li><span>${rowInput(r)}</span><span>${esc(r.what)}</span></li>`).join(''));
    pressHeld(call.querySelector('.obrows'));
    // A short phone can scroll down to the shot controls. Bring back the directions
    // on the next lesson, without moving the table when a hint changes mid-stroke.
    if (els.game && els.game.dataset.lesson !== key) els.game.scrollTop = 0;
    putAttr(els.game, 'data-lesson', key);
    putAttr(els.game, 'data-light', c.control ?? null);
  }

  // Store the stop in table coordinates so the mark survives a resize or rotation.
  /** @param {Model} m */
  function renderStop(m) {
    if (!lastStop || !M || !table) return;
    if (m.match.drill?.key !== 'lesson-power' || m.mode === 'run' || performance.now() >= lastStop.until) {
      marker?.remove(); marker = lastStop = null;
    } else if (!marker) {
      marker = doc.createElement('i');
      marker.className = 'last-stop';
      marker.style.transform = `translate(${M.X(lastStop.x)}px,${M.Y(lastStop.y)}px)`;
      table.append(marker);
    }
  }

  /** The key strip: every cap of the lessons, this lesson's lit. Placed with the score line, which it stands in for. @param {LessonKey} key */
  function renderStrip(key) {
    if (!strip) return;
    const k = JSON.stringify([key, device, hints?.strip ?? null]);
    if (k === stripKey) return;
    stripKey = k;
    strip.hidden = !hints;
    putAttr(strip, 'data-device', device);
    putHtml(strip, (hints?.strip ?? []).map(s => `<span class="cap${s.lessons.includes(key) ? ' lit' : ''}" data-cap="${esc(s.cap)}">${s.gesture ? `<span class="ges">${esc(s.cap)}</span>` : `<kbd class="ui-keycap" data-variant="lesson">${esc(s.cap)}</kbd>`}<small>${esc(s.label)}</small></span>`).join(''));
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
   * Place the overlay far from the circle. On phones outside full bleed, CSS gives the callout
   * its own grid cell and ignores the offsets. Run only on a change of lesson, build or screen.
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
    // Full bleed crops the rails on either axis. Anchor the text inside the visible cloth.
    const left = Math.max(0, tr.left - wr.left), top = Math.max(0, tr.top - wr.top);
    const width = Math.min(wr.right, tr.right) - wr.left - left;
    const bottom = Math.max(0, wr.bottom - tr.bottom);
    // The power target sits at centre. Keep the cue and the whole pull behind it clear.
    const power = key === 'lesson-power';
    const narrow = width < CALL_NARROW, low = power ? rot : sy > tr.height/2, right = power ? false : sx > tr.width/2;
    const centered = key === 'lesson-call' && narrow;
    const w = centered ? Math.min(CALL_W, width - 88) : narrow ? width - 2*CALL_INSET : Math.min(CALL_W, width*CALL_SHARE);
    const cs = call.style;
    call.toggleAttribute('data-narrow', narrow);
    cs.width = w + 'px';
    cs.left = (centered ? left + (width - w)/2 : narrow || right ? left + CALL_INSET : left + width - w - CALL_INSET) + 'px';
    cs.top = low ? top + CALL_INSET + 'px' : '';
    cs.bottom = low ? '' : bottom + CALL_INSET + 'px';
  }

  /** The setup shelf: the pick pressed, the rows a drill has no use for hidden, the length printed. @param {boolean} lesson */
  function renderSetup(lesson) {
    if (!setup) return;
    const drill = pick.game.startsWith('drill:');
    setup.querySelectorAll('[data-game]').forEach(e => putAttr(e, 'aria-pressed', String(e.getAttribute('data-game') === pick.game)));
    setup.querySelectorAll('input[name=opponent]').forEach(e => {
      if (e instanceof HTMLInputElement && e.checked !== (e.value === pick.opponent)) e.checked = e.value === pick.opponent;
    });
    setup.querySelectorAll('input[name=tablesize]').forEach(e => {
      if (e instanceof HTMLInputElement && e.checked !== (e.value === pick.size)) e.checked = e.value === pick.size;
    });
    for (const dir of [-1, 1]) {
      const limit = lengthStep?.(pick, dir < 0 ? -1 : 1) === pick.length;
      putAttr(setup.querySelector(`[data-len="${dir}"]`), 'aria-disabled', String(limit));
    }
    putAttr(setup.querySelector('#obopp'), 'hidden', drill ? '' : null);
    putAttr(setup.querySelector('#oblen'), 'hidden', drill ? '' : null);
    putAttr(setup.querySelector('#obsize'), 'hidden', pick.game === 'drill:daily' ? '' : null);   // always on the 9 ft table
    putText(setup.querySelector('#obsizenote'), SIZE_NOTE[pick.size]);
    const level = setup.querySelector(`[data-opp="${pick.opponent}"]`)?.textContent;
    putText(setup.querySelector('#oboppnote'), pick.opponent === 'human' ? 'Two people on this device' : `Computer opponent · ${level}`);
    const games = pick.game === 'onepocket' || pick.game === 'bank';
    putText(setup.querySelector('#oblenl'), pick.game === 'straight' ? 'Points to win' : games ? 'Games to win' : 'Racks to win');
    putText(setup.querySelector('[data-ob=start]'), pick.game === 'drill:daily' ? 'Start table' : drill ? 'Start drill' : 'Start match');
    putText(setup.querySelector('[data-ob=back]'), lesson ? 'Play 9-ball instead' : 'Back to table');
    putText(setup.querySelector('#obbacknote'), lesson ? 'Back discards your selection and starts 9-ball.' : 'Back discards your selection.');
    putText(setup.querySelector('#oblenv'), lengthText(pick));
  }

  return {
    /** The table was rebuilt: put the veil and its circle back on top of it. @param {HTMLElement} root @param {Mapping} mapping @param {boolean} turned */
    attach(root, mapping, turned) {
      table = root; M = mapping; rot = turned; spotKey = callKey = '';
      marker = null;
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
      else if (screen === 'setup') renderSetup(!!m.match.drill?.key.startsWith('lesson-'));
      else if (screen === 'lesson') {
        const key = m.match.drill?.key;
        if (!key || !(key in LESSON_COPY)) return;
        const lk = /** @type {LessonKey} */ (key);
        renderCall(m, lk); renderStrip(lk); renderSpot(m); placeCall(m, lk); renderStop(m);
        // the callout steps aside while the balls run, and comes back when they stop
        putAttr(call, 'data-run', m.mode === 'run' ? '' : null);
        putAttr(call, 'inert', m.mode === 'run' || !m.onboarding ? '' : null);
      }
    },
    /** Build the Lessons page when opened. Use the same titles and order as the callout.
     * @param {NonNullable<Model['onboarding']>} state */
    listLessons(state) {
      putHtml($('#lessonitems'), ORDER.map((key, i) => {
        const status = state.passed.includes(key) ? 'Passed' : state.step === key ? 'In progress' : 'Not started';
        const title = esc(LESSON_COPY[key].name);
        return `<div class="set"><label for="start-${key}">${i + 1}. ${title}<small>${status}</small></label>
          <button type="button" id="start-${key}" data-start-lesson="${key}" class="ui-button" data-variant="secondary" aria-label="Start ${title}">Start</button></div>`;
      }).join(''));
    },
    /** Show a screen of the flow, or none. @param {Screen} s */
    show(s) { screen = s; },
    /** The screen shown. @returns {Screen} */
    screen() { return screen; },
    /** The input the hints are for, detected or selected on the welcome. @param {LessonDevice} d */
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
    /** @param {boolean} hint */
    skipHint(hint) { putAttr(call?.querySelector('.obescape') ?? null, 'hidden', hint ? null : ''); },
    /** @param {number[] | null} cue */
    markStop(cue) {
      marker?.remove(); marker = null;
      lastStop = cue ? { x:cue[0], y:cue[1], until:performance.now()+4000 } : null;
    },
    /** @param {(pick:SetupPick, dir:1 | -1) => number} step */
    setLengthStep(step) { lengthStep = step; },
    /** What the setup shelf shows picked. @param {SetupPick} p */
    setPick(p) { pick = { ...p }; },
    /** @returns {SetupPick} */
    pick() { return { ...pick }; },
  };
}
/** @typedef {ReturnType<typeof createOnboardingView>} OnboardingView */
