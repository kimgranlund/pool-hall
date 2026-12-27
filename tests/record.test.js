// Player 1's record: what a shot adds, for whom and against whom, undo and redo, two tabs, and saves that cannot be used.
import { RECORD_DRILLS, RECORD_GAMES, RECORD_KEY, changeOf, createRecord, newRecord, parseRecord } from '../src/app/record.js';
import { noStats } from '../src/rules/match.js';
import { check } from './helpers.js';

const store = () => { const m = new Map(); return { m, getItem(/** @type {string} */ k) { return m.get(k) ?? null; }, setItem(/** @type {string} */ k, /** @type {string} */ v) { m.set(k, v); } }; };
/** A match state with Player 1's stats and any other fields. @param {any} [o] @param {any} [stats] @returns {any} */
const st = (o = {}, stats = {}) => ({ game: 'nine', winner: null, race: 5, run: 0, drill: null, players: [{ racks: 0, stats: { ...noStats(), ...stats } }, { racks: 0, stats: noStats() }], ...o });
/** That state with `w` the winner on `racks` racks. @param {0 | 1} w @param {number} racks @param {any} [o] @param {any} [stats] */
const wonBy = (w, racks, o, stats) => { const s = st({ winner: w, ...o }, stats); s.players[w].racks = racks; return s; };
const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) => /** @type {[boolean, string]} */ ([JSON.stringify(a) === JSON.stringify(b), JSON.stringify(a)]);
const book = (/** @type {any} */ storage, o = {}) => createRecord({ storage, opponent: () => 'club', today: () => '2026-12-25', warn: () => {}, ...o });

check('a miss changes nothing', () => same(changeOf(st(), st({}, { shots: 1 }), 0), { add: {}, high: {} }));
check('a pot carries the visit\'s run, not the match\'s best', () => same(changeOf(st({ run: 2 }, { pots: 9, bestRun: 6 }), st({ run: 3 }, { pots: 10, bestRun: 6 }), 0), { add: {}, high: { bestRun: 3 } }));
check('the other player\'s shot is not Player 1\'s run', () => same(changeOf(st({ run: 2 }), st({ run: 3 }), 1), { add: {}, high: {} }));
check('a rack won, the last ball in the run, and the break and run', () => same(changeOf(st({ run: 8 }, { pots: 8 }), wonBy(0, 1, {}, { pots: 9, breakAndRuns: 1 }), 0), { add: { won: 1, breakAndRuns: 1 }, high: { bestRun: 9 } }));
check('the rack that wins the race wins the match too; a race to 1 is no match', () =>
  [changeOf(st(), wonBy(0, 5), 0).add.matchesWon === 1 && changeOf(st(), wonBy(1, 5), 1).add.matchesLost === 1 && changeOf(st(), wonBy(0, 1, { race: 1 }), 0).add.matchesWon === undefined]);
check('losing on your own shot is a loss', () => same(changeOf(st(), wonBy(1, 1), 0).add, { lost: 1 }));
{
  const drill = (/** @type {string} */ key) => ({ key, score: 7, best: 4 });
  check('a table of the day cleared is not a drill set', () => same(changeOf(st({ game: 'drill', drill: drill('daily') }), st({ game: 'drill', winner: 0, drill: drill('daily') }), 0), { add: {}, high: {} }));
  check('a finished drill set counts; an unfinished one and a lesson do not', () => [
    JSON.stringify(changeOf(st({ game: 'drill', drill: drill('stop') }), st({ game: 'drill', winner: 0, drill: drill('stop') }), 0)) === JSON.stringify({ add: { sets: 1 }, high: { score: 7, best: 4 } })
    && !Object.keys(changeOf(st({ game: 'drill' }), st({ game: 'drill', drill: drill('stop') }), 0).add).length
    && !Object.keys(changeOf(st({ game: 'drill' }), st({ game: 'drill', winner: 0, drill: drill('lesson-aim') }), 0).add).length]);
}

const win = { before: st({ run: 3 }), after: wonBy(0, 1, {}, { pots: 1 }), shooter: /** @type {const} */ (0) };
{
  const s = store(); let who = /** @type {any} */ ('club'); const b = book(s, { opponent: () => who });
  check('nothing is written until something counts', () => { b.shot(1, { before: st(), after: st(), shooter: 0 }); return [!s.m.has(RECORD_KEY)]; });
  b.shot(2, win); who = 'pro'; b.shot(3, win);
  check('wins go to the opponent faced, with the day the record began', () => { const r = b.read(); return [r.games.club?.nine?.won === 1 && r.games.pro?.nine?.won === 1 && r.games.club.nine.bestRun === 4 && r.since === '2026-12-25' && r.saved]; });
  check('a new visit reads it back', () => [book(s).read().games.pro?.nine?.won === 1]);
  b.undo(3); b.undo(3);
  check('undo takes the win and the best run back, once', () => { const l = b.read().games.pro?.nine; return [l?.won === 0 && l.bestRun === 0, JSON.stringify(l)]; });
  who = 'strong'; b.redo(3);
  check('redo gives them back to the same opponent', () => { const r = b.read(); return [r.games.pro?.nine?.won === 1 && r.games.pro.nine.bestRun === 4 && !r.games.strong]; });
}
{
  const s = store(), a = book(s), b = book(s);
  a.shot(1, win); b.shot(1, win);
  check('two tabs add up', () => [a.read().games.club?.nine?.won === 2]);
  b.shot(2, { before: st({ run: 6 }), after: st({ run: 7 }, { pots: 1 }), shooter: 0 }); a.undo(1);
  check('undo in one tab leaves the other tab\'s higher best run', () => { const l = a.read().games.club?.nine; return [l?.won === 1 && l.bestRun === 7, JSON.stringify(l)]; });
}
{
  const s = store(); s.setItem(RECORD_KEY, '{"v":9}'); const b = book(s); b.shot(1, win);
  check('a record this build cannot read is kept as a backup', () => [s.getItem(RECORD_KEY + '.bak') === '{"v":9}' && b.read().games.club?.nine?.won === 1]);
  const t = book({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }); t.shot(1, win);
  check('without storage the record lasts for the visit and says so', () => { const r = t.read(); return [r.games.club?.nine?.won === 1 && !r.saved]; });
  const good = { ...newRecord(), games: { club: { nine: { won: 1, lost: 0, matchesWon: 0, matchesLost: 0, bestRun: 2, breakAndRuns: 0 } } } };
  check('a game no longer played is dropped; a damaged line refuses the whole', () => [
    parseRecord(JSON.stringify({ ...good, games: { ...good.games, pro: { snooker: {} } } }))?.games.club?.nine?.won === 1
    && parseRecord(JSON.stringify(good).replace('"won":1', '"won":-1')) === null && parseRecord('{') === null]);
  check('six games and three drills are kept', () => [RECORD_GAMES.length === 6 && RECORD_DRILLS.join() === 'stop,cut,lineup', RECORD_DRILLS.join()]);
}
