// The bindings table is the one source for keys: the keyboard dispatches from it, the help list and the
// legend are generated from it, and the keys handled in other files (replay, player mode) answer to it.
import { readFileSync } from 'node:fs';
import { BINDINGS, REPLAYING_KEYS, REPLAY_KEYS, SHOT_KEYS, capAt, helpHtml, keyAt, learnKey, legendHtml, replayKey } from '../src/input/bindings.js';
import { check } from './helpers.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const keysJs = readFileSync(new URL('../src/input/keys.js', import.meta.url), 'utf8');
const playerJs = readFileSync(new URL('../src/input/player.js', import.meta.url), 'utf8');
const hudJs = readFileSync(new URL('../src/view/hud.js', import.meta.url), 'utf8');

check('bindings: index.html holds no hand-written key help or legend (both are generated)', () => {
  const dl = html.match(/<dl [^>]*id="keyhelp"[^>]*>([\s\S]*?)<\/dl>/), lg = html.match(/<p [^>]*id="legend"[^>]*>([\s\S]*?)<\/p>/);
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
  // the hud prints each cap through capOf (the keyboard's layout), by the US positions bound here
  if (!/\['i', 'j', 'k', 'l', 'o', 'b', 'c'\]\.map\(capOf\)/.test(hudJs)) bad.push('hud: caps by position');
  if (!/press \$\{B\}/.test(hudJs)) bad.push('hud: press B'); if (!/press \$\{O\}/.test(hudJs)) bad.push('hud: press O'); if (!/move it with \$\{ijkl\}/.test(hudJs)) bad.push('hud: I J K L');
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
check('bindings: the sound key is M, read from the table by position', () => {
  const soundJs = readFileSync(new URL('../src/input/sound.js', import.meta.url), 'utf8');
  const keys = BINDINGS.flatMap(b => b.ctx === 'sound' ? b.keys : []);
  return [keys.length === 1 && keys[0] === 'm' && /SOUND_KEYS\.includes\(keyAt\(e\)\)/.test(soundJs) && !SHOT_KEYS.has('m'), keys.join(' ')];
});
check('bindings: the turn note quotes the view\'s turn thresholds, and the view\'s upright query is the single-column layout\'s', () => {
  const viewJs = readFileSync(new URL('../src/view/index.js', import.meta.url), 'utf8');
  const g = viewJs.match(/const ROTATE_GAIN = ([\d.]+), ROTATE_GAIN_UPRIGHT = ([\d.]+), ROTATE_GAIN_PHONE = ([\d.]+), PHONE_COLUMN = \d+;/), q = viewJs.match(/const UPRIGHT = '([^']+)';/);
  if (!g || !q) return [false, 'ROTATE_GAIN, ROTATE_GAIN_UPRIGHT, ROTATE_GAIN_PHONE or UPRIGHT not found in src/view/index.js'];
  const pc = x => `${Math.round((+x - 1)*100)}%`, note = BINDINGS.find(b => b.dt === 'Upright phone or tall window')?.help ?? '';
  const bad = [!note.includes(`at least ${pc(g[1])} longer (${pc(g[2])} on a tablet held upright, and on a phone held upright unless that makes it more than ${pc(2 - +g[3])} shorter)`) && `note says "${note}"`,
    !html.includes(`@media${q[1]}{`) && `index.html has no @media${q[1]} rule`].filter(Boolean);
  return [bad.length === 0, bad.join('; ')];
});

// issue #20: letter keys are read by position, so a layout that moves the letters keeps the shapes; the help prints
// the letter this layout has at each position; undo and redo keep reading the character
check('layouts: a letter key is read by position (AZERTY Q at KeyA is tip left; Dvorak O at KeyS is tip down)', () => {
  const az = keyAt({ key: 'q', code: 'KeyA' }), dv = keyAt({ key: 'o', code: 'KeyS' }), sp = keyAt({ key: ' ', code: 'Space' }), ar = keyAt({ key: 'ArrowLeft', code: 'ArrowLeft' });
  return [SHOT_KEYS.get(az) === 'tipLeft' && SHOT_KEYS.get(dv) === 'tipDown' && sp === ' ' && ar === 'arrowleft', `${az} ${dv} ${JSON.stringify(sp)} ${ar}`];
});
check('layouts: undo and redo read the character (keys.js checks the mod row against keyOf(e.key))', () => {
  const code = keysJs.replace(/\/\/.*$/gm, '');
  return [/ch = keyOf\(e\.key\)/.test(code) && /MOD_ROW\.keys\[ch\]/.test(code), 'mod row not read by character'];
});
check('layouts: the help and legend print the letter this layout has at each position, and not for undo', () => {
  const us = helpHtml(), changed = learnKey('KeyQ', 'a') && learnKey('KeyW', 'z') && learnKey('KeyV', 'k') && learnKey('KeyZ', 'w');
  const az = helpHtml(), lg = legendHtml(), cap = capAt('q');
  for (const [c, k] of [['KeyQ', 'q'], ['KeyW', 'w'], ['KeyV', 'v'], ['KeyZ', 'z']]) learnKey(c, k);
  const back = helpHtml();
  const ok = changed && cap === 'A' && az.includes('<kbd>Z</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>') && us.includes('<kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>')
    && lg.includes('<kbd>K</kbd>+drag') && az.includes('+ <kbd>Z</kbd>') && back === us;
  return [ok, `${cap} ${az.match(/<dt>[^]*?<\/dt>/g)?.find(d => /kbd>S</.test(d))}`];
});
check('layouts: a press that prints nothing (Space, a dead key) teaches nothing', () => [!learnKey('KeyQ', ' ') && !learnKey('KeyQ', 'Dead') && !learnKey('Space', ' ') && capAt('q') === 'Q', capAt('q')]);
