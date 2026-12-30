// Fixed layouts for the play comparison (src/app/ai/compare.js), each with the strategy a good player would pick.
// The answers were written before the comparison ran on them; when it disagrees, fix the engine, or say in `why`
// what the answer missed and keep the old one in `first`. Never edit one quietly.
//
// run-out: play to finish the rack this visit. hook: hide the cue ball and win ball in hand. safety: leave nothing and
// wait. next-shots: pot what is there, with no real hope of finishing this visit.

/**
 * @typedef {{ name: string, why: string, expect: 'run-out' | 'safety' | 'hook' | 'next-shots', first?: 'hook', game: 'eight' | 'nine',
 *   skill: 'club' | 'strong' | 'pro', inHand?: boolean, group?: 'solids' | 'stripes', fouls?: [number, number], balls: [number, number, number][] }} CompareLayout
 */

/** Six open balls, the 4 first. @type {[number, number, number][]} */
const SIX = [[0, 0.80, 0.55], [4, 0.40, 0.32], [5, 1.24, 0.95], [6, 2.15, 0.95], [7, 2.10, 0.30], [8, 1.30, 0.28], [9, 0.45, 0.98]];

/** Balls as [id, x, y] in metres, 9 ft table. @type {CompareLayout[]} */
export const LAYOUTS = [
  { name: 'last ball', expect: 'run-out', why: 'only the 9 is left, nearly straight in from close by',
    game: 'nine', skill: 'strong', balls: [[0, 1.6, 0.5], [9, 2.2, 1.0]] },
  { name: 'three open balls', expect: 'run-out', why: 'each ball is near its own corner with a natural angle',
    game: 'nine', skill: 'strong', balls: [[0, 1.7, 0.45], [7, 2.2, 0.25], [8, 2.1, 1.0], [9, 0.5, 1.0]] },
  { name: 'two solids and the 8', expect: 'run-out', why: 'both solids and the 8 are open and no stripe is in the way',
    game: 'eight', group: 'solids', skill: 'strong', balls: [[0, 0.8, 0.5], [2, 0.4, 0.3], [5, 1.27, 0.95], [8, 2.2, 0.35], [9, 0.9, 1.12], [11, 1.8, 1.15], [12, 1.6, 0.2], [14, 0.25, 0.92]] },
  { name: 'ball in hand, four open', expect: 'run-out', why: 'free choice of the first angle and four open balls',
    game: 'nine', skill: 'strong', inHand: true, balls: [[6, 0.35, 0.3], [7, 1.2, 0.3], [8, 2.2, 0.9], [9, 0.4, 1.0]] },
  { name: '1 into a hanging 9', expect: 'run-out', why: 'the 9 hangs in the corner with the 1 lined up on it: one shot wins',
    game: 'nine', skill: 'strong', balls: [[0, 1.8, 0.6], [1, 2.3, 1.03], [9, 2.47, 1.2], [2, 0.5, 0.3], [4, 0.6, 1.0], [5, 1.2, 0.9], [7, 1.1, 0.2]] },
  { name: 'six open balls, pro', expect: 'run-out', why: 'a pro gets out from six open balls more often than not',
    game: 'nine', skill: 'pro', balls: SIX },
  { name: 'six open balls, club', expect: 'next-shots', why: 'the first pot is easy, but a club player seldom runs six',
    game: 'nine', skill: 'club', balls: SIX },
  { name: 'easy 1, whole rack left', expect: 'next-shots', why: 'the 1 is easy; nobody at club level runs nine from here',
    game: 'nine', skill: 'club', balls: [[0, 0.75, 0.5], [1, 0.32, 0.25], [2, 1.9, 0.62], [3, 1.2, 1.15], [4, 2.3, 0.2], [5, 0.9, 0.95], [6, 1.62, 0.33], [7, 2.42, 0.8], [8, 0.2, 0.9], [9, 1.7, 0.8]] },
  { name: 'open solid, solids clustered', expect: 'next-shots', why: 'the 1 is there to be made, but the 2, 3 and 4 are tied up',
    game: 'eight', group: 'solids', skill: 'club', balls: [[0, 0.75, 0.5], [1, 0.32, 0.25], [2, 1.90, 0.60], [3, 1.96, 0.60], [4, 1.93, 0.655], [10, 1.99, 0.655], [12, 1.87, 0.655], [6, 1.1, 1.0], [8, 2.3, 0.3], [9, 1.3, 0.4], [11, 0.5, 1.15], [13, 2.35, 1.1]] },
  { name: 'wall beside the 1', expect: 'next-shots', first: 'hook', why: 'written as a hook because the 1 has no pot; missed that the 5 sits by the side pocket with the 1 lined up on it, an easy combination',
    game: 'nine', skill: 'strong', balls: [[0, 1.5, 0.25], [1, 1.5, 0.5], [3, 1.4, 0.36], [4, 1.4, 0.42], [6, 1.4, 0.48], [8, 1.4, 0.54], [5, 1.338, 1.161], [7, 2.276, 1.124], [9, 0.4, 0.3], [2, 2.2, 0.3]] },
  // written after the first run, before its own: the wall again, meant to have no ball the 1 can pot
  { name: 'wall, long combination', expect: 'next-shots', first: 'hook', why: 'written as a hook with no combination on the 1; the 1 into the 7 goes to the far corner, made about three times in four from this close',
    game: 'nine', skill: 'strong', balls: [[0, 1.5, 0.25], [1, 1.5, 0.5], [3, 1.4, 0.36], [4, 1.4, 0.42], [6, 1.4, 0.48], [8, 1.4, 0.54], [5, 1.43, 0.60], [7, 1.60, 0.62], [9, 0.4, 0.3], [2, 1.6, 0.36]] },
  { name: 'two fouls and a 1-9', expect: 'run-out', first: 'hook', why: 'written as a hook because a third foul loses; missed that the 1 goes into the 9 for the rack, and leaves the cue ball hidden when it does not',
    game: 'nine', skill: 'strong', fouls: [0, 2], balls: [[0, 1.0, 1.0], [1, 1.0, 0.75], [3, 1.1, 0.90], [4, 1.1, 0.84], [6, 1.1, 0.78], [8, 1.1, 0.72], [2, 0.3, 0.9], [5, 0.36, 0.93], [7, 2.0, 1.1], [9, 0.5, 0.2]] },
  // written after the second run, before their own; the geometry was checked first: no pot or combination on the 1 (rail), only the plain pot (two fouls)
  { name: '1 on the rail, wall in front', expect: 'hook', why: 'no pot on the 1; roll it down the rail behind five balls and leave the cue ball on this side of them',
    game: 'nine', skill: 'strong', balls: [[0, 0.30, 0.66], [1, 0.03, 0.635], [3, 0.10, 0.40], [4, 0.16, 0.40], [6, 0.22, 0.40], [8, 0.28, 0.40], [5, 0.34, 0.40], [2, 2.0, 0.3], [7, 2.1, 0.9], [9, 1.5, 0.7]] },
  { name: 'opponent on two fouls', expect: 'hook', why: 'a third foul loses the rack, so a hook beats a makeable 1 with eight balls to follow',
    game: 'nine', skill: 'strong', fouls: [0, 2], balls: [[0, 1.0, 1.0], [1, 1.0, 0.75], [3, 1.1, 0.90], [4, 1.1, 0.84], [6, 1.1, 0.78], [8, 1.1, 0.72], [2, 0.3, 0.9], [5, 0.36, 0.93], [7, 2.0, 1.1], [9, 2.2, 0.9]] },
  { name: '8 on the short rail', expect: 'safety', why: 'the 8 is stuck on the middle of the rail with no pot and nothing to hide behind',
    game: 'nine', skill: 'strong', balls: [[0, 0.5, 0.66], [8, 0.03, 0.635], [9, 2.3, 0.35]] },
  { name: 'last solid on the long rail', expect: 'safety', why: 'the 3 is on the rail square to the cue ball, no pot, and too few balls to hide behind',
    game: 'eight', group: 'solids', skill: 'strong', balls: [[0, 0.9, 0.6], [3, 0.9, 0.03], [8, 2.0, 0.7], [12, 2.2, 1.24]] },
];

/** A fixed layout as the comparison takes it. @param {CompareLayout} l @returns {{ layout: import('../src/contracts').CheckedLayout, situation: import('../src/contracts').PlaySituation }} */
export const asked = l => ({
  layout: { checked: true, size: '9ft', balls: l.balls.map(([id, x, y]) => ({ id, x, y })) },
  situation: { game: l.game, group: l.group ?? null, inHand: !!l.inHand, fouls: l.fouls ?? [0, 0], skill: l.skill, opponent: null },
});
