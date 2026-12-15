// Preview worker entry: traces the predicted paths for the stroke being aimed.

import { previewPaths } from './preview.js';

/** @typedef {import('./preview.js').PreviewRequest} PreviewRequest */
/** @typedef {import('./preview.js').PreviewReply} PreviewReply */

/** @param {PreviewRequest} r @returns {PreviewReply} */
export function handlePreview(r) {
  try { return { job: r.job, paths: previewPaths(r.params, r.table, r.balls, r.input, r.length) }; }
  catch (e) { return { job: r.job, error: String(e instanceof Error ? e.stack ?? e.message : e) }; }
}

/** @type {any} */ const scope = globalThis;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (/** @type {MessageEvent<PreviewRequest>} */ e) => scope.postMessage(handlePreview(e.data));
}
