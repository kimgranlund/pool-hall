// Photo worker entry: solves one photo's marks away from the page's own thread, which would stand still for up to a second.

import { seeded } from '../rng.js';
import { lookIn } from './photosights.js';
import { layoutOf, solveCamera } from './photosolve.js';

/** @typedef {{ marks: import('../contracts').PhotoMarks, gray: Uint8Array, nine: boolean }} PhotoJob  gray: a byte a pixel, as large as the marks say; nine: the player says it is a 9 ft table */
/** @typedef {{ layout: import('../contracts').PhotoLayout, pose: number[] } | { refused: import('./photosolve.js').Refusal } | { error: string }} PhotoReply */

/** @param {PhotoJob} j @returns {PhotoReply} */
export function handlePhoto({ marks, gray, nine }) {
  try {
    if (gray.length !== marks.w*marks.h) throw new Error('The marks and the picture are not the same size.');
    // the same photo always gives the same places
    const s = solveCamera(marks, lookIn({ data: gray, w: marks.w, h: marks.h }, marks.sights, seeded(1)), nine);
    return typeof s === 'string' ? { refused: s } : s.rough ? { refused: 'fit' } : { layout: layoutOf(marks, s), pose: s.pose };
  } catch (e) { return { error: String(e instanceof Error ? e.stack ?? e.message : e) }; }
}

/** @type {any} */ const scope = globalThis;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (/** @type {MessageEvent<PhotoJob>} */ e) => scope.postMessage(handlePhoto(e.data));
}
