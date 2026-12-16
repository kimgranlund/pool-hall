// The bindings table is the one source for keys: the keyboard dispatches from it, the help list and the
// legend are generated from it, and the keys handled in other files (replay, player mode) answer to it.
import { readFileSync } from 'node:fs';
import { BINDINGS, REPLAYING_KEYS, REPLAY_KEYS, SHOT_KEYS, helpHtml, legendHtml, replayKey } from '../src/input/bindings.js';
import { check } from './helpers.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const keysJs = readFileSync(new URL('../src/input/keys.js', import.meta.url), 'utf8');
const playerJs = readFileSync(new URL('../src/input/player.js', import.meta.url), 'utf8');
const hudJs = readFileSync(new URL('../src/view/hud.js', import.meta.url), 'utf8');

check('bindings: index.html holds no hand-written key help or legend (both are generated)', () => {
  const dl = html.match(/<dl class="keys" id="keyhelp">([\s\S]*?)<\/dl>/), lg = html.match(/<p id="legend">([\s\S]*?)<\/p>/);
  const stray = [dl && /<dt/.test(dl[1]) && 'help list', lg && /<span/.test(lg[1]) && 'legend', !dl && 'no #keyhelp', !lg && 'no #legend'].filter(Boolean);
  return [stray.length === 0, stray.join(', ')];
});
check('bindings: keys.js names no bound key itself (modifier names such as Alt aside) and never reads e.code', () => {
  const code = keysJs.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const lit = code.match(/(['"`])(arrow\w+|escape|enter|[a-z\\[\] ])\1/gi) ?? [];
  if (/\.code\b/.test(code)) lit.push('e.code');
  return [lit.length === 0, lit.join(' ')];
});
check('bindings: no key is claimed by two contexts (a replay key, shot key, cancel, call or player key are all distinct)', () => {
  /** @type {Map<string, string>} */ const seen = new Map(), dup = [];
  for (const b of BINDINGS) {
    if (!('keys' in b) || b.ctx === 'mod' || b.ctx === 'replaying') continue;   // mod keys need Cmd/Ctrl; replaying keys apply only while a replay runs
    for (const k of Array.isArray(b.keys) ? b.keys : Object.keys(b.keys)) { if (seen.has(k) && seen.get(k) !== b.ctx) dup.push(`${k}: ${seen.get(k)} and ${b.ctx}`); seen.set(k, b.ctx); }
  }
  return [dup.length === 0, dup.join(', ')];
});
check('bindings: the hints on the table name the keys the table binds (B, O, I J K L)', () => {
  const want = { b: 'callBall', o: 'callPocket', i: 'cueUp', j: 'cueLeft', k: 'cueDown', l: 'cueRight' };
  const bad = Object.entries(want).filter(([k, a]) => SHOT_KEYS.get(k) !== a).map(([k]) => k);
  if (!/press B\b/.test(hudJs)) bad.push('hud: press B'); if (!/press O\b/.test(hudJs)) bad.push('hud: press O'); if (!/I J K L/.test(hudJs)) bad.push('hud: I J K L');
  return [bad.length === 0, bad.join(', ')];
});
check('bindings: every shot action has a key, and the shot keys are the ones the help shows', () => {
  const acts = new Set(SHOT_KEYS.values());
  const want = ['aimLeft', 'aimRight', 'tipUp', 'tipDown', 'tipLeft', 'tipRight', 'angleDown', 'angleUp', 'powerUp', 'powerDown', 'shoot', 'callBall', 'callPocket', 'cueUp', 'cueDown', 'cueLeft', 'cueRight'];
  return [want.every(a => acts.has(/** @type {any} */ (a))) && acts.size === want.length, [...acts].join(' ')];
});
check('bindings: the help and legend render every key cap and modifier (no raw [X] or {mod} left), and the legend has one entry per drag tool', () => {
  const h = helpHtml(), l = legendHtml(), spans = (l.match(/<span data-k=/g) ?? []).length;
  const raw = (h + l).replace(/<kbd[^>]*>[^<]*<\/kbd>/g, '').match(/\{(alt|stroke|shift)\}|\[[^\]\s]{1,6}\]/g) ?? [];
  return [raw.length === 0 && spans === 6, `${raw.join(' ')} · ${spans} legend entries`];
});
check('bindings: the step sizes the help prints are the ones the keys use', () => {
  const h = helpHtml();
  return [/Aim 0\.2° a press \(0\.02° with Shift\)/.test(h) && /1 cm up, left, down or right on the screen \(1 mm with Shift\)/.test(h) && /scrub ¼ s/.test(h), ''];
});
check('bindings: the replay answers to exactly the replay keys in the table, both ways', () => {
  const idle = { active: false, t: 0.5, duration: 1, rate: 0.5, paused: false }, running = { ...idle, active: true };
  const every = [...'abcdefghijklmnopqrstuvwxyz0123456789[]\\ ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape', 'Enter'];
  const bad = [];
  for (const key of every) {
    const k = key.toLowerCase(), idleAct = replayKey(key, idle, 1), runAct = replayKey(key, running, 1);
    if (!!idleAct !== REPLAY_KEYS.has(k)) bad.push(`${key} idle`);
    if ((runAct?.do !== 'block') !== (REPLAY_KEYS.has(k) || REPLAYING_KEYS.has(k))) bad.push(`${key} during a replay`);
  }
  return [bad.length === 0, bad.join(', ')];
});
check('bindings: player mode reads its key from the table', () => [/PLAYER_KEYS/.test(playerJs) && !/e\.key !== '\\\\'/.test(playerJs), '']);
check('bindings: the turn note quotes the view\'s turn thresholds, and the view\'s upright query is the single-column layout\'s', () => {
  const viewJs = readFileSync(new URL('../src/view/index.js', import.meta.url), 'utf8');
  const g = viewJs.match(/const ROTATE_GAIN = ([\d.]+), ROTATE_GAIN_UPRIGHT = ([\d.]+), ROTATE_GAIN_PHONE = ([\d.]+), PHONE_COLUMN = \d+;/), q = viewJs.match(/const UPRIGHT = '([^']+)';/);
  if (!g || !q) return [false, 'ROTATE_GAIN, ROTATE_GAIN_UPRIGHT, ROTATE_GAIN_PHONE or UPRIGHT not found in src/view/index.js'];
  const pc = x => `${Math.round((+x - 1)*100)}%`, note = BINDINGS.find(b => b.dt === 'Upright phone or tall window')?.help ?? '';
  const bad = [!note.includes(`at least ${pc(g[1])} longer (${pc(g[2])} on a tablet held upright); on a phone held upright it stands upright unless that makes it more than ${pc(2 - +g[3])} shorter`) && `note says "${note}"`,
    !html.includes(`@media${q[1]}{`) && `index.html has no @media${q[1]} rule`].filter(Boolean);
  return [bad.length === 0, bad.join('; ')];
});
