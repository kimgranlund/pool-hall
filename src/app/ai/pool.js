// Runs `evaluate` over a batch of candidate strokes: split across a pool of AI workers, or on
// this thread (in slices, yielding between them) when no worker can start.

import { evaluate } from './evaluate.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./evaluate.js').Task} Task */
/** @typedef {import('./evaluate.js').TaskResult} TaskResult */
/** @typedef {{ id: number, state: AiState, tasks: Task[] }} AiRequest */
/** @typedef {{ id: number, results: TaskResult[] } | { id: number, error: string }} AiReply */
/** @typedef {{ postMessage(m: AiRequest): void, terminate(): void, onmessage: ((e: MessageEvent<AiReply>) => void) | null, onerror: ((e: Event) => void) | null }} AiWorkerLike */

/** Evaluate on this thread, yielding to the frame loop every few strokes. @param {AiState} s @param {Task[]} tasks */
export async function evalLocal(s, tasks) {
  /** @type {TaskResult[]} */ const out = [];
  for (let i = 0; i < tasks.length; i++) {
    out.push(evaluate(s, tasks[i]));
    if (i % 3 === 2) await new Promise(r => setTimeout(r, 0));
  }
  return out;
}

/**
 * @param {{ spawn?: () => AiWorkerLike | null, size?: number }} [opts]
 * @returns {{ evalBatch(s: AiState, tasks: Task[]): Promise<TaskResult[]>, kind(): 'workers' | 'thread', size(): number }}
 */
export function createPool(opts = {}) {
  /** @type {AiWorkerLike[]} */ let workers = [];
  for (let i = 0; i < (opts.size ?? 1); i++) { try { const w = opts.spawn?.(); if (w) workers.push(w); } catch { break; } }
  let seq = 0;
  /** @type {Map<number, { ok: (r: TaskResult[]) => void, fail: (e: Error) => void }>} */ const waiting = new Map();
  const drop = () => { for (const w of workers) w.terminate(); workers = []; for (const [, p] of waiting) p.fail(new Error('AI worker failed')); waiting.clear(); };
  for (const w of workers) {
    w.onmessage = e => { const r = e.data, p = waiting.get(r.id); if (!p) return; waiting.delete(r.id); 'error' in r ? p.fail(new Error(r.error)) : p.ok(r.results); };
    w.onerror = e => { e.preventDefault?.(); console.warn('AI worker unavailable, thinking on the main thread'); drop(); };
  }
  /** @param {AiWorkerLike} w @param {AiState} s @param {Task[]} tasks @returns {Promise<TaskResult[]>} */
  const send = (w, s, tasks) => new Promise((ok, fail) => { const id = ++seq; waiting.set(id, { ok, fail }); w.postMessage({ id, state: s, tasks }); });

  return {
    kind: () => workers.length ? 'workers' : 'thread',
    size: () => workers.length,
    async evalBatch(s, tasks) {
      if (!workers.length) return evalLocal(s, tasks);
      // interleave so each worker gets a mix of cheap and expensive strokes
      const n = Math.min(workers.length, tasks.length), parts = Array.from({ length: n }, () => /** @type {number[]} */ ([]));
      tasks.forEach((_, i) => parts[i % n].push(i));
      try {
        const res = await Promise.all(parts.map((idx, k) => send(workers[k], s, idx.map(i => tasks[i]))));
        const out = /** @type {TaskResult[]} */ (new Array(tasks.length));
        parts.forEach((idx, k) => idx.forEach((i, j) => { out[i] = res[k][j]; }));
        return out;
      } catch { drop(); return evalLocal(s, tasks); }
    },
  };
}
