// The game log: one entry per settled shot, the replay link matched to its shot whether it comes before or after,
// and text that parses back to the shots.
import { readFileSync } from 'node:fs';
import { createGameLog, LOG_MAX } from '../src/app/gamelog.js';
import { check } from './helpers.js';

const match = (/** @type {any} */ o = {}) => ({ game: 'nine', foul: null, msg: '', players: [{ name: 'Player 1' }, { name: 'Player 2' }], ...o });
const settled = (/** @type {[number, number]} */ cue, /** @type {any} */ o = {}) => ({
  seat: 0, cue, before: match(), after: match({ msg: 'Player 2 to shoot.' }),
  record: { brk: false, first: 1, pots: [{ id: 1, pocket: 3 }], scratch: false },
  call: { ball: null, pocket: null, push: false, lowestBefore: 1, legalBefore: [1] },
  stroke: { phi: -Math.PI/2, a: 0.1234, b: -0.25, elevationDeg: 0, V: 2.5 }, ...o });

{
  const log = createGameLog();
  log.attachLink([0.5, 0.6], 'https://x#shot-A');   // the worker's link can arrive first
  const a = log.add(/** @type {any} */ (settled([0.5, 0.6])), { by: 'Player 1' });
  const b = log.add(/** @type {any} */ (settled([0.7, 0.6], { seat: 1, after: match({ foul: 'scratch', msg: 'Scratch.' }) })), { by: 'computer (strong)', plan: { shot: 'safety', value: 0.42 } });
  log.attachLink([0.7, 0.6], 'https://x#shot-B');   // or after the shot settled
  check('a link that came first goes to its shot', () => [a.link === 'https://x#shot-A', String(a.link)]);
  check('a link that came after goes to its shot', () => [b.link === 'https://x#shot-B', String(b.link)]);
  check('the entry: aim in degrees 0 to 360, tip and speed rounded, pots by id, the foul and the rules text after', () =>
    [a.aimDeg === 270 && a.tip[0] === 0.123 && a.speed === 2.5 && a.pots.join() === '1' && b.foul === 'scratch' && b.msg === 'Scratch.', JSON.stringify(a)]);
  check("the computer's plan is kept with its shot", () => [b.plan?.shot === 'safety' && a.plan === undefined, JSON.stringify(b.plan)]);
  const text = log.text({ at: '2026-12-17T19:50:00Z', players: ['Player 1', 'computer (strong)'] });
  const [head, ...rest] = text.split('\n'), json = JSON.parse(rest.join('\n'));
  check('the text: a header line, then JSON with every shot', () => [head.includes('2 shots') && head.includes('Player 1 v computer (strong)') && json.shots.length === 2 && json.shots[1].by === 'computer (strong)', head]);
  check('one shot a line, so a long log reads and diffs line by line', () => [text.split('\n').filter(l => l.startsWith('  {')).length === 2, '']);
}
{
  const log = createGameLog({ max: 3 });
  for (let i = 0; i < 5; i++) log.add(/** @type {any} */ (settled([i, 0])), { by: 'Player 1' });
  check('past the limit the oldest shots go, and the header says how many', () => {
    const t = log.text({ at: 'now', players: [] });
    return [log.shots().length === 3 && log.shots()[0].n === 3 && t.includes('the first 2 dropped'), t.split('\n')[0]];
  });
}

check('game log: Settings promises exactly the retained shots even when a link is missing', () => {
  const log = createGameLog();
  for (let i = 0; i <= LOG_MAX; i++) log.add(/** @type {any} */ (settled([i, 0])), { by: 'Player 1' });
  const shots = log.shots();
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  return [shots.length === LOG_MAX && shots[0].n === 2 && shots[0].link === null &&
    html.includes(`up to ${LOG_MAX} recent shots from this visit and available replay links`), String(shots.length)];
});
