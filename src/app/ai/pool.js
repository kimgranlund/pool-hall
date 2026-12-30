// Runs `evaluate` over a batch of candidate strokes: split across a pool of AI workers, or on
// this thread (in slices, yielding between them) when no worker can start. Play-outs (`playTrial`) go the same way.

import { evaluate } from './evaluate.js';
import { playTrial } from './playahead.js';

/** @typedef {import('./evaluate.js').AiState} AiState */
/** @typedef {import('./evaluate.js').Task} Task */
/** @typedef {import('./evaluate.js').TaskResult} TaskResult */
/** @typedef {import('./playahead.js').TrialJob} TrialJob */
/** @typedef {import('../../contracts').PlayTrial} PlayTrial */
/** What each kind of batch takes and gives, item for item. @typedef {{ tasks: [Task, TaskResult], trials: [TrialJob, PlayTrial] }} Work */
/** @typedef {{ id: number, state: AiState, tasks?: Task[], trials?: TrialJob[] }} AiRequest */
/** @typedef {{ id: number, results: TaskResult[] | PlayTrial[] } | { id: number, error: string }} AiReply */
/** @typedef {{ postMessage(m: AiRequest): void, terminate(): void, onmessage: ((e: MessageEvent<AiReply>) => void) | null, onerror: ((e: Event) => void) | null }} AiWorkerLike */

/** Run on this thread, yielding to the frame loop every few. @template A, B @param {A[]} items @param {number} every @param {(a: A) => B} f */
async function inSlices(items, every, f) {
  /** @type {B[]} */ const out = [];
  for (let i = 0; i < items.length; i++) {
    out.push(f(items[i]));
    if (i % every === every - 1) await new Promise(r => setTimeout(r, 0));
  }
  return out;
}
/** @param {AiState} s @param {Task[]} tasks */
export const evalLocal = (s, tasks) => inSlices(tasks, 3, t => evaluate(s, t));
/** @param {AiState} s @param {TrialJob[]} jobs */
export const trialsLocal = (s, jobs) => inSlices(jobs, 1, j => playTrial(s, j));

/**
 * @param {{ spawn?: () => AiWorkerLike | null, size?: number }} [opts]
 * @returns {{ evalBatch(s: AiState, tasks: Task[]): Promise<TaskResult[]>, trialBatch(s: AiState, jobs: TrialJob[]): Promise<PlayTrial[]>, kind(): 'workers' | 'thread', size(): number }}
 */
export function createPool(opts = {}) {
  /** @type {AiWorkerLike[]} */ let workers = [];
  for (let i = 0; i < (opts.size ?? 1); i++) { try { const w = opts.spawn?.(); if (w) workers.push(w); } catch { break; } }
  let seq = 0;
  /** @type {Map<number, { ok: (r: any[]) => void, fail: (e: Error) => void }>} */ const waiting = new Map();
  const drop = () => { for (const w of workers) w.terminate(); workers = []; for (const [, p] of waiting) p.fail(new Error('AI worker failed')); waiting.clear(); };
  for (const w of workers) {
    w.onmessage = e => { const r = e.data, p = waiting.get(r.id); if (!p) return; waiting.delete(r.id); 'error' in r ? p.fail(new Error(r.error)) : p.ok(r.results); };
    w.onerror = e => { e.preventDefault?.(); console.warn('AI worker unavailable, thinking on the main thread'); drop(); };
  }
  /** @param {AiWorkerLike} w @param {AiState} s @param {keyof Work} kind @param {any[]} items @returns {Promise<any[]>} */
  const send = (w, s, kind, items) => new Promise((ok, fail) => { const id = ++seq; waiting.set(id, { ok, fail }); w.postMessage({ id, state: s, [kind]: items }); });

  /**
   * One batch over the workers, in order; `local` when there are none or one fails.
   * @template {keyof Work} K @param {K} kind @param {AiState} s @param {Work[K][0][]} items
   * @param {(s: AiState, items: Work[K][0][]) => Promise<Work[K][1][]>} local @returns {Promise<Work[K][1][]>}
   */
  async function share(kind, s, items, local) {
    if (!workers.length) return local(s, items);
    // interleave so each worker gets a mix of cheap and expensive items
    const n = Math.min(workers.length, items.length), parts = Array.from({ length: n }, () => /** @type {number[]} */ ([]));
    items.forEach((_, i) => parts[i % n].push(i));
    try {
      const res = await Promise.all(parts.map((idx, k) => send(workers[k], s, kind, idx.map(i => items[i]))));
      const out = /** @type {Work[K][1][]} */ (new Array(items.length));
      parts.forEach((idx, k) => idx.forEach((i, j) => { out[i] = /** @type {Work[K][1]} */ (res[k][j]); }));
      return out;
    } catch { drop(); return local(s, items); }
  }

  return {
    kind: () => workers.length ? 'workers' : 'thread',
    size: () => workers.length,
    evalBatch: (s, tasks) => share('tasks', s, tasks, evalLocal),
    trialBatch: (s, jobs) => share('trials', s, jobs, trialsLocal),
  };
}
