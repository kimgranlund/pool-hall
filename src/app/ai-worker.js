// AI worker entry: evaluates a batch of candidate strokes for the computer player.

import { evaluate } from './ai/evaluate.js';

/** @typedef {import('./ai/pool.js').AiRequest} AiRequest */
/** @typedef {import('./ai/pool.js').AiReply} AiReply */

/** @param {AiRequest} req @returns {AiReply} */
export function handleAi(req) {
  try { return { id: req.id, results: req.tasks.map(t => evaluate(req.state, t)) }; }
  catch (e) { return { id: req.id, error: String(e instanceof Error ? e.stack ?? e.message : e) }; }
}

/** @type {any} */ const scope = globalThis;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (/** @type {MessageEvent<AiRequest>} */ e) => scope.postMessage(handleAi(e.data));
}
