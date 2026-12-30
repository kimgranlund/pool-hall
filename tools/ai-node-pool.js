// The AI worker pool (src/app/ai/pool.js) on Node's worker threads, for tools and tests. Call `close` when done.
import { Worker } from 'node:worker_threads';
import { createPool } from '../src/app/ai/pool.js';

/** @param {number} size */
export function nodePool(size) {
  /** @type {Worker[]} */ const started = [];
  const pool = createPool({ size, spawn: () => {
    const w = new Worker(new URL('./ai-node-worker.js', import.meta.url));
    /** @type {import('../src/app/ai/pool.js').AiWorkerLike} */ const like = { postMessage: m => w.postMessage(m), terminate: () => void w.terminate(), onmessage: null, onerror: null };
    w.on('message', data => like.onmessage?.(/** @type {MessageEvent} */ ({ data }))); w.on('error', e => like.onerror?.(/** @type {any} */ (e)));
    started.push(w);
    return like;
  } });
  return { ...pool, close: async () => { for (const w of started) await w.terminate(); } };
}
