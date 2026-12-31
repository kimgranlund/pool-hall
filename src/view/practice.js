// Guided practice on the full-bleed phone (docs/mobile-full-bleed.md section 11, Trying): the coach's line at the top, what
// there is to do at the foot, the plan's tip on the ring's cue ball and which signs of the ring are set for now. The mark on
// the gauge is ringmiddle.js's; the plan and its rings on the cloth are overlay.js's. Written when something changes, not per frame.

import { drawIcon, icons } from './icons.js';
import { tipWords } from './playtext.js';

/** @typedef {import('../app/practice.js').PracticeModel} PracticeModel */
/** @typedef {import('../app/practice.js').Result} Result */
/** @typedef {{ title: string, note: string }} Said */

const MPH = 2.237, INCH = 0.0254;
/** Tip offset this near the plan's reads as found, in ball radii (as WORTH.english in src/app/practice.js). */
const FOUND = 0.12;

/** What a finished shot did. @param {PracticeModel} p @param {Result} r */
function did({ ball, pot, end }, r) {
  const it = `The ${ball}`, where = r.far == null ? '' : `${Math.round(r.far/INCH)} in away`;
  if (pot && r.potted) {
    const down = r.pocket ? `${it} is down` : `${it} went in another pocket`;
    return down + (r.scratch ? ', and so is the cue ball' : !r.pocket || !end ? '' : r.passed ? ', cue ball in the ring' : `, cue ball ${where}`);
  }
  if (r.scratch) return `${pot ? `${it} stayed up` : 'The safety failed'}, and the cue ball went in`;
  if (pot) return `${it} stayed up${r.foul ? ', and that was a foul' : ''}`;
  if (r.foul) return 'That was a foul';
  if (r.potted) return `${it} went in, which was not the plan`;
  return r.passed ? 'Played safe, both balls in their rings' : `${r.farBall ? it : 'The cue ball'} is ${where}`;
}
/** How each part of it that was off differs from the plan. @param {PracticeModel} p @param {Result} r */
function off({ want }, r) {
  const say = {
    speed: () => `${(Math.abs(r.launch)*MPH).toFixed(1)} mph too ${r.launch > 0 ? 'hard' : 'soft'}`,
    english: () => `the plan has ${tipWords(want)}`,
    aim: () => `aim ${(Math.abs(r.aim)*180/Math.PI).toFixed(2)}° too far ${r.aim > 0 ? 'left' : 'right'}`,
  };
  const all = r.off.map(k => say[k]()).join(', '); return all[0].toUpperCase() + all.slice(1);
}
const STEPS = {
  speed: { title: 'Find the speed', note: 'Aim and english are set' },
  english: { title: 'Speed and english', note: 'Only the aim is set' },
  aim: { title: 'The whole shot', note: 'Nothing is set for you' },
};
/** The coach's line. @param {PracticeModel} p @param {{ a: number, b: number }} tip the player's now @param {'tip' | 'aim' | null} held a sign just pressed that is still set @returns {Said} */
export function coachText(p, tip, held) {
  const { step, result: r, want } = p;
  if (r) return { title: did(p, r), note: r.off.length ? off(p, r) : p.next ? 'Speed, english and aim all right' : 'You played the whole shot yourself' };
  if (held) return { title: held === 'tip' ? 'English is set for now' : 'Aim is set for now', note: 'Press the speed sign and pull' };
  if (step === 'english' && (tip.a || tip.b)) return Math.hypot(tip.a - want.a, tip.b - want.b) < FOUND ? { title: 'That’s the english', note: 'Now find the speed' } : { title: `You have ${tipWords(tip)}`, note: 'Move the tip to the ring' };
  return STEPS[step];
}

export function createPracticeView() {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const text = (/** @type {HTMLElement} */ e, /** @type {string} */ s) => { if (e.textContent !== s) e.textContent = s; };
  $('#practiceline .talkicon').append(drawIcon(icons.ask));
  let drawn = '';
  /** @type {Said} */ let said = { title: '', note: '' };
  return {
    /** @param {import('../app/controller.js').Model} m @param {'tip' | 'aim' | null} held a sign just pressed that is still set */
    render(m, held) {
      const p = m.practice, on = !!p, box = $('#practice');
      if (box.hidden === on) box.hidden = !on;
      if (!p) { if (drawn) { drawn = ''; for (const id of ['ringspin', 'ringleft', 'ringright']) $('#' + id).removeAttribute('aria-disabled'); $('#ringwant').hidden = true; } return; }
      const { a, b } = m.stroke, { title, note } = said = m.mode === 'run' ? said : coachText(p, { a, b }, held);
      const key = [title, note, p.step, p.free.tip, p.free.aim, !!p.result, p.result?.passed].join('|'); if (key === drawn) return; drawn = key;
      text($('#practiceline b'), title); text($('#practiceline small'), note); text($('#practicesay'), `${title}. ${note}.`);
      const next = $('#practicenext'); next.hidden = !(p.result?.passed && p.next); if (p.next) text(next, `Next: add ${p.next}`);
      for (const [id, free] of /** @type {const} */ ([['ringspin', p.free.tip], ['ringleft', p.free.aim], ['ringright', p.free.aim]])) { if (free) $('#' + id).removeAttribute('aria-disabled'); else $('#' + id).setAttribute('aria-disabled', 'true'); }
      const want = $('#ringwant'); want.hidden = p.step !== 'english'; want.style.left = `${50 + p.want.a*50}%`; want.style.top = `${50 - p.want.b*50}%`;
    },
    /** What the line says, for the chat. */ said: () => `${said.title}. ${said.note}.`,
  };
}
/** @typedef {ReturnType<typeof createPracticeView>} PracticeView */
