// Photo worker entry: solves one photo's marks away from the page's own thread, which would stand still for up to a second.

import { seeded } from '../rng.js';
import { lookIn } from './photosights.js';
import { PLAINLY_NINE, layoutOf, outOfView, placeIn, solveCamera } from './photosolve.js';

/** @typedef {{ marks: import('../contracts').PhotoMarks, gray: Uint8Array, size: import('../contracts').TableSize | null }} PhotoJob  gray: a byte a pixel, as large as the marks say; size: by the player's word, or null to measure it */
/** How well the pose fits. rough: too few sights bear it out; sights: found, of those inside the picture; error: how far they lie off (rms) and ball: how wide a ball shows, in the
 *  same px; ratio: the balls' width against a 9 ft table's, null when not measured; sized: where the table's size comes from (`guessed`: the player has to say); hidden: the share of the table outside the picture.
 * @typedef {{ rough: boolean, sights: number, inside: number, error: number, ball: number, ratio: number | null, sized: 'said' | 'measured' | 'guessed', hidden: number }} Fit */
/** @typedef {{ layout: import('../contracts').PhotoLayout, pose: number[], fit: Fit } | { refused: import('./photosolve.js').Refusal } | { error: string }} PhotoReply */

/** @param {PhotoJob} j @returns {PhotoReply} */
export function handlePhoto({ marks, gray, size }) {
  try {
    if (gray.length !== marks.w*marks.h) throw new Error('The marks and the picture are not the same size.');
    // the same photo always gives the same places
    const s = solveCamera(marks, lookIn({ data: gray, w: marks.w, h: marks.h }, marks.sights, seeded(1)), size);
    if (typeof s === 'string') return { refused: s };
    const layout = layoutOf(marks, s); if (!layout.balls.every(b => Number.isFinite(b.x) && Number.isFinite(b.y))) return { refused: 'fit' };
    const { rough, sights, inside, error, ratio } = s, ds = layout.balls.map(b => placeIn(s.pose, marks, b).d).sort((a, b) => a - b);
    return { layout, pose: s.pose, fit: { rough, sights, inside, error, ratio, sized: size ? 'said' : ratio != null && ratio <= PLAINLY_NINE ? 'measured' : 'guessed', ball: ds[ds.length >> 1]*1920/Math.max(marks.w, marks.h), hidden: outOfView(marks, s) } };
  } catch (e) { return { error: String(e instanceof Error ? e.stack ?? e.message : e) }; }
}

/** @type {any} */ const scope = globalThis;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (/** @type {MessageEvent<PhotoJob>} */ e) => scope.postMessage(handlePhoto(e.data));
}
