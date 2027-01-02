// The phone's photo page (docs/mobile-full-bleed.md section 11): the table fills the screen, the live line at the top says
// what is happening and opens the chat, and what there is to do lies in a panel at the foot or beside the ball it is
// about. Drawn when something changes; only a plan being watched moves per frame. The short bars are liquid glass (pageglass.js).

import { ballName, ballPicture } from './ballpicture.js';
import { drawIcon, icons } from './icons.js';
import { createPageGlass } from './pageglass.js';
import { createShot } from './photoshot.js';
import { createPlanTable, createPlanWords, createTalk } from './planview.js';
import { NAME, headline, notOnText, shortText } from './playtext.js';
import { playsText } from './plays.js';
import { SETS, el } from './scene.js';

/** @typedef {import('../app/photoflow.js').FlowModel} FlowModel */
/** @typedef {import('./playtext.js').Line} Line */
/** chat: the talk about the plays; can: whether this page can ask Claude; step: the name of the reading step under way. @typedef {{ flow: FlowModel, chat: import('../app/playchat.js').ChatModel, can: boolean, step: string }} PageModel */

const count = (/** @type {number} */ n) => `${n} ball${n === 1 ? '' : 's'}`;
const SAID = {
  game: { eight: '8-ball', nine: '9-ball' }, group: { solids: 'You have solids', stripes: 'You have stripes', open: 'Open table' },
  skill: { beginner: 'Beginner', club: 'Club player', strong: 'A player', pro: 'Pro' },
};
const FOULS = ['no fouls', '1 foul in a row', '2 fouls in a row'];
const DOUBT = { same: 'Two balls have this number', unsure: 'Which ball is this?', overlap: 'Is it in the right place?', place: 'Is it in the right place?' };
/** Seconds between two balls appearing on the table while a photo is read. */
const EACH = 0.15;

/** The plans there are to play, the best one first, then the plays asked about in the chat. @param {import('../app/plays.js').Ready} r */
const playable = r => [
  ...r.comparison.strategies.flatMap(s => s.on ? [{ key: /** @type {string} */ (s.strategy), plan: s.plan, asked: false }] : []).sort((a, b) => Number(b.key === r.comparison.recommended) - Number(a.key === r.comparison.recommended)),
  ...r.tried.flatMap(t => t.result.on ? [{ key: t.key, plan: t.result.plan, asked: true }] : []),
];

/** The live line: what is happening, or was last said. @param {PageModel} m @returns {{ wait?: boolean, title: Line, note: Line } | null} */
export function lineText({ flow: { scene, reading, check, plays: p, next }, chat, can, step }) {
  switch (scene) {
    case 'pick': return null;
    case 'read': return { wait: true, title: [step || (reading.seen.length ? 'Put the balls in place' : 'Open the photo')], note: ['It takes about 40 seconds'] };
    case 'ask': return { title: [reading.state === 'failed' ? 'That did not work' : 'One question'], note: [reading.state === 'failed' ? 'See what to do below' : 'Answer it below'] };
    case 'check': {
      const b = check?.selected == null ? null : check.balls[check.selected];
      return { title: [b ? b.doubt ? DOUBT[b.doubt] : `${ballName(b.id)} is picked` : 'Some balls need you'], note: [check?.doubts ? `${check.doubts} of ${check.balls.length} need${check.doubts === 1 ? 's' : ''} you` : 'Drag it, or pick another number'] };
    }
    case 'game': return { title: [`I found ${count(check?.balls.length ?? 0)}`], note: ['Watch it, try it, or see the plans'] };
    case 'work': return { wait: true, title: ['Playing the shots out'], note: [next === 'watch' ? 'Then you can watch it' : next === 'try' ? 'Then you can try it' : 'Half a minute, or a little more'] };
    case 'watch': { const w = p?.watch; if (!w) return null; const says = shortText(w); return { title: says.say, note: says.how }; }
    case 'plan': {
      const asked = chat.entries.findLast(e => e.from === 'you');
      if (chat.phase !== 'idle') return { wait: true, title: ['Claude is answering'], note: [asked?.text ?? ''] };
      if (asked) return { title: [`You asked: ${asked.text}`], note: ['Tap to go on talking'] };
      const now = p?.now, h = now && headline(now.plan);
      return { title: h ? [`${NAME[now.plan.strategy]}, `, { rate: h.rate }] : ['No such play here'], note: [can ? 'Ask about this plan' : 'See why'] };
    }
  }
}

/** @param {() => import('./stilltable.js').Finish} finish the game's own ball set, rails and castings */
export function createPhotoPageView(finish) {
  const $ = (/** @type {string} */ s) => /** @type {HTMLElement} */ (document.querySelector(s));
  const stage = $('#pagestage'), root = $('#pagetable'), { still, draw, pocket } = createPlanTable(root, stage, finish), { write, writePlan } = createPlanWords(pocket);
  const talk = createTalk($('#pagetalk'), write), shot = createShot($('#pagephoto')), pop = $('#pagepop'), line = $('#pageline');
  const glass = createPageGlass(root, stage, [$('#pageback'), line, $('#pagefoot')]);
  /** @type {HTMLElement[]} */ const marks = [];
  $('#pageline .talkicon').append(drawIcon(icons.ask));
  const set = () => SETS[finish().set];
  /** What each part was last written for: it is written again only when that changes, and the button in use keeps the focus. @type {Map<HTMLElement, string>} */ const written = new Map();
  const put = (/** @type {HTMLElement} */ at, /** @type {string} */ key, /** @type {() => void} */ build) => {
    if (written.get(at) === key) return; written.set(at, key);
    const had = at.contains(document.activeElement) ? /** @type {HTMLElement} */ (document.activeElement).dataset.do : null;
    at.replaceChildren(); build(); if (had) /** @type {HTMLElement | null} */ (at.querySelector(`[data-do="${had}"]`))?.focus();
  };
  /** @param {HTMLElement} into @param {string} act what a press does (src/input/photopage.js) @param {string} name @param {{ variant?: string, icon?: keyof typeof icons, bare?: boolean, off?: boolean }} [how] bare: the icon alone */
  const button = (into, act, name, { variant = 'secondary', icon, bare = false, off = false } = {}) => {
    const b = /** @type {HTMLButtonElement} */ (el('ui-button', into, 'button')); b.type = 'button'; b.dataset.variant = variant; b.dataset.do = act; b.disabled = off;
    if (icon) b.append(drawIcon(icons[icon])); if (bare) b.setAttribute('aria-label', name); else el('', b, 'span').textContent = name;
    return b;
  };
  const row = (/** @type {HTMLElement} */ into, cls = 'pagerow') => el(cls, into);
  const say = (/** @type {HTMLElement} */ into, /** @type {string} */ words, cls = '') => { el(cls, into, 'p').textContent = words; };

  const picture = (/** @type {HTMLElement} */ into, /** @type {number} */ id, /** @type {number | undefined} */ on) => { const b = button(into, `name:${id}`, ballName(id), { bare: true, variant: 'icon' }); b.append(ballPicture(id, set(), 36)); if (on != null) b.setAttribute('aria-pressed', String(id === on)); };
  /** @param {HTMLElement} into @param {FlowModel} f */
  const choices = (into, { check, likely }) => {
    const b = check?.selected == null ? null : check.balls[check.selected]; if (!b) return;
    const at = row(into, 'pagepicks'), placed = b.doubt === 'overlap' || b.doubt === 'place';
    if (placed) button(at, 'fix:right', 'It’s right', { variant: 'primary' }); else for (const id of likely) picture(at, id, undefined);
    button(at, 'open:balls', 'More about this ball', { bare: true, variant: 'icon', icon: 'more' });
  };
  const actions = (/** @type {HTMLElement} */ into, off = false) => {
    const at = row(into, 'pagethree');
    button(at, 'act:watch', 'Watch it', { variant: 'primary', icon: 'replay', off }); button(at, 'act:try', 'Try it', { icon: 'stepShot', off }); button(at, 'act:plans', 'Plans', { icon: 'stepRepeat', off });
  };
  /** @param {HTMLElement} into @param {FlowModel} f */
  const questions = (into, { plays: p, fields, check }) => {
    if (!p || p.phase === 'failed' || !p.games.length) say(into, p ? playsText(p) : 'Add at least one ball to shoot at.');
    if (p?.cueMissing) say(into, 'There is no cue ball on the table, so it is in hand.');
    const a = p?.answers, at = row(into, 'pagechips'); if (!a) return;
    /** @param {number} n */ const fouls = n => FOULS[n];
    const says = { size: check && `${check.size.replace('ft', ' ft')} table`, game: a.game && SAID.game[a.game], group: a.group && SAID.group[a.group], skill: a.skill && SAID.skill[a.skill], hand: a.inHand ? 'Cue ball in hand' : 'Cue ball where it lies', mine: `You: ${fouls(a.fouls[0])}`, theirs: `They: ${fouls(a.fouls[1])}` };
    for (const f of fields) button(at, `change:${f}`, says[f] ?? '', { variant: 'quiet' });
  };

  /** The panel at the foot. @param {PageModel} m */
  function foot({ flow: f }) {
    const at = $('#pagefoot'), { scene, sheet, reading: r, check: c, plays: p } = f, title = (/** @type {string} */ s) => { el('', at, 'h2').textContent = s; };
    const key = JSON.stringify([scene, sheet, r.state, r.text, c?.size, c?.balls.length, c?.selected, c?.missing, c?.canUndo, c?.balls.map(b => b.doubt), p?.phase, p?.answers, p?.ready?.shown, p?.ready?.tried.length, still.rotated(), finish().set]);
    put(at, key, () => {
      at.dataset.kind = scene === 'read' || scene === 'work' || sheet === 'photo' || scene === 'check' && sheet !== 'balls' ? 'bare' : scene === 'plan' && sheet !== 'plans' ? 'bar' : 'panel';
      if (sheet === 'photo') { button(row(at), 'open:photo', 'Back to the table'); return; }
      if (sheet === 'balls' && c) {
        const b = c.selected == null ? null : c.balls[c.selected]; if (!b) return;
        title(ballName(b.id)); const all = row(at, 'pageballs'); for (let id = 0; id < 16; id++) picture(all, id, b.id);
        const more = row(at); button(more, 'fix:right', 'It’s right', { off: b.doubt === 'same' }); button(more, 'fix:remove', 'Remove'); button(more, 'open:balls', 'Close', { bare: true, variant: 'icon', icon: 'close' });
        return;
      }
      switch (scene) {
        case 'pick': { title('Read a table photo'); say(at, 'Get four pockets and every ball in the picture. 7, 8 and 9 ft tables all work.'); const b = row(at); button(b, 'photo:take', 'Take a photo', { variant: 'primary' }); button(b, 'photo:choose', 'Choose one'); say(at, 'The photo goes to Claude, made by Anthropic, to be read. In the Claude app that is your own account, which may ask you first. Pool Hall does not keep the photo.', 'note'); break; }
        case 'read': button(row(at), 'cancel', 'Cancel'); break;
        case 'ask': {
          say(at, r.text); const b = row(at);
          if (r.state === 'more') { button(b, 'answer:no', 'No, go on', { variant: 'primary' }); button(b, 'answer:yes', 'Yes, I’ll add one'); break; }
          if (r.state === 'size') for (const s of /** @type {const} */ (['7', '8', '9'])) button(b, `size:${s}ft`, `${s} ft`, { variant: 'primary' });
          if (r.retry) button(b, 'retry', 'Try again', { variant: 'primary' });
          button(b, 'photo:choose', 'Choose another photo'); break;
        }
        case 'check': { const b = row(at); if (c?.selected == null) button(b, 'fix:next', 'Show me the next one', { variant: 'primary' }); if (c?.canUndo) button(b, 'fix:undo', 'Undo'); break; }
        case 'game': {
          title('Is this your game?'); questions(at, f); if (f.fields.length) say(at, 'Tap an answer to change it. Drag a ball to move it.', 'note');
          actions(at, !p?.games.length); const b = row(at); button(b, 'fix:add', 'Add a ball', { variant: 'quiet', off: !c?.missing.length }); if (c?.canUndo) button(b, 'fix:undo', 'Undo', { variant: 'quiet' }); if (shotOn) button(b, 'open:photo', 'Photo', { variant: 'quiet' }); break;
        }
        case 'work': button(row(at), 'ask', 'Cancel'); break;
        case 'plan': if (sheet === 'plans') plans(at, f); else actions(at); break;
        case 'watch': {
          const film = p?.watch?.film, r = p?.ready; if (!film || !r) return;
          const plans = playable(r); if (plans.length > 1) { const to = row(at, 'filmplans'); for (const one of plans) { const b = button(to, `show:${one.key}`, NAME[one.plan.strategy]); b.setAttribute('aria-pressed', String(one.key === r.shown)); write(el('playfig', b, 'span'), [{ rate: headline(one.plan).rate }]); } to.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
          const strip = row(at, 'filmcuts');
          film.cuts.forEach((c, i) => { const b = button(strip, `cut:${i}`, `${c.reply ? 'Their reply' : `Shot ${i + 1}`}${c.ball == null ? '' : `, ${ballName(c.ball)}`}`, { bare: true }); b.style.flexGrow = String(c.long); b.toggleAttribute('data-reply', c.reply); if (c.ball != null) b.append(ballPicture(c.ball, set(), 24)); });
          const bar = /** @type {HTMLInputElement} */ (el('ui-slider ui-spatial', at, 'input')); bar.id = 'pagefilm'; bar.type = 'range'; bar.dataset.variant = 'scrub'; bar.min = '0'; bar.max = film.long.toFixed(2); bar.step = '0.01'; bar.setAttribute('aria-label', 'Place in the film');
          const b = row(at, 'pagerow filmrow'); button(b, 'film:hold', 'Pause', { variant: 'primary' }); button(b, 'film:slow', '½ speed'); button(b, 'act:try', 'Try it'); button(b, 'film:end', 'Stop watching', { bare: true, variant: 'icon', icon: 'close' }); break;
        }
      }
    });
  }
  /** The plans to switch between: each strategy, and the plays asked about in the chat. @param {HTMLElement} at @param {FlowModel} f */
  function plans(at, { plays: p }) {
    const r = p?.ready; if (!r) return; el('', at, 'h2').textContent = 'Plans';
    const best = r.comparison.recommended, one = (/** @type {string} */ key, /** @type {string} */ name, /** @type {import('../contracts').PlayPlan} */ plan) => {
      const b = button(at, `show:${key}`, '', { variant: 'quiet' }), h = headline(plan), text = /** @type {HTMLElement} */ (b.lastElementChild); b.classList.add('pageplan'); b.setAttribute('aria-pressed', String(key === r.shown));
      if (plan.stroke.ball != null) b.prepend(ballPicture(plan.stroke.ball, set(), 32)); el('', text, 'b').textContent = name; el('', text, 'small').textContent = (key === best ? 'Best. ' : '') + h.label; write(el('playfig', b, 'span'), [{ rate: h.rate }]);
    };
    for (const { key, plan, asked } of playable(r)) one(key, asked ? `You asked: ${NAME[plan.strategy].toLowerCase()}` : NAME[plan.strategy], plan);
    for (const s of r.comparison.strategies) if (!s.on) write(el('note', at, 'p'), [`${NAME[s.strategy]}: `, ...notOnText(s)]);
    actions(at); button(row(at), 'ask', 'Change the balls or the game', { variant: 'quiet' });
  }

  /** The conversation: the same steps, questions and answers as on the table, then the plan and the talk about it. @param {PageModel} m */
  function chat({ flow: f, chat: c, can }) {
    const { scene, check, named, plays: p } = f, at = $('#pagesaid'), ready = p?.ready ?? null, open = f.sheet === 'chat', log = $('#pagelog'), before = log.scrollHeight;
    $('#pagechat').hidden = !open; if (!open) return;
    $('#pagehow').hidden = !shotOn && scene !== 'read';
    put(at, JSON.stringify([scene, f.reading.text, check?.size, check?.balls, check?.selected, named, p?.phase, p?.answers, ready?.shown, ready?.tried.length, f.tried, still.rotated(), finish().set]), () => {
      if (scene === 'pick' || scene === 'ask' || scene === 'read') { say(at, f.reading.text); return; }
      say(at, `I found ${count(check?.balls.length ?? 0)}.`);
      if (named.length) { const mine = el('pagemine', at); mine.setAttribute('aria-label', `You said: ${named.map(ballName).join(', ')}`); mine.setAttribute('role', 'img'); for (const id of named) mine.append(ballPicture(id, set(), 32)); }
      const b = check?.selected == null ? null : check.balls[check.selected];
      if (scene === 'check') { if (b?.doubt) say(at, DOUBT[b.doubt]); choices(at, f); if (!b) button(row(at), 'fix:next', 'Show me the next one'); }
      if (scene === 'game') { say(at, 'Is this your game?'); questions(at, f); }
      if (scene === 'work') say(at, playsText(/** @type {NonNullable<typeof p>} */ (p)));
      if (ready && p) writePlan(el('pageplantext', at), ready, p.now);
      if (f.tried) say(at, `Your try: ${f.tried}`);
      if (scene === 'game' || ready) actions(at, !p?.games.length);
    });
    $('#pagetalk').hidden = !ready; if (ready) talk.render(c, ready);
    $('#pagestart').hidden = !ready || !can || c.entries.length > 0; $('#pageform').hidden = !can;
    const box = /** @type {HTMLInputElement} */ ($('#pagebox')), go = /** @type {HTMLButtonElement} */ ($('#pagego')); box.disabled = go.disabled = !ready; box.placeholder = ready ? 'What if I play safe?' : 'Ask once the plans are ready'; go.textContent = c.phase === 'idle' ? 'Ask' : 'Stop';
    if (log.scrollHeight !== before && (scene === 'check' || scene === 'game')) log.scrollTop = log.scrollHeight;
  }

  /** The balls to choose from, beside the one in doubt and never over it. @param {FlowModel} f */
  function beside(f) {
    const i = f.check?.selected, show = f.scene === 'check' && !f.sheet && i != null; pop.hidden = !show; if (!show) return;
    put(pop, JSON.stringify([i, f.likely, f.check?.balls[i].doubt, finish().set]), () => choices(pop, f));
    const box = stage.getBoundingClientRect(), b = marks[i].getBoundingClientRect(), x = b.left + b.width/2 - box.left, w = pop.offsetWidth, h = pop.offsetHeight, gap = 8, over = b.top - box.top - gap - h;
    pop.style.transform = `translate(${Math.max(gap, Math.min(box.width - w - gap, x - w/2))}px,${over > line.getBoundingClientRect().bottom - box.top + gap ? over : b.bottom - box.top + gap}px)`;
  }

  /** Where the film is: moved every frame, so only what changed is written, and in place, as a bar made anew would drop the finger dragging it. @param {import('../app/playwatch.js').WatchModel | null | undefined} w */
  function film(w) {
    const bar = /** @type {HTMLInputElement | null} */ (document.querySelector('#pagefilm')); if (!bar || !w?.film) return;
    const { t, cuts } = w.film, says = `Shot ${w.step + 1} of ${w.of}, ${Math.floor(t)} seconds`; bar.value = t.toFixed(2);
    const hold = $('[data-do="film:hold"] span'), slow = $('[data-do="film:slow"]'), name = w.film.paused ? 'Play' : 'Pause'; if (hold.textContent !== name) hold.textContent = name; slow.setAttribute('aria-pressed', String(w.film.half));
    if (bar.getAttribute('aria-valuetext') === says) return; bar.setAttribute('aria-valuetext', says);
    cuts.forEach((_, i) => $(`[data-do="cut:${i}"]`).setAttribute('aria-pressed', String(i === w.step)));
  }

  let step = -1, shotOn = false, revealed = 0, waited = 0, seen = 0;
  /** @type {PageModel | null} */ let last = null;
  const view = {
    /** The table to draw, and the photo it is read from. @param {import('./stilltable.js').Bed} bed @param {import('./photoshot.js').Shot | null} photo */
    use(bed, photo) {
      still.use(bed, matchMedia('(orientation:portrait)').matches || undefined); shot.use(photo); shotOn = !!photo; $('#pagephoto').hidden = true; const small = /** @type {HTMLCanvasElement} */ ($('#pagethumb')); small.hidden = !photo;
      if (photo) { const { canvas, w, crop: c } = photo, k = canvas.width/w; small.height = Math.round(small.width*c.h/c.w); small.getContext('2d')?.drawImage(canvas, c.x*k, c.y*k, c.w*k, c.h*k, 0, 0, small.width, small.height); }
    },
    toWorld: still.toWorld, scale: still.scale, rotated: still.rotated, pocket,
    enlarge: shot.enlarge,
    /** @param {PageModel} m */
    render(m) {
      last = m; const { flow: f } = m, { scene, check, sheet } = f, balls = check ? check.balls : f.reading.seen.slice(0, revealed), dlg = $('#photopage');
      seen = f.reading.seen.length; if (scene !== 'read') revealed = 0;
      dlg.dataset.scene = scene; dlg.dataset.sheet = sheet ?? '';
      foot(m); stage.style.bottom = scene === 'watch' ? `${dlg.clientHeight - $('#pagefoot').offsetTop}px` : '';   // a shot played under the panel would go unseen
      const on = scene === 'plan' || scene === 'watch' ? f.plays : null;
      draw(on ?? { layout: { checked: true, size: '9ft', balls: [...balls] }, watch: null }, on && !on.watch ? on.now?.shot ?? null : null);
      const at = still.fit(), marked = scene === 'check' || scene === 'game' ? balls : [];
      if (at) marked.forEach((b, i) => {
        const e = marks[i] ??= el('layoutmark', undefined, 'button'); if (e.parentElement !== root) root.append(e);
        const doubt = check?.balls[i].doubt ?? ''; e.setAttribute('type', 'button'); e.dataset.i = String(i); e.dataset.doubt = doubt;
        e.setAttribute('aria-pressed', String(i === check?.selected)); e.setAttribute('aria-label', ballName(b.id) + (doubt ? ', needs a look' : '')); e.style.transform = `translate(${at.map.X(b.x)}px,${at.map.Y(b.y)}px)`;
      });
      for (const e of marks.splice(marked.length)) e.remove();
      const says = lineText(m); line.hidden = !says; line.setAttribute('aria-expanded', String(sheet === 'chat'));
      if (says) {
        line.toggleAttribute('data-wait', !!says.wait);
        put($('#pagenow'), JSON.stringify([says, still.rotated()]), () => { write(el('', $('#pagenow'), 'b'), says.title); write(el('', $('#pagenow'), 'small'), says.note); });
        const heard = $('#pagenow b').textContent; if ($('#pagesay').textContent !== heard) $('#pagesay').textContent = heard;
      }
      $('#pagephoto').hidden = sheet !== 'photo'; if (sheet === 'photo' && check) shot.render(check);
      chat(m); beside(f); film(f.plays?.watch); glass.sync(scene !== 'watch' && sheet !== 'photo');
    },
    /** While a photo is read its balls come one by one; a plan being watched moves. @param {number} dt @param {import('../app/plays.js').PlaysModel | null} moved */
    frame(dt, moved) {
      if (moved) { if (moved.watch?.step !== step) { step = moved.watch?.step ?? -1; if (last) view.render(last); } draw(moved, null); film(moved.watch); }
      if (last?.flow.scene !== 'read' || revealed >= seen || (waited += dt) < EACH) return;
      waited = 0; revealed++; view.render(last);
    },
    forget() { last = null; shot.use(null); },
  };
  return view;
}
/** @typedef {ReturnType<typeof createPhotoPageView>} PhotoPageView */
