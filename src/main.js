// Entry point: wires controller, view and input, runs the frame loop, keeps hot-reload state.

import { createController } from './app/controller.js';
import { workerSim } from './app/worker-sim.js';
import { createAdvisor } from './app/ai/advisor.js';
import { createDriver } from './app/ai/driver.js';
import { createPool } from './app/ai/pool.js';
import { createReplay } from './app/replay.js';
import { createGameLog } from './app/gamelog.js';
import { encodeShot } from './app/shotcode.js';
import { createPreview } from './app/preview.js';
import { PROFILE_KEY, createProgress } from './app/progress.js';
import { createRecord } from './app/record.js';
import { createDaily, dayOfLink } from './app/daily.js';
import { createSavedGame } from './app/savedgame.js';
import { createOnboarding, entry, recordExample } from './app/onboarding.js';
import { GAMES, isDay } from './rules/index.js';
import { createView } from './view/index.js';
import { dayName } from './view/daily.js';
import { bindAgent, canDo, bindInput, bindLayout, bindLevel, bindPhotoPage, bindPhotoSend, bindPlays, bindSound, openPicture } from './input/index.js';
import { claudeOn, readPhoto, solvePhoto, tableIn } from './app/photoread.js';
import { EXAMPLE_LAYOUT, bedOf, createLayoutCheck } from './app/photolayout.js';
import { placeIn } from './app/photosolve.js';
import { agentLine, createAgentChat, tableWords } from './app/agent.js';
import { coachAddress, coachServer } from './app/coachserver.js';
import { createLevel } from './app/level.js';
import { createPlays } from './app/plays.js';
import { createTableRun } from './app/tablerun.js';
import { createSteps, scores } from './app/photosteps.js';
import { createPhotoFlow } from './app/photoflow.js';
import { createPhotoReading } from './app/photoreading.js';
import { claudeTalk, createPlayChat } from './app/playchat.js';
import { createPhotoTable } from './app/phototable.js';
import { silence } from './app/sound.js';
import { createAudio } from './audio/index.js';

/** @typedef {import('./app/controller.js').Snapshot} Snapshot */
/** @typedef {{ snapshot?(fn: () => unknown): void, ready?(fn: (data: unknown) => void): void, data?: unknown }} Hot */

/** Where the game is published, for share links. */
const LIVE = 'https://pool-hall.xyz/';
const tableEl = /** @type {HTMLElement} */ (document.querySelector('#table'));
const wrap = /** @type {HTMLElement} */ (document.querySelector('#tablewrap'));
// physics runs ahead in a worker; if one cannot start (an old browser, file://), the port runs it here
const replay = createReplay();
// every shot of this visit, to copy from Settings and pass on for review
const log = createGameLog();
const preview = createPreview({ spawn: () => typeof Worker === 'function' ? /** @type {any} */ (new Worker(new URL('./app/preview-worker.js', import.meta.url), { type: 'module' })) : null });
const spawnSim = () => typeof Worker === 'function' ? /** @type {any} */ (new Worker(new URL('./app/sim-worker.js', import.meta.url), { type: 'module' })) : null;
const sim = workerSim({ onShot: t => {
  const pockets = game.model().pockets; replay.record({ ...t, pockets });
  const cue = t.balls.find(b => b.id === 0);
  try { if (cue) log.attachLink([cue.x, cue.y], `${LIVE}#${encodeShot(t, pockets)}`); } catch (e) { console.warn('game log link:', e); }
}, spawn: spawnSim });
// the profile (experience points, cue unlocks, the cue racks) is saved on this device; a frame that refuses storage keeps it for this visit
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
// read before the profile is made: a profile saved on an earlier visit means a player from before the onboarding existed
const hadProfile = (() => { try { return storage?.getItem(PROFILE_KEY) != null; } catch { return false; } })();
// the computer seat earns nothing: only a human player's shots and wins count
const progress = createProgress({ storage, earns: seat => seat === 0 || ai.level() == null });
// Player 1's wins and best runs; undo takes a shot out of both the profile and the record
const record = createRecord({ storage, opponent: () => ai.level() ?? 'person' });
const scored = { ...progress,
  shot: (/** @type {Parameters<typeof progress.shot>} */ ...a) => { progress.shot(...a); record.shot(...a); },
  undo: (/** @type {number} */ tag) => { progress.undo(tag); record.undo(tag); },
  redo: (/** @type {number} */ tag) => { progress.redo(tag); record.redo(tag); } };
// the first-run lessons' record: the controller reports passes and misses, input opens the screens
const onboarding = createOnboarding({ storage });
// the table of the day: which day it is, and the first result of each day
const daily = createDaily({ storage, url: LIVE });
// the game in progress, put back when the page opens again
const savedGame = createSavedGame({ storage });
const game = createController({ game: 'nine', sim, progress: scored, onboarding, daily, loadouts: progress.loadouts() ?? undefined,
  onSettled: s => {
    const computer = s.seat === 1 && ai.level() != null, p = computer ? ai.lastPlan() : null;
    log.add(s, { by: computer ? `computer (${ai.level()})` : s.before.players[s.seat].name, plan: p ? { shot: p.tag.shot, p: p.tag.p, value: Math.round(p.value*1000)/1000 } : null });
  } });
// `game` is the match; `c` is the table that is out, the match's or the photo's while a suggested shot is played on it
const photoTable = createPhotoTable(game, { makeSim: () => workerSim({ spawn: spawnSim }) }), c = photoTable.controller;
const view = createView({ table: tableEl, wrap, trays: document.getElementById('trays'), score: document.getElementById('scoreline') });
// the first-run flow opens by itself on a first visit, never on a shot link, a day link or a #play link (spec, Entry), and never
// under automation (navigator.webdriver): the browser tests and tools open a fresh page each time, and the onboarding
// test turns the flag off to see the first visit
const link = location.hash.startsWith('#shot-') || location.hash.startsWith('#day-') || location.hash === '#play' || location.hash === '#photo';
const updateControls = bindInput(tableEl, c, view, navigator, { record: onboarding, demonstrate: key => replay.demonstrate(recordExample(key)), setOpponent: l => ai.setLevel(l),
  first: navigator.webdriver ? null : entry({ record: onboarding.record(), hasProfile: hadProfile, link }) },
  { ask: () => advisor.ask(), canAsk: m => advisor.canAsk(m), show: role => advisor.show(role) }, to => practise(to));

// the table's sounds: made on the first gesture (input unlocks it), fed each frame's sound events, asleep while hidden
const audio = createAudio();
bindSound(audio);
/** From a photo to the best play, step by step; the photo dialog and the plays screen both show them. */
const steps = createSteps({ changed: () => view.steps.render(steps.model()) });
// the layout read from a photo, checked by hand over the game; #photo opens an example, where a page cannot read one too
const photo = bindLayout(view.layout, l => { steps.done({ check: 'Checked' }); plays.open(l); playsPage.open(); });
/** Claude: inside claude.ai on the viewer's own account, on the public site through the coach's server, elsewhere not at all. */
const claude = /** @type {any} */ (window).claude ?? coachServer(coachAddress(/** @type {HTMLMetaElement | null} */ (document.querySelector('meta[name=coach-server]'))?.content ?? '', location.hostname));
const reader = claudeOn(claude);
/** The size a photo was read at and its step's score: the player can say another on the check. @type {{ size: import('./contracts').TableSize, score: import('./app/photosteps.js').Score | null } | null} */ let sizeRead = null;
/** @param {import('./app/photoread.js').PhotoJob} job */
const solve = job => solvePhoto(job, () => typeof Worker === 'function' ? new Worker(new URL('./app/photo-worker.js', import.meta.url), { type: 'module' }) : null);
/** A photo that was read, on the screen where its balls are checked. @param {import('./app/photoreading.js').ReadPhoto} read @param {boolean} [more] the player has a ball to add */
function openRead({ layout, pose, marks, picture: p }, more = false) {
  const check = createLayoutCheck(layout), { L } = check.bed.params; steps.done({ places: scores.places(check.model()) });
  sizeRead = { size: layout.size, score: steps.model().find(s => s.key === 'size')?.score ?? null };
  if (more) check.add();
  openPhoto(check, { canvas: p.canvas, w: p.w, h: p.h, crop: tableIn(marks), place: at => { const k = L/check.bed.params.L, q = placeIn(pose, p, { x: at.x*k, y: at.y*k }); return { ...q, d: q.d*k }; } });   // the pose is for the size first read
}
const reading = createPhotoReading({ claude: reader, open: openPicture, read: readPhoto, changed: () => { sendPhoto.draw(); photoPage.draw(); }, solve, steps, scores, done: openRead });
const sendPhoto = bindPhotoSend(reading, { claude: reader, opening: () => ai.drop(), elsewhere: () => photoPage.wanted() });   // the frames stop, but a shot it is already working out would still be played
document.addEventListener('visibilitychange', () => audio.setHidden(document.hidden));

// Player 2 as a computer: its search runs on a pool of AI workers, started the first time a level is chosen
/** Player 2 on a fresh load. @type {import('./app/ai/plan.js').Level | null} */
const DEFAULT_P2 = 'strong';
/** @type {ReturnType<typeof createPool> | null} */ let aiPool = null;
const pool = () => aiPool ??= createPool({
  size: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)),
  spawn: () => typeof Worker === 'function' ? /** @type {any} */ (new Worker(new URL('./app/ai-worker.js', import.meta.url), { type: 'module' })) : null,
});
const ai = createDriver(game, { evalBatch: (s, t) => pool().evalBatch(s, t), seat: 1 });
// the plays screen, over the photo check: a confirmed layout's plays compared on the same workers. A pool with no worker runs one lot here
/** Strokes the comparison looks at first. */ let looked = 0;
/** The player's own level, for the plays and the coach. */
const level = createLevel({ storage, changed: l => { showLevel(l); plays.answer({}); coachPanel.draw(); } });
const showLevel = bindLevel(level);
const plays = createPlays({ level, runner: { evalBatch: (s, t) => pool().evalBatch(s, t), trialBatch: (s, j) => pool().trialBatch(s, j) }, size: () => pool().size(), changed: () => { playsPage.draw(); photoPage.draw(); },
  step(k, strokes) { if (k === 'shots') { steps.start('shots'); if (sizeRead && checking?.[1]) steps.done({ size: plays.model()?.layout.size === sizeRead.size ? sizeRead.score : 'You said' }); steps.done({ check: 'Checked' }); looked = strokes ?? 0; } else if (k === 'playouts') { steps.done({ shots: `${looked} tried` }); steps.start('playouts'); } else steps.start('playouts', 'best'); },
  answered: r => { if (carried) { const q = carried; carried = ''; setTimeout(() => void playChat.say(q)); } return steps.done({ check: 'Checked', shots: `${r.strokes} tried`, playouts: scores.playouts(r.comparison), best: scores.best(r.comparison) }); },
  stopped: () => steps.back('shots') });
// the chat about them; hidden where the page cannot ask Claude
const talk = claudeTalk(claude);
const playChat = createPlayChat({ known: () => plays.known(photoPage.isOpen() ? view.photoPage.pocket : view.plays.pocket), simulate: plays.whatIf, changed: () => { playsPage.draw(); photoPage.draw(); },
  ask: async (turns, signal, known) => { const ask = await talk; if (!ask) throw new Error('This page cannot ask Claude.'); return ask(turns, signal, known); } });
/** Put the plan shown on the photo's own table, to shoot it. */
function tryPlan() {
  const p = plays.chosen(); if (!p) return;
  if (photoPage.isOpen()) photoPage.aside(); else playsPage.close();
  replay.stop(); view.clearTrace();
  // the phone's ring guides the shot; elsewhere it is handed over as set
  photoTable.play(p.s, p.plan, photoPage.waits() && view.canBleed()); view.plays.bar(photoTable.state(), !!c.model().practice); document.getElementById('photoshoot')?.focus();
}
/** What a press in guided practice does. @param {import('./input/index.js').PracticeTo} to */
function practise(to) {
  if (to === 'leave') { leavePhoto(); return; }
  if (to === 'again') photoTable.reset(); else if (to === 'next') photoTable.next(); else { backToPlans(to, view.practice.said()); return; }
  view.clearTrace();
}
function leavePhoto() { photoTable.leave(); photoPage.drop(); view.clearTrace(); }
/** From the photo's table to its plans on the phone's page. @param {Parameters<typeof photoPage.back>} to */
function backToPlans(...to) { photoTable.leave(); view.plays.bar(null); view.clearTrace(); ai.drop(); photoPage.back(...to); }
const playsPage = bindPlays(view.plays, plays, () => bedOf(plays.model()?.layout.size ?? '9ft'), {
  play: tryPlan,
  shoot() { if (photoTable.state()?.set) c.fire(); else { photoTable.reset(); view.clearTrace(); } },
  others() {
    if (!checking) return;
    if (photoPage.waits()) { backToPlans(); return; }
    openPhoto(...checking); void plays.compare(); playsPage.open();   // the same question, so its answer is still there
  },
  leave: leavePhoto,
}, { chat: playChat, can: talk });
const photoFlow = createPhotoFlow({ reading, plays, storage, changed: () => photoPage.draw(), tryIt: tryPlan });
const photoPage = bindPhotoPage(photoFlow, view.photoPage, { reading, plays, chat: playChat, can: talk, bed: bedOf('9ft'), opening: () => ai.drop(), step: () => steps.model().find(s => s.state === 'now')?.name ?? '' });
/** @typedef {[check: import('./app/photolayout.js').LayoutCheck, picture?: Parameters<typeof photo.open>[1]]} Opened */
/** The photo's layout as last opened, to come back to its plays. @type {Opened | null} */ let checking = null;
/** Check a photo's balls. The match is put back first, and waits behind. @param {Opened} opened */
function openPhoto(...opened) {
  photoTable.leave(); view.plays.bar(null); view.clearTrace();
  ai.drop();   // the frames stop, but a shot it is already working out would still be played
  if (opened[1]) steps.start('check'); else steps.back('open');
  checking = opened;
  if (photoPage.wanted()) photoPage.open(...opened); else photo.open(opened[0], opened[1]);
}
// Ask a pro: the same search, on the same workers, for a seat a person plays
const advisor = createAdvisor(c, { evalBatch: (s, t) => pool().evalBatch(s, t), person: seat => seat === 0 || ai.level() == null });

// The coach: a chat about the match, pool and the player's pictures. The match stays as it is under it
const line = agentLine(claude);
/** The player's own table, from a picture in the chat: a photo reader of its own, so the photo screens keep theirs. */
const tableRun = createTableRun({ runner: { evalBatch: (s, t) => pool().evalBatch(s, t), trialBatch: (s, j) => pool().trialBatch(s, j) }, size: () => pool().size(), level: level.get, storage, changed: () => coach.draw(),
  reading: ports => createPhotoReading({ claude: reader, open: openPicture, read: readPhoto, solve, steps: createSteps(), scores, ...ports }) });
const coach = createAgentChat({ line, real: tableRun, level: level.get, changed: () => coachPanel.draw(), free: p => URL.revokeObjectURL(p.url), can: a => canDo(a, c.model().mode === 'run'),
  table: () => { const m = c.model(); return tableWords(m, { game: GAMES[m.match.game], opponent: ai.level(), pocket: i => view.pocketName(m.table, i) }); },
  pro: async signal => view.proWords(await advisor.plays(signal), c.model().table) });
/** What the player asked about a picture, asked again of its plays once they are worked out. */ let carried = '';
const coachPanel = bindAgent(coach, view.agent, { line, level: level.get, fix() { const r = tableRun.photo(); if (r) openRead(r); }, show: role => advisor.show(role),
  read(file, question) { document.getElementById('photobtn')?.click(); carried = question; void reading.choose(/** @type {File} */ (file)); } });

document.getElementById('photobtn')?.addEventListener('click', () => { carried = ''; });   // a photo opened without the chat asks nothing

/** A day opened from a link (#day-2026-12-27), waiting for the balls to stop. @type {string | null} */ let linkedDay = null;
/** Why a day link did not open, said once the table is drawn. */ let refusal = '';
function openDay() {
  if (!linkedDay) return;
  const m = c.model(), day = linkedDay; if (m.mode === 'run') return;
  linkedDay = null;
  if (m.match.drill?.day !== day) { replay.stop(); c.newGame('drill', undefined, { drill: 'daily', day }); view.clearTrace(); }
}

const frame = (/** @type {number} */ dt) => {
  // a photo is being read or its layout checked: the match waits as it is, rolling balls and the computer's turn included
  if (photoPage.isOpen()) { audio.play(photoPage.frame(dt) ?? silence(), view.photoPage.rotated()); return; }
  if (photo.isOpen() || sendPhoto.isOpen()) { audio.play(playsPage.frame(dt) ?? silence(), view.plays.rotated()); return; }
  if (!replay.example()) c.tick(dt);   // the example cannot advance the live aim or cue angle lesson
  if (c.model().mode === 'run') replay.stop();   // a live shot ends any replay
  openDay();   // before the first watch, so a day link only looked at leaves the saved game alone
  const away = photoTable.state();   // the match waits while a suggested shot is played
  if (away && photoPage.waits()) photoTable.guide(view.canBleed());   // the phone was turned, or its layout switched in Settings
  view.plays.bar(away, !!c.model().practice);
  if (!away) savedGame.watch(game.model(), ai.level(), game.snapshot);
  const shown = replay.frame(c.model(), dt);
  if (!shown) { if (!away) ai.tick(); advisor.tick(); preview.update(c, performance.now()); }   // they wait while a replay plays
  const model = shown ?? { ...c.model(), preview: preview.paths(), advice: advisor.state() };
  view.render(model, GAMES[c.model().match.game], replay.example()?.power ?? c.power());
  if (refusal && model.mode !== 'run') { view.status(refusal); refusal = ''; }   // after the referee's message, which it replaces
  updateControls(model); coachPanel.rolls(model.mode === 'run');
  audio.play((shown ?? c.model()).sounds, view.rotated());
};

/** @type {Hot | undefined} */
const hot = /** @type {any} */ (window).claude?.hot;
hot?.snapshot?.(() => ({ v: 4, snap: game.snapshot(), ai: ai.level(), cues: game.model().loadouts }));   // the cues are a setting, not in the undo snapshot

/** @param {unknown} data */
function start(data) {
  // v 4: the match state gained race, run, clean, drill and player stats; an older payload is dropped, not restored
  const d = /** @type {{ v?: number, snap?: Snapshot, ai?: import('./app/ai/plan.js').Level | null, cues?: [import('./contracts').CueLoadout, import('./contracts').CueLoadout] } | null} */ (data);
  if (d && d.v === 4 && d.cues) { try { c.setLoadouts(d.cues); } catch { /* a cue that no longer exists: keep the defaults */ } }
  // a hot reload carries the live table; any other load puts back the game saved on this device
  const saved = d ? null : savedGame.load();
  if (d && d.v === 4 && d.snap) c.restore(d.snap);
  else if (saved) { c.restore(saved.snap); progress.setRackBase(progress.xp() - saved.rackXp); }
  // Player 2 is a strong computer unless a hot reload or the saved game carries another choice (null: a human)
  ai.setLevel(d && 'ai' in d && d.ai !== undefined ? d.ai : saved ? saved.level : DEFAULT_P2);
  new ResizeObserver(() => view.resize()).observe(wrap);
  let lastT = performance.now();
  /** @param {number} now */
  const loop = now => { const dt = Math.min(0.05, (now - lastT)/1000); lastT = now; frame(dt); requestAnimationFrame(loop); };
  requestAnimationFrame(t => { lastT = t; loop(t); });
}
hot?.ready ? hot.ready(start) : start(hot?.data ?? null);

// a shared shot: #shot-... in the address opens it as a replay
/** @type {{ same: boolean, worst: number, older?: boolean } | { error: string } | null} */ let opened = null;
const openHash = () => {
  if (location.hash === '#photo') {
    window.history.replaceState(null, '', location.pathname + location.search);
    openPhoto(createLayoutCheck(EXAMPLE_LAYOUT));
    return;
  }
  if (location.hash.startsWith('#day-')) {
    linkedDay = dayOfLink(location.hash, daily.today());
    const day = location.hash.slice('#day-'.length);
    if (!linkedDay) refusal = isDay(day) ? `The table for ${dayName(day)} is not open yet.` : 'This link to a table of the day cannot be read. Ask for a fresh link.';
    // a reload must bring back the table being played, not open the link again
    window.history.replaceState(null, '', location.pathname + location.search);
    return;
  }
  if (!location.hash.startsWith('#shot-')) return;
  try { opened = replay.open(location.hash, 0.5); } catch (e) { opened = { error: e instanceof Error ? e.message : String(e) }; }
};
openHash(); addEventListener('hashchange', openHash);

// test hook: read-only access for the browser tests
/** @type {any} */ (window).__pool = { controller: c, sim: () => sim.kind(), audio: { state: audio.state },
  preview: { setLength: preview.setLength, length: preview.length, kind: preview.kind, current: preview.current, paths: () => replay.state().active ? null : preview.paths() },
  replay: { count: () => photoTable.state() ? 0 : replay.count(), code: replay.code, link: (/** @type {number | undefined} */ i) => { const k = replay.code(i); return k ? `${LIVE}#${k}` : null; }, open: replay.open, opened: () => opened, play: replay.play, pause: replay.pause, resume: replay.resume, seek: replay.seek, setRate: replay.setRate, stop: replay.stop, state: replay.state },
  ai: { setLevel: (/** @type {any} */ l) => ai.setLevel(l), thinking: () => ai.thinking(), level: () => ai.level(), lastPlan: () => ai.lastPlan(), workers: () => aiPool ? aiPool.kind() + ':' + aiPool.size() : 'none' }, lastCall: () => c.lastCall(), model: () => c.model(),
  advice: () => advisor.state(),
  photo: () => photoFlow.model().check ?? photo.model(), plays: plays.model, steps, match: game.snapshot, photoTable: { state: photoTable.state, play: photoTable.play }, daily: daily.state, record: record.read, progress: { counts: progress.counts, profile: progress.profile, earning: progress.earning },
  onboarding: { state: onboarding.state, missed: onboarding.missed, open: onboarding.open, view: view.onboarding },
  toWorld: (/** @type {number} */ x, /** @type {number} */ y) => view.toWorld(x, y),
  log: { shots: log.shots, text: () => log.text({ at: new Date().toISOString(), players: c.model().match.players.map((p, i) => i === 1 && ai.level() != null ? `computer (${ai.level()})` : p.name) }) } };
