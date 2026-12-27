// The table of the day in the app: the first try counts and cannot be undone or started again, its result stays, everyone
// gets the same pockets and cloth, and the day link and the text to share.
import { createController } from '../src/app/controller.js';
import { DAILY_KEY, KEEP_TRIES, createDaily, dayLink, dayOfLink, localDay, parseDaily, shareText } from '../src/app/daily.js';
import { GAME_VERSION, parseGame } from '../src/app/savedgame.js';
import { must, playOut } from './builders.js';
import { check } from './helpers.js';

/** @typedef {import('../src/app/controller.js').Controller} Controller */
const DAY = '2026-12-27', URL = 'https://example.test/';
const store = () => { const m = new Map(); return { m, getItem(/** @type {string} */ k) { return m.get(k) ?? null; }, setItem(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); } }; };
const book = (/** @type {any} */ storage, today = () => DAY) => createDaily({ storage, url: URL, today, warn: () => {} });
const table = (/** @type {any} */ s, o = {}) => createController({ game: 'nine', seed: 3, daily: book(s), ...o });
const play = (/** @type {Controller} */ c, /** @type {string | undefined} */ day = undefined) => c.newGame('drill', undefined, { drill: 'daily', day });
const lie = (/** @type {Controller} */ c) => JSON.stringify(c.model().balls.map(b => [b.id, b.x, b.y, b.on]));
const drill = (/** @type {Controller} */ c) => must(c.model().match.drill);
const today = (/** @type {Controller} */ c) => must(c.model().daily);
/** A soft stroke that pots nothing: the visit ends. @param {Controller} c */
const miss = c => { c.setAim(Math.PI); c.setPower(0.05); if (!c.fire()) throw new Error('refused'); playOut(c); };
/** Leave one ball at the corner and pot it. @param {Controller} c */
function clear(c) {
  const s = c.snapshot(), { L, W } = c.model().params;
  c.restore({ ...s, balls: s.balls.map(b => b.id === 0 ? { ...b, x: L - 0.5, y: W - 0.5 } : b.id === 9 ? { ...b, x: L - 0.15, y: W - 0.15 } : { ...b, on: false, pocket: 0 }) });
  c.setAim(Math.PI/4); c.setTip(0, -0.3); c.setPower(0.5);   // struck low, so the cue ball does not follow it in
  if (!c.fire()) throw new Error('refused'); playOut(c);
  if (c.model().match.winner !== 0) throw new Error(`not cleared: ${c.model().match.msg}`);
}

{
  let now = DAY; const s = store(), c = table(s, { daily: book(s, () => now) });
  check('no day is on another table', () => [today(c).table === null && today(c).today === DAY && today(c).done === null]);
  const before = JSON.stringify(c.snapshot());
  check('a day that is not one is refused and changes nothing, Undo included', () => { let threw = false; try { play(c, '2026-02-30'); } catch { threw = true; } return [threw && JSON.stringify(c.snapshot()) === before && !c.model().canUndo]; });
  play(c);
  const fresh = lie(c);
  check('without a day it is today\'s, and the try counts', () => [drill(c).day === DAY && today(c).table?.counted === true]);
  check('Undo still goes back to the game before it, and Redo returns', () => { const u = c.undo(), g = c.model().match.game; return [u && g === 'nine' && c.redo() && drill(c).day === DAY]; });
  miss(c); const after = lie(c);
  check('a stroke of the first try cannot be undone', () => [!c.model().canUndo && !c.undo() && lie(c) === after && drill(c).tries === 1]);
  now = '2026-12-28'; c.restart();
  check('nor can the try be restarted, and it stays on its day past midnight', () => [lie(c) === after && drill(c).tries === 1 && drill(c).day === DAY && /cannot be restarted/.test(c.model().match.msg)]);
  now = DAY; c.newGame('eight'); play(c);
  check('left for another game, it is taken up where it was', () => [lie(c) === after && drill(c).tries === 1, String(drill(c).tries)]);
  c.undo(); c.undo();
  check('Undo through the game in between comes back to the same table and stops there', () => [lie(c) === after && drill(c).tries === 1 && !c.model().canUndo]);
  play(c, '2026-12-26');
  check('another day is another try', () => [drill(c).day === '2026-12-26' && drill(c).tries === 0 && lie(c) !== fresh]);
  play(c); const d = table(s); play(d);
  check('a new visit takes the try up too', () => [lie(d) === after && drill(d).tries === 1]);

  clear(c);
  const first = must(today(c).done);
  check('the first clear is the result: visits, shots and best run', () => [first.visits === 2 && first.shots === 2 && first.best === 1 && today(c).table?.counted === true, JSON.stringify(first)]);
  check('and can be shared', () => { const t = c.shareDaily(); return [t === `Pool Hall table of the day, December 27, 2026\nCleared in 2 visits: 2 shots, best run 1\n${URL}#day-${DAY}`, String(t)]; });
  check('another day has nothing to share yet', () => [c.shareDaily('2026-12-26') === null]);
  c.nextRack();
  check('playing it again is practice from visit 1, on the same table', () => [lie(c) === fresh && drill(c).tries === 0 && today(c).table?.counted === false]);
  miss(c);
  check('practice can be undone and restarted', () => { const u = c.undo() && drill(c).tries === 0; miss(c); c.restart(); return [u && drill(c).tries === 0 && lie(c) === fresh]; });
  clear(c);
  check('a better practice try leaves the first result', () => [drill(c).tries === 1 && JSON.stringify(today(c).done) === JSON.stringify(first) && today(c).table?.counted === false]);
  clear(d);
  check('so does another tab that finishes later', () => [JSON.stringify(parseDaily(s.m.get(DAILY_KEY))?.results[DAY]) === JSON.stringify(first) && !parseDaily(s.m.get(DAILY_KEY))?.tries[DAY]]);
}

{
  const c = table(store(), { pockets: 'tv', cloth: 'worn' }), eq = () => `${c.model().pockets} ${c.snapshot().cloth}`;
  play(c); const on = eq();
  check('the table of the day has the regulation pockets and default cloth', () => [on === 'regulation t860' && c.model().params.cloth === 't860', on]);
  const saved = parseGame(JSON.stringify({ v: GAME_VERSION, snap: c.snapshot(), level: null, rackXp: 0 })), d = table(store());
  d.restore(must(saved).snap); d.newGame('nine');
  check('the player\'s own come back with the next game, also after a reload', () => { c.newGame('nine'); return [eq() === 'tv worn' && d.model().pockets === 'tv' && d.snapshot().cloth === 'worn', eq()]; });
  c.undo(); const undone = eq(); c.redo();
  check('Undo and Redo between the two carry the right ones', () => [undone === 'regulation t860' && eq() === 'tv worn', `${undone}, ${eq()}`]);
  play(c); c.setPockets('regulation'); c.setCloth('t860'); c.setPockets('tv'); const during = eq(); c.newGame('eight');
  check('a change made meanwhile waits for the next game', () => [during === 'regulation t860' && eq() === 'tv t860', eq()]);
}

check('the day is the player\'s own calendar date', () => [localDay(new Date(2027, 0, 5, 23, 59)) === '2027-01-05' && localDay(new Date(2027, 0, 5, 0, 1)) === '2027-01-05']);
check('a link opens its day, past or tomorrow; a later day or anything else does not', () => [
  dayOfLink(dayLink('2026-12-01'), DAY) === '2026-12-01' && dayOfLink('#day-2027-01-01', '2026-12-31') === '2027-01-01'
  && ['#day-2026-12-29', '#day-2026-02-30', '#day-', '#play', '#shot-2026-12-27', ''].every(h => dayOfLink(h, DAY) === null)]);
check('one visit is not visits', () => [shareText(DAY, { visits: 1, shots: 9, best: 9 }, URL).includes('Cleared in 1 visit: 9 shots, best run 9')]);

{
  const s = store(); s.setItem(DAILY_KEY, '{"v":9}'); const c = table(s); play(c); clear(c);
  check('results this build cannot read are kept as a backup', () => [s.getItem(DAILY_KEY + '.bak') === '{"v":9}' && !!parseDaily(s.getItem(DAILY_KEY))?.results[DAY]]);
  const good = { visits: 3, shots: 12, best: 5 };
  check('a damaged day is dropped alone', () => { const r = parseDaily(JSON.stringify({ v: 1, results: { [DAY]: good, '2026-12-26': { ...good, visits: -1 }, someday: good }, tries: { [DAY]: {} } })); return [Object.keys(r?.results ?? {}).join() === DAY && !Object.keys(r?.tries ?? {}).length]; });
  const no = () => { throw new Error('denied'); }, t = table({ getItem: no, setItem: no }); play(t); miss(t); t.newGame('nine'); play(t);
  const kept = drill(t).tries; clear(t);
  check('without storage the try and the result last for the visit, and it says so', () => [kept === 1 && today(t).done?.visits === 2 && !today(t).saved]);
}
{
  const s = store(), c = table(s);
  for (let i = 1; i <= KEEP_TRIES + 2; i++) { play(c, `2026-12-0${i}`); miss(c); }
  check('only the latest unfinished tries are kept', () => { const k = Object.keys(must(parseDaily(s.getItem(DAILY_KEY))).tries).sort(); return [k.length === KEEP_TRIES && k[0] === '2026-12-03', k.join()]; });
}
check('without a book the drill still plays, and every try is practice', () => { const c = createController({ game: 'nine', seed: 3 }); play(c, DAY); miss(c); return [c.model().daily === null && c.shareDaily() === null && c.undo() && drill(c).tries === 0]; });
