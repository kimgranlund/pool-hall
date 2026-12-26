// The game kept between visits: what is saved and when, that it comes back exactly for every game, and that a save
// that cannot be used is refused whole.
import { createController } from '../src/app/controller.js';
import { GAME_KEY, GAME_VERSION, createSavedGame, parseGame } from '../src/app/savedgame.js';
import { GAMES } from '../src/rules/index.js';
import { num, str } from '../src/app/shape.js';
import { check } from './helpers.js';

/** @import { Fields } from '../src/app/shape.js' */
/** @typedef {{ x: number, name?: string }} Saved */

const store = () => { const m = new Map(); return { m, writes: 0, getItem(/** @type {string} */ k) { return m.get(k) ?? null; }, setItem(/** @type {string} */ k, /** @type {string} */ v) { this.writes++; m.set(k, v); } }; };
const saver = (/** @type {any} */ storage) => createSavedGame({ storage, warn: () => {} });
/** Answer a pending choice, load most of the power and play the shot to rest. @param {import('../src/app/controller.js').Controller} c */
function shot(c) {
  const ch = c.model().match.choice; if (ch) c.choose(ch.options[0].id);
  c.setPower(0.8); if (!c.fire()) throw new Error('the shot was refused');
  for (let i = 0; c.model().mode === 'run'; i++) { if (i > 4000) throw new Error('the shot never came to rest'); c.tick(1/60); }
}

for (const g of /** @type {import('../src/contracts').GameKey[]} */ (Object.keys(GAMES))) {
  const s = store(), a = createController({ game: g, seed: 3, pockets: 'tv', cloth: 'worn' }), w = saver(s);
  w.watch(a.model(), 'pro', a.snapshot);
  shot(a); w.watch(a.model(), 'pro', a.snapshot);
  const got = saver(s).load(), b = createController({ game: 'nine' });
  if (got) b.restore(got.snap);
  check(`${g}: a table saved after the first shot comes back the same in a new controller, with its pockets, cloth and Player 2`, () =>
    [!!got && JSON.stringify(b.snapshot()) === JSON.stringify(a.snapshot()) && b.model().pockets === 'tv' && b.snapshot().cloth === 'worn' && got.level === 'pro', a.model().match.msg]);
}

{
  const s = store(), c = createController({ game: 'nine', seed: 3 }), w = saver(s);
  const see = (/** @type {any} */ level = 'strong') => w.watch(c.model(), level, c.snapshot);
  see(); see();
  check('opening the page writes nothing', () => [s.writes === 0]);
  c.setPower(0.8); see(); c.fire(); c.tick(1/60); see();
  check('loading power and rolling balls write nothing', () => [s.writes === 0]);
  while (c.model().mode === 'run') c.tick(1/60);
  see(); see();
  check('the table at rest is written once', () => [s.writes === 1, String(s.writes)]);
  see(null);
  check('a change of Player 2 is written, a person as null', () => [s.writes === 2 && parseGame(s.m.get(GAME_KEY))?.level === null]);
  c.setCloth('worn'); see(null); c.setPockets('tv'); see(null);
  check('so are the cloth and the pockets', () => [s.writes === 4 && parseGame(s.m.get(GAME_KEY))?.snap.pockets === 'tv']);
  c.undo(); see(null);
  check('undo is written: the page reopens on the table it went back to', () => [parseGame(s.m.get(GAME_KEY))?.snap.match.brk === true]);
  const n = s.writes; c.nudgeCue(-0.1, 0.05); see(null);
  check('a cue ball moved in hand is written', () => { const q = c.cuePos(), b = parseGame(s.m.get(GAME_KEY))?.snap.balls.find(x => x.id === 0); return [s.writes === n + 1 && b?.x === q?.[0] && b?.y === q?.[1]]; });
  const text = s.m.get(GAME_KEY);
  c.newGame('drill', undefined, { drill: 'lesson-power' }); see(null);
  check('a lesson does not replace the game before it', () => [s.m.get(GAME_KEY) === text]);
}

{
  const c = createController({ game: 'eight', seed: 3 }), d = createController({ game: 'nine' });
  d.newGame('drill', undefined, { drill: 'stop' });
  const saved = (/** @type {any} */ from = c) => JSON.parse(JSON.stringify({ v: GAME_VERSION, snap: from.snapshot(), level: 'club', rackXp: 0 }));
  check('the unedited saves are accepted, so the refusals below are the edits\' doing', () => [!!parseGame(JSON.stringify(saved())) && !!parseGame(JSON.stringify(saved(d)))]);
  /** @type {[string, (g: any) => void, any?][]} */
  const bad = [
    ['another version', g => { g.v = GAME_VERSION + 1; }], ['an unknown game', g => { g.snap.match.game = 'snooker'; }],
    ['an inherited name as a game', g => { g.snap.match.game = 'toString'; }],
    ['an unknown level', g => { g.level = 'expert'; }], ['unknown pockets', g => { g.snap.pockets = 'huge'; }], ['an unknown cloth', g => { g.snap.cloth = 'silk'; }],
    ['no cue ball', g => { g.snap.balls.shift(); }], ['the same ball twice', g => { g.snap.balls[2].id = 1; }],
    ['a ball at no position', g => { g.snap.balls[1].x = null; }], ['a ball outside the cushions', g => { g.snap.balls[1].x = 99; }],
    ['one player', g => { g.snap.match.players.pop(); }], ['a player without stats', g => { delete g.snap.match.players[1].stats; }],
    ['a third seat', g => { g.snap.match.turn = 2; }], ['a choice with no options', g => { g.snap.match.choice = { prompt: 'Pick.', options: [] }; }],
    ['a pocket that is not one', g => { g.snap.match.players[0].pocket = 6; }], ['an unknown group', g => { g.snap.match.players[0].group = 'toString'; }],
    ['an unknown foul', g => { g.snap.match.foul = 'tickle'; }], ['a match without a field', g => { delete g.snap.match.foul; }],
    ['a choice the rules cannot apply', g => { g.snap.match.choice = { prompt: 'Pick.', options: [{ id: 'pocket:9', label: 'x' }] }; }],
    ['a potted ball that is not on the list', g => { g.snap.potted = [{ id: 77, seat: 0 }]; }], ['a lesson', g => { g.snap.match.drill.key = 'lesson-aim'; }, d],
    ['a rack with a drill in it', g => { g.snap.match.drill = saved(d).snap.match.drill; }], ['a drill without its layout', g => { delete g.snap.match.drill.layout; }, d],
  ];
  for (const [name, edit, from] of bad) check(`refused: ${name}`, () => { const g = saved(from); edit(g); return [parseGame(JSON.stringify(g)) === null]; });
  check('accepted: a pending choice, a pocket pick, a foul and spotted balls, as the rules leave them', () => {
    const g = saved(); g.snap.match.foul = 'scratch'; g.snap.match.returned = [3];
    return [['take', 'rerack', 'pocket:5'].every(id => { g.snap.match.choice = { prompt: 'Pick.', options: [{ id, label: 'x' }] }; return !!parseGame(JSON.stringify(g)); })];
  });
  check('refused without throwing: text that is not JSON, or holds no object', () => [['{', 'null', '3', '[]', '{}', '{"v":1}'].every(t => parseGame(t) === null)]);
  check('a store that throws leaves the game to this visit', () => {
    const w = saver({ getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } }), e = createController({ game: 'nine', seed: 3 });
    const none = w.load() === null; w.watch(e.model(), null, e.snapshot); e.setCloth('worn'); w.watch(e.model(), null, e.snapshot);
    return [none];
  });
}

// `npm run check` holds the saved-data checks to their types: each line below must be a type error, or it fails there
{ void (/** @satisfies {Fields<Saved>} */ ({ x: num, name: str }));
  // @ts-expect-error a field with no check, even an optional one
  void (/** @satisfies {Fields<Saved>} */ ({ x: num }));
  // @ts-expect-error a check for a field the type does not have
  void (/** @satisfies {Fields<Saved>} */ ({ x: num, name: str, y: num }));
  // @ts-expect-error a check of the wrong type
  void (/** @satisfies {Fields<Saved>} */ ({ x: str, name: str })); }
