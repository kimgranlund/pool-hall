// Worker entry: simulates each struck table to rest and posts it back in chunks. Started by
// `workerSim` as a module worker; `handle` is exported so the tests can drive it without one.

import { createWorld } from '../physics/index.js';
import { runShot } from '../physics/shot.js';

/** @typedef {import('../contracts').ShotRequest} ShotRequest */
/** @typedef {import('../contracts').ShotReply} ShotReply */

/**
 * @param {ShotRequest} req
 * @param {(reply: ShotReply, transfer: Transferable[]) => void} post
 */
export function handle(req, post) {
  try {
    const world = createWorld({ params: req.params, table: req.table, balls: req.balls });
    runShot(world, chunk => post({ job: req.job, chunk }, [chunk.data.buffer]));
  } catch (e) {
    post({ job: req.job, error: String(e instanceof Error ? e.stack ?? e.message : e) }, []);
  }
}

/** @type {any} */ const scope = globalThis;
if (typeof scope.WorkerGlobalScope !== 'undefined' && scope instanceof scope.WorkerGlobalScope) {
  scope.onmessage = (/** @type {MessageEvent<ShotRequest>} */ e) => handle(e.data, (r, t) => scope.postMessage(r, t));
}
