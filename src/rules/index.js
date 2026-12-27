// Rules public surface. Imports physics only for ball construction and orientation.
export { GAMES } from './games/index.js';
export { newGame, nextRack, applyChoice, resolve, placementZone, matchOver, raceFor, RACES, noStats } from './match.js';
export { DAILY_BALLS, dailyLayout, isDay } from './daily.js';
export { DRILLS, LESSONS, cutAngle, isLesson } from './drills.js';
export { buildCall, callType, shotRecord } from './shot.js';
export { racks, spot, lowest, kitchenX, headSpot, footSpot, FOOT_POCKETS } from './layout.js';

/** Simplifications against the WPA rules, shown in the write-up. */
export const NOTES = [
  'Called ball defaults to the first ball on the aim line; Shift-click a ball to call another.',
  'Bank pool: the called rails are not checked, only that the ball touches a cushion (not a pocket jaw) and nothing else.',
  '8-ball: the 8 on the break is spotted; on an open table the 8 may not be hit first.',
  '14.1: the third consecutive foul costs 1 + 15 points and the fouler re-breaks.',
];
