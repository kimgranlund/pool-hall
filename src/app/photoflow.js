// The phone's photo page, from a photo to its plays on one table (docs/mobile-full-bleed.md section 11): which part of
// the way the player is on, the balls to choose from, the answers kept from last time, and an action asked for before the
// plays are worked out. It draws nothing; the reading, the balls and the plays keep their own state.

/** @typedef {import('./photolayout.js').LayoutCheck} LayoutCheck */
/** @typedef {import('./photolayout.js').LayoutModel} LayoutModel */
/** @typedef {import('./plays.js').Answers} Answers */
/** @typedef {import('./plays.js').PlaysModel} PlaysModel */
/** pick: choose a photo; read; ask: the reading asks something or failed; check: a ball needs a look or is picked; game: what
 *  the photo cannot show; work: comparing; plan; watch. @typedef {'pick' | 'read' | 'ask' | 'check' | 'game' | 'work' | 'plan' | 'watch'} Scene */
/** What is open over the table. @typedef {'chat' | 'plans' | 'balls' | 'photo' | null} Sheet */
/** @typedef {'watch' | 'try' | 'plans'} Action */
/** @typedef {'size' | 'game' | 'group' | 'skill' | 'hand' | 'mine' | 'theirs'} Field */
/** likely: the balls the picked one may be, itself first; named: those the player has named; next: an action that waits for the plays.
 * @typedef {{ scene: Scene, sheet: Sheet, reading: import('./photoreading.js').ReadingModel, check: LayoutModel | null, likely: number[], named: readonly number[], tried: string | null,
 *   fields: Field[], plays: PlaysModel | null, next: Action | null }} FlowModel */

export const ANSWERS_KEY = 'poolhall.photo';
/** What each answer can be, in the order a tap goes through them. */
const CHOICES = /** @type {const} */ ({ game: ['nine', 'eight'], group: ['solids', 'stripes', 'open'], skill: ['beginner', 'club', 'strong', 'pro'] });
/** Before the first time. Shown under a question, so a player sees them and can change them. */
const FIRST = /** @type {const} */ ({ game: 'nine', group: 'open', skill: 'club' });
/** Balls whose colours are taken for each other in a photo, as solids. @type {Readonly<Record<number, number>>} */
const ALIKE = { 1: 5, 2: 4, 3: 7, 4: 2, 5: 3, 6: 2, 7: 3, 8: 4 };
const MOST = 3;

/** The balls the one at `i` may be: as read, the same colour solid or striped, then the colour nearest to it. One that another, undoubted ball has is left out. @param {LayoutModel['balls']} balls @param {number} i @param {readonly number[]} [named] */
export function likelyBalls(balls, i, named = []) {
  const { id, doubt } = balls[i], striped = id > 8, plain = striped ? id - 8 : id;
  const alike = !id ? [] : [id === 8 ? 0 : striped ? plain : id + 8, ALIKE[plain] + (striped ? 8 : 0), ALIKE[plain] + (striped ? 0 : 8)].filter(n => n >= 1 && n <= 15);
  const taken = new Set(balls.filter((b, k) => k !== i && (!b.doubt || named.includes(b.id))).map(b => b.id));
  return [...new Set([id, ...alike])].filter(n => n === id ? !(doubt === 'same' && taken.has(n)) : !taken.has(n)).slice(0, MOST);
}

/**
 * @param {{ reading: import('./photoreading.js').PhotoReading, plays: import('./plays.js').Plays, storage?: Pick<Storage, 'getItem' | 'setItem'> | null, changed: () => void, tryIt: () => void }} ports
 *   tryIt: put the plan shown on the photo's own table
 */
export function createPhotoFlow({ reading, plays, storage, changed, tryIt }) {
  /** @type {LayoutCheck | null} */ let check = null;
  /** @type {Sheet} */ let sheet = null;
  /** @type {Action | null} */ let next = null;
  /** Which comparison the action waits for: one stopped ends after the next has begun. */ let turn = 0;
  /** @type {number[]} */ let named = [];
  /** What the coach said last, while the player is away from a try to talk; closing the chat goes back to it. @type {string | null} */ let tried = null;

  const scene = () => {
    if (!check) { const { state } = reading.model(); return state === 'choose' ? 'pick' : state === 'busy' ? 'read' : 'ask'; }
    const m = check.model(); if (m.selected != null || m.doubts) return 'check';
    const p = m.confirmed ? plays.model() : null;
    return p?.phase === 'working' ? 'work' : p?.phase === 'ready' ? p.watch ? 'watch' : 'plan' : 'game';
  };
  const kept = () => {
    /** @type {Record<string, unknown>} */ let was = {}; try { was = JSON.parse(storage?.getItem(ANSWERS_KEY) ?? '{}') ?? {}; } catch { /* unreadable: as the first time */ }
    return /** @type {Pick<Answers, 'game' | 'group' | 'skill'>} */ (Object.fromEntries(Object.entries(CHOICES).map(([k, of]) => [k, /** @type {readonly unknown[]} */ (of).includes(was[k]) ? was[k] : FIRST[/** @type {keyof typeof FIRST} */ (k)]])));
  };
  /** A game the balls leave no choice about is not remembered. */
  const keep = () => { const p = plays.model(), a = p?.answers; if (a) try { storage?.setItem(ANSWERS_KEY, JSON.stringify({ ...kept(), ...Object.fromEntries([...(p.games.length > 1 ? ['game'] : []), 'group', 'skill'].flatMap(k => a[/** @type {'game'} */ (k)] ? [[k, a[/** @type {'game'} */ (k)]]] : [])) })); } catch { /* storage refused: for this visit only */ } };
  /** Once no ball is in doubt or picked, the plays take the layout as it stands. */
  const settle = () => {
    if (check && scene() !== 'check' && !check.model().confirmed) { const l = check.confirm(); if (l) plays.open(l); }
    changed();
  };
  const moveOn = () => { if (check && !check.next()) check.select(null); sheet = null; settle(); };
  /** @param {Action} a */
  const run = a => {
    next = null; sheet = null; tried = null;
    if (a === 'watch') plays.film(); else if (a === 'try') tryIt(); else sheet = 'plans';
    changed();
  };
  /** The answers this layout leaves to give. @param {PlaysModel} p @returns {Field[]} */
  const fields = p => !p.games.length ? ['size'] : ['size', ...(p.games.length > 1 ? /** @type {const} */ (['game']) : []), ...(p.answers.game === 'eight' ? /** @type {const} */ (['group']) : []), 'skill',
    ...(p.cueMissing ? [] : /** @type {const} */ (['hand'])), ...(p.answers.game === 'nine' ? /** @type {const} */ (['mine', 'theirs']) : [])];

  return {
    /** Choose a photo to read. */
    begin() { check = null; sheet = next = null; named = []; reading.begin(true); },
    /** The balls to look over. @param {LayoutCheck} c */
    open(c) { check = c; sheet = next = null; named = []; plays.ask(); plays.answer({ ...kept(), inHand: false, fouls: [0, 0] }); if (c.model().selected == null) c.next(); settle(); },
    /** Back on the page after a try: at the plans, the film, or the chat, which holds what the coach said. @param {Action | 'chat'} [to] @param {string} [said] */
    back(to = 'plans', said) { sheet = to === 'chat' ? 'chat' : 'plans'; tried = said ?? null; void plays.compare(); if (to === 'watch') run('watch'); else changed(); },
    /** The balls, while they may be picked and moved. */
    balls: () => { const s = scene(); return s === 'check' || s === 'game' ? check : null; },
    settle,
    /** The picked ball is this one. @param {number} id */
    name(id) {
      const m = check?.model(); if (!check || m?.selected == null) return;
      const b = m.balls[m.selected], twin = m.balls.findIndex((o, k) => k !== m.selected && o.id === id);
      named = [...named.filter(n => n !== id), id];
      if (id !== b.id) check.label(id); else if (b.doubt === 'same') { check.select(twin); sheet = null; changed(); return; } else check.approve();
      moveOn();
    },
    /** @param {'right' | 'remove' | 'undo' | 'add' | 'next'} how */
    fix(how) {
      if (!check) return;
      if (how === 'right') { check.approve(); moveOn(); return; }
      if (how === 'next') check.next(); else if (how === 'undo') check.undo(); else check[how]();
      if (how !== 'add') sheet = null;
      settle();
    },
    /** The next choice for an answer. @param {Field} f */
    change(f) {
      const p = plays.model(), a = p?.answers; if (!p || !a) return;
      if (f === 'size') { if (!check) return; check.size(); check.next(); settle(); return; }
      const more = (/** @type {number} */ n) => (n + 1) % 3;
      if (f === 'hand') plays.answer({ inHand: !a.inHand }); else if (f === 'mine') plays.answer({ fouls: [more(a.fouls[0]), a.fouls[1]] }); else if (f === 'theirs') plays.answer({ fouls: [a.fouls[0], more(a.fouls[1])] });
      else { const of = /** @type {readonly string[]} */ (CHOICES[f]); plays.answer({ [f]: of[(of.indexOf(String(a[f])) + 1) % of.length] }); keep(); }
      changed();
    },
    /** Watch it, Try it or Plans: now, or once the plays are worked out. @param {Action} a */
    act(a) {
      const p = plays.model(); if (!p) return;
      if (p.phase === 'ready') { run(a); return; }
      next = a; keep(); sheet = null;
      if (p.phase === 'working') { changed(); return; }
      const mine = ++turn; void plays.compare().then(ok => { if (mine !== turn) return; if (ok && next) run(next); else { next = null; changed(); } });
      changed();
    },
    /** A plan by its key, a strategy's or a what-if's; while a film is on, that plan's film from its first shot. @param {string} k */
    show(k) { const on = !!plays.model()?.watch; plays.show(k); if (on) plays.film(); sheet = tried = null; changed(); },
    /** Back to what the photo cannot show and to the balls; it stops a comparison under way. */
    ask() { next = null; sheet = tried = null; plays.ask(); changed(); },
    /** @param {Sheet} s */
    toggle(s) { if (s === 'chat' && sheet === s && tried) { run('try'); return; } sheet = sheet === s ? null : s; changed(); },
    end() { check = null; sheet = next = tried = null; plays.ask(); reading.end(); },
    /** @returns {FlowModel} */
    model() {
      const m = check?.model() ?? null, p = m?.confirmed ? plays.model() : null;
      return { scene: scene(), sheet, reading: reading.model(), check: m, likely: m?.selected != null ? likelyBalls(m.balls, m.selected, named) : [], named, tried, fields: p ? fields(p) : [], plays: p, next };
    },
  };
}
/** @typedef {ReturnType<typeof createPhotoFlow>} PhotoFlow */
